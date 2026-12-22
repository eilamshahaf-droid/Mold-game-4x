/**
 * The only bridge between the rules and what the UI says about them.
 *
 * `getConquestReadout` and `getMoistureForecast` come from rules.ts as soon as it exports them;
 * until then the same shapes are computed here from the current functions. Nothing else in the
 * UI does conquest or income arithmetic, so a rules change only ever has to be checked here.
 */
import * as Rules from './rules';
import {
  CONFIG,
  ColonyId,
  ENZYME_ORDER,
  EnzymeId,
  GameState,
  HexTile,
  MUTATION_PATH_ORDER,
  MutationPath,
  ResourceYield,
  TRAIT_ORDER,
  TraitId,
  applyStartOfTurn,
  calculateTurnIncomeForColony,
  canAttackHex,
  canBuyEnzymeForColony,
  canBuyMutationForColony,
  countColonyHexes,
  getClaimCostForHex,
  getClaimableHexKeys,
  getColonyEnzymes,
  getColonyMutations,
  getConquerableHexKeysForColony,
  getConquestBreakdown,
  getDistrictYield,
  getMutationCost,
  getNextUpkeep,
  getTerrainYieldForColony,
  getTraitStatusInfo,
  hasColonyEnzyme,
  getEnzymeCost,
} from './rules';

export interface ConquestReason {
  label: string;
  amount: number;
}

export interface ConquestReadout {
  /** Strength on the attacker's side. Never negative. */
  push: number;
  /** Strength the hex holds with. push >= need means it can be taken. */
  need: number;
  missing: number;
  canConquer: boolean;
  cost: number;
  reasons: ConquestReason[];
}

export interface MoistureForecast {
  net: number;
  /** Turns until the colony is dry, or null while Moisture is not falling. */
  turnsLeft: number | null;
}

type RulesReadouts = {
  getConquestReadout?: (
    state: GameState,
    key: string,
    side: ColonyId
  ) => ConquestReadout | null;
  getMoistureForecast?: (state: GameState, side: ColonyId) => MoistureForecast;
};
const fromRules = Rules as unknown as RulesReadouts;

/* ------------------------------------------------------------------ conquest */

function localConquestReadout(
  state: GameState,
  key: string,
  side: ColonyId
): ConquestReadout | null {
  const bd = getConquestBreakdown(state, side, key);
  if (bd.blockedCode === 'not_enemy' || bd.blockedCode === 'game_over') return null;
  const push =
    bd.attackerNeighbors + bd.pressure + bd.yeastBonus + bd.siegeBonus;
  const need = Math.max(1, bd.defenderNeighbors + bd.needed);
  const reasons: ConquestReason[] = [
    { label: 'your hexes touching it', amount: bd.attackerNeighbors },
    { label: 'your hexes just behind', amount: bd.pressure },
    { label: 'Leech', amount: bd.yeastBonus },
    { label: 'siege', amount: bd.siegeBonus },
    { label: 'its own hexes around it', amount: -bd.defenderNeighbors },
    { label: bd.baseMargin > 1 ? 'armoured border' : 'the hex itself', amount: -bd.baseMargin },
    { label: 'just taken', amount: -bd.settlingExtra },
    { label: 'rival stretched thin', amount: bd.overextendDiscount },
  ].filter((r) => r.amount !== 0);
  return {
    push,
    need,
    missing: Math.max(0, need - push),
    canConquer: bd.canConquerIgnoringSugar,
    cost: bd.cost,
    reasons,
  };
}

export function readConquest(
  state: GameState,
  key: string,
  side: ColonyId = 'player'
): ConquestReadout | null {
  const hex = state.hexes.get(key);
  const enemy: ColonyId = side === 'player' ? 'rival' : 'player';
  if (!hex || hex.owner !== enemy) return null;
  return (fromRules.getConquestReadout ?? localConquestReadout)(state, key, side);
}

/** Why a hex that has enough push still cannot be taken right now, in a few words. */
export function readConquestBlock(
  state: GameState,
  key: string
): 'touch' | 'biofilm' | 'limit' | null {
  const code = getConquestBreakdown(state, 'player', key).blockedCode;
  if (code === 'not_touching') return 'touch';
  if (code === 'biofilm') return 'biofilm';
  if (code === 'limit') return 'limit';
  return null;
}

/* -------------------------------------------------------------------- income */

/**
 * Net change of each resource at the start of the player's next turn, measured by running the
 * real start-of-turn step. It therefore includes every upkeep the rules charge, whatever
 * resource they charge it in. Moisture is probed at mid-stock so the 0 and the cap never hide it.
 */
