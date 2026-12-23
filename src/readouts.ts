/**
 * The only bridge between the rules and what the UI says about them.
 *
 * `getConquestReadout` comes from rules.ts as soon as it exports it; until then the same shape is
 * computed here from the current functions. Nothing else in the UI does conquest or income
 * arithmetic, so a rules change only ever has to be checked here.
 */
import * as Rules from './rules';
import {
  CONFIG,
  ColonyId,
  DistrictType,
  ENZYME_ORDER,
  EnzymeId,
  GameState,
  HexTile,
  MUTATION_PATH_ORDER,
  MutationPath,
  ResourceYield,
  TRAIT_ORDER,
  TraitId,
  YeastCell,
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
  getDistrictYieldOnHex,
  getMoistureForecast,
  getMutationCost,
  getNextUpkeep,
  getTerrainYieldForColony,
  getTraitStatusInfo,
  getYeastAtIncome,
  getYeastAtKey,
  isAdjacentToColony,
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
  /** What adds up to `need`. */
  needReasons?: ConquestReason[];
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

/**
 * How close the player's Capital is to falling, at the start of the player's turn.
 * 'reached': rival hexes touch it. 'falling': one more conquest beside it, or none, and it can go.
 * A Leech or Siege with no rival hex touching the Capital cannot take it, so it says nothing.
 */
export function readCapitalDanger(
  state: GameState
): { level: 'reached' | 'falling'; push: number; need: number; missing: number } | null {
  const key = state.playerCapitalKey;
  if (state.isGameOver || state.hexes.get(key)?.owner !== 'player') return null;
  if (!getConquestBreakdown(state, 'rival', key).touching) return null;
  const siege = readConquest(state, key, 'rival');
  if (!siege) return null;
  const { push, need, missing } = siege;
  return { level: missing <= CAPITAL_FALLING_AT ? 'falling' : 'reached', push, need, missing };
}

/** Taking one more hex beside the Capital adds one to the push and takes one from the need. */
const CAPITAL_FALLING_AT = 2;

/* ---------------------------------------------------------------------- land */

/** Bridges over the Counter and dissolved Crust are yours, but they are not land in the race. */
export function countsAsLand(hex: Pick<HexTile, 'terrain' | 'etchedFromCrust'>): boolean {
  return !hex.etchedFromCrust && hex.terrain !== 'crust' && hex.terrain !== 'counter';
}

/** Hexes a side holds that the race for land does not count. The Score does count them. */
export function countNotLand(state: Pick<GameState, 'hexes'>, side: ColonyId): number {
  let n = 0;
  for (const hex of state.hexes.values()) {
    if (hex.owner === side && !countsAsLand(hex)) n += 1;
  }
  return n;
}

/* ------------------------------------------------------------------- building */

/**
 * What a building would really add to the player's next income: an enemy Leech beside the hex
 * eats its part, and a neighbour of the same kind gets its bonus too.
 */
export function readBuildGain(
  state: GameState,
  key: string,
  district: DistrictType
): ResourceYield {
  const hex = state.hexes.get(key);
  if (!hex) return { sugar: 0, moisture: 0, spores: 0 };
  const hexes = new Map(state.hexes);
  hexes.set(key, { ...hex, district });
  const yeast = getYeastAtIncome(state.yeastCells, 'player');
  const now = grossIncome(state, 'player', yeast);
  const then = grossIncome({ ...state, hexes }, 'player', yeast);
  return {
    sugar: then.sugar - now.sugar,
    moisture: then.moisture - now.moisture,
    spores: then.spores - now.spores,
  };
}

/* --------------------------------------------------------------------- yeast */

/** Why a yeast cannot go on this hex, or null when nothing about the hex forbids it. */
export function readYeastRefusal(state: GameState, key: string): string | null {
  const hex = state.hexes.get(key);
  if (!hex) return null;
  const there = getYeastAtKey(state.yeastCells, key);
  if (there) {
    return there.owner === 'player'
      ? 'Your yeast is already on that hex'
      : 'Their yeast is on that hex. Try one beside it';
  }
  if (hex.owner === null) return 'Yeast needs land that somebody holds';
  if (hex.owner === 'player') {
    if (hex.isCapital) return 'No Biofilm on a Capital';
    return isAdjacentToColony(state.hexes, hex, 'rival')
      ? null
      : 'A Biofilm goes on your hexes that touch the rival';
  }
  return isAdjacentToColony(state.hexes, hex, 'player')
    ? null
    : 'A Leech goes on rival hexes that touch yours';
}

/** How much of the food around it an enemy Leech eats. */
export function leechBite(state: GameState): string {
  return state.rival.traits.includes('osmotic_yeast') ? 'most of' : 'half';
}

/* -------------------------------------------------------------------- income */

/**
 * Net change of each resource at the start of the player's next turn if the rival takes nothing.
 * Yeast on its last turn is gone by then: it neither costs Moisture nor eats income any more.
 */
export function readPlayerNet(state: GameState): ResourceYield {
  const income = grossIncome(state, 'player', getYeastAtIncome(state.yeastCells, 'player'));
  return { ...income, moisture: readMoisture(state).net };
}

export function readMoisture(
  state: GameState,
  side: ColonyId = 'player'
): MoistureForecast {
  const { net, turnsLeft } = getMoistureForecast(state, side);
  // The rules answer "never" with a very large number; the UI only counts down a real drought
  return { net, turnsLeft: turnsLeft > 30 ? null : turnsLeft };
}

function grossIncome(
  state: GameState,
  side: ColonyId,
  yeast: readonly YeastCell[]
): ResourceYield {
  const mine = side === 'player';
  return calculateTurnIncomeForColony(
    state.hexes,
    side,
    mine ? state.playerTraits : state.rival.traits,
    mine ? state.playerMold : state.rival.mold,
    yeast,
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
      buildings += getDistrictYieldOnHex(
        state.hexes,
        hex,
        hex.district,
        state.playerTraits
      )[id];
    }
  }
  const unleeched = grossIncome(state, 'player', [])[id];
  const leeched = grossIncome(
    state,
    'player',
    getYeastAtIncome(state.yeastCells, 'player')
  )[id];
  const notLand = countNotLand(state, 'player');
  const thirst = id === 'moisture' ? -getNextUpkeep(owned) : 0;
  const lines: BreakdownLine[] = [
    { label: 'Land', amount: land },
    { label: 'Buildings', amount: buildings },
    { label: 'Capital', amount: capital },
    { label: 'Evolution', amount: unleeched - land - buildings - capital },
    {
      label: notLand > 0 ? `${owned} hexes drink, ${owned - notLand} are land` : `${owned} hexes drink`,
      amount: thirst,
    },
    { label: 'Your yeast', amount: net - leeched - thirst },
    { label: 'Enemy Leech', amount: leeched - unleeched },
  ];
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