export function readPlayerNet(state: GameState): ResourceYield {
  const probe = (moisture: number) =>
    applyStartOfTurn({
      ...state,
      resources: { sugar: 100000, moisture, spores: 100000 },
    }).resources;
  const cap = CONFIG.moistureCap;
  const mid = Math.floor(cap / 2);
  let after = probe(mid);
  let moisture = after.moisture - mid;
  if (after.moisture >= cap) {
    after = probe(0);
    moisture = after.moisture;
  } else if (after.moisture <= 0) {
    after = probe(cap);
    moisture = after.moisture - cap;
  }
  return {
    sugar: after.sugar - 100000,
    moisture,
    spores: after.spores - 100000,
  };
}

function localMoistureForecast(state: GameState, side: ColonyId): MoistureForecast {
  const net =
    side === 'player'
      ? readPlayerNet(state).moisture
      : grossIncome(state, 'rival', true).moisture -
        getNextUpkeep(countColonyHexes(state.hexes, 'rival'));
  const stock =
    side === 'player' ? state.resources.moisture : state.rival.resources.moisture;
  return {
    net,
    turnsLeft: net < 0 ? Math.max(1, Math.ceil(stock / -net)) : null,
  };
}

export function readMoisture(
  state: GameState,
  side: ColonyId = 'player'
): MoistureForecast {
  const forecast = (fromRules.getMoistureForecast ?? localMoistureForecast)(state, side);
  // The rules answer "never" with a very large number; the UI only counts down a real drought
  const { turnsLeft } = forecast;
  return {
    net: forecast.net,
    turnsLeft: turnsLeft === null || turnsLeft > 30 ? null : turnsLeft,
  };
}

function grossIncome(
  state: GameState,
  side: ColonyId,
  withYeast: boolean
): ResourceYield {
  const mine = side === 'player';
  return calculateTurnIncomeForColony(
    state.hexes,
    side,
    mine ? state.playerTraits : state.rival.traits,
    mine ? state.playerMold : state.rival.mold,
    withYeast ? state.yeastCells : [],
    getColonyEnzymes(state, side),
    getColonyMutations(state, side),
    mine ? state.rival.traits : state.playerTraits
  );
}

export interface BreakdownLine {
  label: string;
  amount: number;
}

/** Where a resource comes from and where it goes, largest first. Always sums to `net`. */
export function readBreakdown(
  state: GameState,
  id: keyof ResourceYield,
  net: number
): BreakdownLine[] {
  const enzymes = getColonyEnzymes(state, 'player');
  let land = 0;
  let buildings = 0;
  let capital = 0;
  let owned = 0;
  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'player') continue;
    owned += 1;
    if (hex.isCapital && hex.capitalOf === 'player') capital += CONFIG.capitalBonus[id];
    land += getTerrainYieldForColony(
      'player',
      hex.terrain,
      state.playerTraits,
      state.playerMold,
      enzymes
    )[id];
    if (hex.district) {
      buildings += getDistrictYield(hex.district, hex.terrain, state.playerTraits)[id];
    }
  }
  const unleeched = grossIncome(state, 'player', false)[id];
  const leeched = grossIncome(state, 'player', true)[id];
  const thirst = id === 'moisture' ? -getNextUpkeep(owned) : 0;
  const ownYeast = state.yeastCells.some((c) => c.owner === 'player')
    ? net -
      readPlayerNet({
        ...state,
        yeastCells: state.yeastCells.filter((c) => c.owner !== 'player'),
      })[id]
    : 0;
  const lines: BreakdownLine[] = [
    { label: 'Land', amount: land },
    { label: 'Buildings', amount: buildings },
    { label: 'Capital', amount: capital },
    { label: 'Evolution', amount: unleeched - land - buildings - capital },
    { label: `${owned} hexes drink`, amount: thirst },
    { label: 'Your yeast', amount: ownYeast },
    { label: 'Enemy Leech', amount: leeched - unleeched },
  ];
  const known = lines.reduce((s, l) => s + l.amount, 0);
  if (net !== known) lines.push({ label: 'Other', amount: net - known });
  return lines.filter((l) => l.amount !== 0);
}

/* ----------------------------------------------------------------- evolution */

export type EvolutionItem =
  | { kind: 'trait'; id: TraitId }
  | { kind: 'enzyme'; id: EnzymeId }
  | { kind: 'mutation'; id: MutationPath };

/** The cheapest thing the player could evolve next, and whether it can be bought right now. */
export function readEvolveReadiness(state: GameState): {
  affordable: boolean;
  cheapest: number | null;
} {
  let affordable = false;
  let cheapest: number | null = null;
  const consider = (cost: number, canBuy: boolean) => {
    if (cheapest === null || cost < cheapest) cheapest = cost;
    if (canBuy) affordable = true;
  };
  for (const id of TRAIT_ORDER) {
    const s = getTraitStatusInfo(state, 'player', id);
    if (!s.owned && !s.locked) consider(s.currentCost, s.affordable);
  }
  for (const id of ENZYME_ORDER) {
    if (!hasColonyEnzyme(state, 'player', id)) {
      consider(getEnzymeCost(state, 'player'), canBuyEnzymeForColony(state, 'player', id));
    }
  }
  for (const id of MUTATION_PATH_ORDER) {
    if (Rules.isMutationUnlocked(state, 'player', id)) {
      const level = Rules.getMutationLevel(state, 'player', id);
      if (level < CONFIG.mutationMaxLevel) {
        consider(getMutationCost(level), canBuyMutationForColony(state, 'player', id));
      }
    }
  }
  return { affordable, cheapest };
}

export interface PurchaseImpact {
  income: ResourceYield;
  /** Free hexes that become reachable at once. */
  newClaims: number;
  /** Rival hexes that become takeable at once. */
  newConquests: number;
  /** Sugar saved on the cheapest claim. */
  claimSaving: number;
}

function withItem(state: GameState, item: EvolutionItem): GameState {
  if (item.kind === 'trait') {
    return { ...state, playerTraits: [...state.playerTraits, item.id] };
  }
  if (item.kind === 'enzyme') {
    return { ...state, enzymes: [...getColonyEnzymes(state, 'player'), item.id] };
  }
  const mutations = { ...getColonyMutations(state, 'player') };
  mutations[item.id] += 1;
  return { ...state, mutations };
}

function cheapestClaim(state: GameState, keys: Set<string>): number | null {
  let best: number | null = null;
  for (const k of keys) {
    const c = getClaimCostForHex(state, 'player', k);
    if (c !== null && (best === null || c < best)) best = c;
  }
  return best;
}

/** What changes on the board the moment this is bought, measured by comparing both states. */
export function readPurchaseImpact(
  state: GameState,
  item: EvolutionItem
): PurchaseImpact {
  const next = withItem(state, item);
  const a = readPlayerNet(state);
  const b = readPlayerNet(next);
  const claimsA = getClaimableHexKeys(state);
  const claimsB = getClaimableHexKeys(next);
  const costA = cheapestClaim(state, claimsA);
  const costB = cheapestClaim(next, claimsA);
  return {
    income: {
      sugar: b.sugar - a.sugar,
      moisture: b.moisture - a.moisture,
      spores: b.spores - a.spores,
    },
    newClaims: Math.max(0, claimsB.size - claimsA.size),
    newConquests: Math.max(
      0,
      getConquerableHexKeysForColony(next, 'player').size -
        getConquerableHexKeysForColony(state, 'player').size
    ),
    claimSaving: costA !== null && costB !== null ? Math.max(0, costA - costB) : 0,
  };
}

/* ------------------------------------------------------------- useful moves */

/** True while the player can still do something worthwhile this turn with what they have. */
export function hasUsefulMoves(
  state: GameState,
  affordableClaims: Set<string>,
  conquerable: Set<string>
): boolean {
  if (affordableClaims.size > 0) return true;
  const sugar = state.resources.sugar;
  for (const key of conquerable) {
    if (getConquestBreakdown(state, 'player', key).cost <= sugar) return true;
  }
  if (readEvolveReadiness(state).affordable) return true;
  const attackCost = Rules.getBacteriaAttackCostForColony(state, 'player');
  if (sugar >= attackCost) {
    for (const s of state.swarms) if (canAttackHex(state, s.key)) return true;
  }
  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'player' || hex.isCapital || hex.district !== null) continue;
    for (const d of Rules.DISTRICT_ORDER) {
      if (
        d !== 'brush' &&
        sugar >= Rules.getDistrictCost(d, state.districtsBuiltCount) &&
        Rules.canBuildSpecificDistrictForColony(state, 'player', hex.key, d)
      ) {
        return true;
      }
    }
    break;
  }
  return false;
}

/** Yeast strain is decided by the side of the border it lands on. */
export function yeastStrainForHex(hex: HexTile): 'leech' | 'biofilm' {
  return hex.owner === 'rival' ? 'leech' : 'biofilm';
}

