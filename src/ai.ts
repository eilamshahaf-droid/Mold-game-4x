import {
  AxialCoord,
  BacteriaNest,
  BacteriaSwarm,
  CONFIG,
  ColonyId,
  DistrictType,
  ENZYME_ORDER,
  EnzymeId,
  GameState,
  HEX_DIRECTIONS,
  HexTile,
  MUTATION_PATH_ORDER,
  MoldId,
  MutationPath,
  TRAIT_ORDER,
  TraitId,
  TraitPath,
  applyRivalStartOfTurn,
  attackBacteriaForColony,
  attackEnemyYeastForColony,
  buildDistrictForColony,
  buyEnzymeForColony,
  buyMutationForColony,
  buyTraitForColony,
  calculateTurnIncomeForColony,
  canAttackEnemyYeastForColony,
  canAttackHexForColony,
  canBuildDistrictOnHexForColony,
  canBuyEnzymeForColony,
  canBuyMutationForColony,
  canFermentForColony,
  canSpreadYeastForColony,
  claimHexForColony,
  conquerHexForColony,
  countAdjacentColonyYeastByStrain,
  countColonyAntibioticSourcesInRange,
  countColonyHexes,
  countColonyHexesTouchingEnemy,
  countColonyHexesTouchingTerrain,
  countNeighborOwners,
  fermentForColony,
  finishTurnAfterRival,
  getAttackerPressure,
  getBacteriaAttackCostForColony,
  getClaimCostForHex,
  getClaimableHexKeysForColony,
  getColonyEnzymes,
  getColonyMutations,
  getColonyYeastUpkeep,
  getConquerableHexKeysForColony,
  getConquestBreakdown,
  getConquestCostForHex,
  getDifficultyDefinition,
  getDistrictCost,
  getDistrictYield,
  getLeechYeastBonus,
  getMaxConquestsPerTurn,
  getMaxYeastAlive,
  getMutationCost,
  getMutationLevel,
  getNextUpkeep,
  getRequiredConquestMarginForHex,
  getRivalAttacksPerTurn,
  getTerrainYieldForColony,
  getTotalDryMoistureDrainForColony,
  getTraitStatusInfo,
  getYeastAttackCost,
  getYeastAttackDamageForColony,
  getYeastMaxStack,
  hasColonyCoreUnlocked,
  hasColonyTrait,
  hexDistance,
  hexKey,
  isAdjacentToColony,
  isColonyWithinDistance,
  isHabitableForColony,
  isHexDamagedBy,
  isTraitRemovedFromTree,
  mutationPathToTraitPath,
  spreadYeastForColony,
} from './rules';

const MOLD_DEFAULT_PATH: Record<MoldId, TraitPath> = {
  rhizopus: 'mycelium',
  fusarium: 'mycelium',
  penicillium: 'fermentation',
  neurospora: 'fermentation',
  aspergillus: 'chemistry',
  cladosporium: 'chemistry',
};

interface ResourceWeights {
  sugar: number;
  moisture: number;
  spores: number;
}

interface ThreatenedHexInfo {
  hex: HexTile;
  importance: number;
  directlyConquerable: boolean;
}

interface PlannedConquestInfo {
  hex: HexTile;
  value: number;
  cost: number;
  diff: number;
  requiredMargin: number;
  unlockableByLeech: boolean;
}

export type CandidateActionKind =
  | 'conquer'
  | 'claim'
  | 'build'
  | 'buy_trait'
  | 'buy_enzyme'
  | 'buy_mutation'
  | 'attack'
  | 'raise_yeast'
  | 'kill_yeast'
  | 'ferment';

export interface RivalCandidateDecisionSummary {
  kind: CandidateActionKind;
  tieKey: string;
  score: number;
  sugarCost: number;
  chosen?: boolean;
}

export interface RivalActionDecisionRecord {
  stepIndex: number;
  chosen: {
    kind: CandidateActionKind;
    tieKey: string;
    score: number;
    sugarCost: number;
  };
  considered: RivalCandidateDecisionSummary[];
}

export type RivalDecisionCollector = (record: RivalActionDecisionRecord) => void;

interface CandidateAction {
  kind: CandidateActionKind;
  score: number;
  sugarCost: number;
  tieKey: string;
  targetKey?: string;
  isUrgentDefence?: boolean;
  isUrgentSwarmDefence?: boolean;
  isUrgentDrought?: boolean;
  isGameWinning?: boolean;
  apply: (state: GameState) => GameState;
}

interface UnaffordableOpportunity {
  score: number;
  sugarCost: number;
}

interface BoardContext {
  turnsLeft: number;
  ownedCount: number;
  playerOwnedCount: number;
  income: { sugar: number; moisture: number; spores: number };
  upkeep: number;
  netMoisture: number;
  sugar: number;
  moisture: number;
  spores: number;
  weights: ResourceWeights;
  useDefence: boolean;
  useSaving: boolean;
  useLookahead: boolean;
  pickTopN: number;
  nestAware: number;
  sporeFarm: number;
  brushBias: number;
  isNearPlayer: boolean;
  isTouchingPlayer: boolean;
  minDistToPlayerCap: number;
  hasYeastAvailable: boolean;
  threatenedRivalHexes: Map<string, ThreatenedHexInfo>;
  plannedConquests: PlannedConquestInfo[];
  leechUnlockableKeys: Set<string>;
  plannedConquestTopKeys: Set<string>;
  existingRivalBrushes: HexTile[];
  rivalBrushRange: number;
  rivalBrushDamage: number;
  rivalBacteriaAttackCost: number;
  nearbyBacteriaCount: number;
  recentBacteriaEatenLast3Turns: number;
  nestsWithin3OfRival: BacteriaNest[];
}

interface RivalBacteriaLossTracker {
  seed: number;
  mapType: string;
  lastTurn: number;
  lastNonConquestLosses: number;
  recentByTurn: Array<{ turn: number; eaten: number }>;
}

let rivalBacteriaLossTracker: RivalBacteriaLossTracker | null = null;

function getRecentRivalBacteriaLossesLast3Turns(state: GameState): number {
  const nonConquestLosses = Math.max(
    0,
    state.rival.hexesLostTotal - state.rival.hexesLostToConquest
  );
  if (
    !rivalBacteriaLossTracker ||
    rivalBacteriaLossTracker.seed !== state.seed ||
    rivalBacteriaLossTracker.mapType !== state.mapType ||
    state.turn < rivalBacteriaLossTracker.lastTurn ||
    nonConquestLosses < rivalBacteriaLossTracker.lastNonConquestLosses
  ) {
    rivalBacteriaLossTracker = {
      seed: state.seed,
      mapType: state.mapType,
      lastTurn: state.turn,
      lastNonConquestLosses: nonConquestLosses,
      recentByTurn: [],
    };
  } else if (state.turn > rivalBacteriaLossTracker.lastTurn) {
    const delta = nonConquestLosses - rivalBacteriaLossTracker.lastNonConquestLosses;
    const droughtLoss = state.rival.lastDroughtLostKey ? 1 : 0;
    const eaten = Math.max(0, delta - droughtLoss);
    if (eaten > 0) {
      rivalBacteriaLossTracker.recentByTurn.push({ turn: state.turn, eaten });
    }
    rivalBacteriaLossTracker.lastTurn = state.turn;
    rivalBacteriaLossTracker.lastNonConquestLosses = nonConquestLosses;
  }

  const minTurn = state.turn - 2;
  rivalBacteriaLossTracker.recentByTurn =
    rivalBacteriaLossTracker.recentByTurn.filter((e) => e.turn >= minTurn);

  let total = 0;
  for (const entry of rivalBacteriaLossTracker.recentByTurn) {
    total += entry.eaten;
  }
  return total;
}

function deterministicHash(seed: number, turn: number, step: number): number {
  let h = (seed ^ 0x9e3779b9) + Math.imul(turn + 1, 0x85ebca6b) + Math.imul(step + 1, 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function getResourceWeights(
  state: GameState,
  incomeSugar: number,
  moisture: number,
  netMoisture: number,
  turnsLeft: number
): ResourceWeights {
  // Diminishing returns on extra Sugar once income is already large, so AI pivots from farming to winning
  const sugarWeight = Math.max(0.35, Math.min(1.0, 22 / Math.max(22, incomeSugar)));

  let moistureWeight = 0.72;
  if (state.rival.isDrought || moisture <= 3 || netMoisture < 0) {
    moistureWeight = 2.4;
  } else if (moisture < CONFIG.aiDewTapLowMoisture || netMoisture < CONFIG.aiDewTapMinNetMoisture) {
    moistureWeight = 1.45;
  } else if (moisture >= 20 && netMoisture >= 2) {
    moistureWeight = 0.35;
  }

  let sporesWeight = 0.85;
  if (turnsLeft <= 15) {
    sporesWeight = 1.35;
  }
  if (state.turn >= 18 && state.rival.resources.spores < state.resources.spores) {
    sporesWeight += 0.2;
  }

  return {
    sugar: sugarWeight,
    moisture: moistureWeight,
    spores: sporesWeight,
  };
}

function weightedYield(
  y: { sugar: number; moisture: number; spores: number },
  w: ResourceWeights
): number {
  return y.sugar * w.sugar + y.moisture * w.moisture + y.spores * w.spores;
}

function getDistrictStrategicBonus(district: DistrictType | null): number {
  if (!district) return 0;
  switch (district) {
    case 'pin_forest':
      return 10;
    case 'spore_head':
      return 9;
    case 'dew_tap':
      return 9;
    case 'brush':
      return 8;
  }
}

/**
 * Checks whether removing `removeKey` from `colony` splits its owned territory
 * into more connected components, returning the size of the disconnected side
 * (0 if it does not split).
 */
function computeSplitComponentSize(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  removeKey: string
): number {
  const target = hexes.get(removeKey);
  if (!target || target.owner !== colony) return 0;

  const sameOwnerNeighbors: HexTile[] = [];
  for (const dir of HEX_DIRECTIONS) {
    const nb = hexes.get(hexKey(target.q + dir.q, target.r + dir.r));
    if (nb && nb.owner === colony) {
      sameOwnerNeighbors.push(nb);
    }
  }
  if (sameOwnerNeighbors.length < 2) return 0;

  // Quick check: if all owned neighbors are mutually adjacent in a single chain, no split is possible
  let allNeighborsConnectedLocally = true;
  const localVisited = new Set<string>([sameOwnerNeighbors[0].key]);
  const localQueue: HexTile[] = [sameOwnerNeighbors[0]];
  let lh = 0;
  while (lh < localQueue.length) {
    const cur = localQueue[lh++];
    for (const other of sameOwnerNeighbors) {
      if (localVisited.has(other.key)) continue;
      if (hexDistance(cur, other) === 1) {
        localVisited.add(other.key);
        localQueue.push(other);
      }
    }
  }
  if (localVisited.size === sameOwnerNeighbors.length) {
    allNeighborsConnectedLocally = true;
  } else {
    allNeighborsConnectedLocally = false;
  }
  if (allNeighborsConnectedLocally) return 0;

  // BFS from the first owned neighbor across colony hexes excluding removeKey
  const visited = new Set<string>([removeKey, sameOwnerNeighbors[0].key]);
  const queue: HexTile[] = [sameOwnerNeighbors[0]];
  let head = 0;
  let compSize = 1;

  while (head < queue.length) {
    const cur = queue[head++];
    for (const dir of HEX_DIRECTIONS) {
      const nKey = hexKey(cur.q + dir.q, cur.r + dir.r);
      if (visited.has(nKey)) continue;
      const nb = hexes.get(nKey);
      if (!nb || nb.owner !== colony) continue;
      visited.add(nKey);
      compSize++;
      queue.push(nb);
    }
  }

  let totalOwnedExcludingTarget = 0;
  for (const h of hexes.values()) {
    if (h.owner === colony && h.key !== removeKey) {
      totalOwnedExcludingTarget++;
    }
  }

  if (compSize >= totalOwnedExcludingTarget) return 0;
  return Math.min(compSize, totalOwnedExcludingTarget - compSize);
}

/**
 * Evaluates what a player hex is worth to take (its yield to player & rival,
 * any district on it, x3 for player's Capital, and a split-territory bonus).
 */
function evaluatePlayerHexValueForRival(
  state: GameState,
  hex: HexTile,
  turnsLeft: number,
  weights: ResourceWeights
): number {
  const playerTerrainYield = getTerrainYieldForColony(
    'player',
    hex.terrain,
    state.playerTraits,
    state.playerMold,
    getColonyEnzymes(state, 'player')
  );
  const playerDistrictYield = hex.district
    ? getDistrictYield(hex.district, hex.terrain, state.playerTraits)
    : { sugar: 0, moisture: 0, spores: 0 };

  const rivalTerrainYield = getTerrainYieldForColony(
    'rival',
    hex.terrain,
    state.rival.traits,
    state.rival.mold,
    getColonyEnzymes(state, 'rival')
  );

  const playerHorizon = Math.min(7, turnsLeft);
  const rivalHorizon = Math.min(5, turnsLeft);

  const deniedTerrain =
    (playerTerrainYield.sugar * 1.0 +
      playerTerrainYield.moisture * 0.7 +
      playerTerrainYield.spores * 0.95) *
    playerHorizon;
  const deniedDistrict =
    (playerDistrictYield.sugar * 1.15 +
      playerDistrictYield.moisture * 0.8 +
      playerDistrictYield.spores * 1.05) *
      Math.min(10, turnsLeft) +
    getDistrictStrategicBonus(hex.district);
  const gainedTerrain = weightedYield(rivalTerrainYield, weights) * rivalHorizon;

  // Base territory swing value (each conquest is a +1/-1 domination swing and +20 end score swing)
  let value = 5.5 + deniedTerrain * 0.65 + deniedDistrict * 0.7 + gainedTerrain * 0.65;

  // Last 15 turns: land counts 10 points per hex in Score (conquest = +20 point swing)
  if (turnsLeft <= 15) {
    const urgency = 1 + (15 - turnsLeft) / 15;
    value += 11.5 * urgency;
  }

  // Splitting player territory in two is a huge tactical win
  const splitSize = computeSplitComponentSize(state.hexes, 'player', hex.key);
  if (splitSize > 0) {
    value += 14 + Math.min(12, splitSize * 2);
  }

  // Capital Siege bonus: conquering hexes adjacent to the player's Capital collapses its defense!
  const distToPlayerCap = hexDistance(hex, state.playerCapitalCoord);
  if (distToPlayerCap === 1) {
    value += 28;
  } else if (distToPlayerCap === 2) {
    value += 9;
  }

  // Capital is x3 value plus instant-victory priority
  if (hex.isCapital) {
    value = value * 3 + 180;
  }

  return value;
}

/**
 * Evaluates what a rival hex would cost the rival if the player conquered it on the next turn.
 * Used for Hard's 1-step lookahead and Defence prioritization.
 */
function evaluateRivalHexLossIfConquered(
  state: GameState,
  hex: HexTile,
  turnsLeft: number,
  weights: ResourceWeights
): number {
  const rivalTerrainYield = getTerrainYieldForColony(
    'rival',
    hex.terrain,
    state.rival.traits,
    state.rival.mold,
    getColonyEnzymes(state, 'rival')
  );
  const rivalDistrictYield = hex.district
    ? getDistrictYield(hex.district, hex.terrain, state.rival.traits)
    : { sugar: 0, moisture: 0, spores: 0 };

  const horizon = Math.min(7, turnsLeft);
  let loss =
    5.0 +
    weightedYield(rivalTerrainYield, weights) * horizon * 0.7 +
    weightedYield(rivalDistrictYield, weights) * Math.min(10, turnsLeft) * 0.8 +
    getDistrictStrategicBonus(hex.district);

  const splitSize = computeSplitComponentSize(state.hexes, 'rival', hex.key);
  if (splitSize > 0) {
    loss += 10 + Math.min(10, splitSize * 1.5);
  }

  if (turnsLeft <= 15) {
    const urgency = 1 + (15 - turnsLeft) / 15;
    loss += 10.5 * urgency;
  }

  if (hex.isCapital) {
    loss = loss * 3 + 150;
  }

  return loss;
}

/**
 * Finds rival hexes the player could conquer on their next turn (ignoring playerConquestsThisTurn),
 * using the shared conquest breakdown (neighbours + pressure + Leech yeast).
 */
function findThreatenedRivalHexes(
  state: GameState
): Map<string, ThreatenedHexInfo> {
  const threatened = new Map<string, ThreatenedHexInfo>();

  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'rival') continue;
    if (!isAdjacentToColony(state.hexes, hex, 'player')) continue;
    const bd = getConquestBreakdown(state, 'player', hex.key);
    if (!bd || !bd.touching) continue;

    let importance = 6;
    if (hex.isCapital) importance = 48;
    else if (hex.district !== null) importance = 18;

    if (bd.support >= bd.needed) {
      threatened.set(hex.key, {
        hex,
        importance,
        directlyConquerable: true,
      });
    } else if (bd.support === bd.needed - 1 && importance >= 18) {
      threatened.set(hex.key, {
        hex,
        importance: importance * 0.5,
        directlyConquerable: false,
      });
    }
  }

  return threatened;
}

/**
 * Computes the value of the player's best possible conquest on their next turn
 * (ignoring `playerConquestsThisTurn` since we evaluate the player's upcoming turn).
 */
function computeBestPlayerConquestThreat(
  state: GameState,
  turnsLeft: number,
  weights: ResourceWeights
): number {
  if (state.isGameOver) {
    return state.winner === 'rival' ? -500 : 500;
  }

  let bestThreat = 0;
  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'rival') continue;
    if (!isAdjacentToColony(state.hexes, hex, 'player')) continue;
    const bd = getConquestBreakdown(state, 'player', hex.key);
    if (!bd || bd.biofilmProtected || !bd.touching || bd.support < bd.needed) continue;

    const lossValue = evaluateRivalHexLossIfConquered(state, hex, turnsLeft, weights);
    if (lossValue > bestThreat) {
      bestThreat = lossValue;
    }
  }

  return bestThreat;
}

function findCounterStepsToUnownedFood(
  state: GameState,
  startHex: HexTile
): number | null {
  const maxDist = CONFIG.aiCounterMaxDist;
  const visited = new Set<string>([startHex.key]);
  const queue: Array<{ q: number; r: number; dist: number }> = [
    { q: startHex.q, r: startHex.r, dist: 0 },
  ];
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    const nextDist = cur.dist + 1;
    if (nextDist > maxDist) continue;

    for (const dir of HEX_DIRECTIONS) {
      const nq = cur.q + dir.q;
      const nr = cur.r + dir.r;
      const nKey = hexKey(nq, nr);
      if (visited.has(nKey)) continue;
      const nb = state.hexes.get(nKey);
      if (!nb || nb.owner !== null) continue;

      if (
        nb.terrain !== 'counter' &&
        isHabitableForColony(
          'rival',
          nb.terrain,
          state.rival.traits,
          state.rival.mold,
          getColonyEnzymes(state, 'rival')
        )
      ) {
        return nextDist;
      }

      if (nb.terrain === 'counter' && nextDist < maxDist) {
        visited.add(nKey);
        queue.push({ q: nq, r: nr, dist: nextDist });
      }
    }
  }

  return null;
}

function buildBoardContext(state: GameState): BoardContext {
  const diffDef = getDifficultyDefinition(state.difficulty);
  const turnsLeft = Math.max(1, CONFIG.turnLimit - state.turn + 1);
  const ownedCount = countColonyHexes(state.hexes, 'rival');
  const playerOwnedCount = countColonyHexes(state.hexes, 'player');
  const income = calculateTurnIncomeForColony(
    state.hexes,
    'rival',
    state.rival.traits,
    state.rival.mold,
    state.yeastCells,
    getColonyEnzymes(state, 'rival'),
    getColonyMutations(state, 'rival'),
    state.playerTraits
  );
  const upkeep =
    getNextUpkeep(ownedCount) +
    getTotalDryMoistureDrainForColony(state.hexes, state.yeastCells, 'rival');
  const netMoisture = income.moisture - upkeep;
  const sugar = state.rival.resources.sugar;
  const moisture = state.rival.resources.moisture;
  const spores = state.rival.resources.spores;
  const weights = getResourceWeights(state, income.sugar, moisture, netMoisture, turnsLeft);

  const rivalBrushRange = hasColonyTrait(state, 'rival', 'antibiotic_halo')
    ? CONFIG.antibioticHaloRange
    : CONFIG.baseBrushRange;
  const rivalBrushDamage = hasColonyTrait(state, 'rival', 'antibiotic_surge')
    ? CONFIG.antibioticSurgeBrushDamage
    : CONFIG.brushDamage;
  const rivalBacteriaAttackCost = getBacteriaAttackCostForColony(
    state,
    'rival'
  );

  const existingRivalBrushes: HexTile[] = [];
  let isTouchingPlayer = false;
  let isNearPlayer = false;
  let minDistToPlayerCap = Infinity;

  for (const hex of state.hexes.values()) {
    if (hex.owner === 'rival') {
      if (hex.district === 'brush') {
        existingRivalBrushes.push(hex);
      }
      const dCap = hexDistance(hex, state.playerCapitalCoord);
      if (dCap < minDistToPlayerCap) {
        minDistToPlayerCap = dCap;
      }
    }
    if (hex.owner === 'player') {
      if (!isTouchingPlayer && isColonyWithinDistance(state.hexes, hex, 'rival', 1)) {
        isTouchingPlayer = true;
        isNearPlayer = true;
      } else if (!isNearPlayer && isColonyWithinDistance(state.hexes, hex, 'rival', 3)) {
        isNearPlayer = true;
      }
    }
  }
  const aliveRivalYeast = state.yeastCells.filter((c) => c.owner === 'rival').length;
  const maxRivalYeast = getMaxYeastAlive(state.rival.traits);
  const maxRivalStack = getYeastMaxStack(state.rival.traits);
  const firstRivalLeechBonus = state.rival.traits.includes('dimorphic_switch')
    ? CONFIG.dimorphicLeechFirstBonus
    : CONFIG.yeastLeechDiscount;
  const hasYeastAvailable =
    state.rival.yeastSpreadThisTurn < 1 && aliveRivalYeast < maxRivalYeast;

  let nearbyBacteriaCount = 0;
  for (const swarm of state.swarms) {
    if (isColonyWithinDistance(state.hexes, swarm, 'rival', 3)) {
      nearbyBacteriaCount++;
    }
  }
  const nestsWithin3OfRival: BacteriaNest[] = [];
  for (const nest of state.nests) {
    if (isColonyWithinDistance(state.hexes, nest, 'rival', 3)) {
      nearbyBacteriaCount++;
      nestsWithin3OfRival.push(nest);
    }
  }

  const recentBacteriaEatenLast3Turns =
    getRecentRivalBacteriaLossesLast3Turns(state);

  const threatenedRivalHexes = diffDef.aiUseDefence
    ? findThreatenedRivalHexes(state)
    : new Map<string, ThreatenedHexInfo>();

  // Identify rival's best planned conquest targets (adjacent to rival territory)
  const plannedConquests: PlannedConquestInfo[] = [];
  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'player') continue;
    if (!isAdjacentToColony(state.hexes, hex, 'rival')) continue;
    const bd = getConquestBreakdown(state, 'rival', hex.key);
    if (!bd || !bd.touching) continue;

    const value = evaluatePlayerHexValueForRival(state, hex, turnsLeft, weights);
    const currentLeechStacks = countAdjacentColonyYeastByStrain(
      state.yeastCells,
      'rival',
      hex,
      'leech'
    );
    const nextLeechDelta =
      currentLeechStacks === 0
        ? firstRivalLeechBonus
        : currentLeechStacks < maxRivalStack
          ? CONFIG.yeastLeechExtraDiscount
          : 0;
    const unlockableByLeech =
      nextLeechDelta > 0 &&
      bd.support < bd.needed &&
      bd.support + nextLeechDelta >= bd.needed;

    plannedConquests.push({
      hex,
      value,
      cost: bd.cost,
      diff: bd.support,
      requiredMargin: bd.needed,
      unlockableByLeech,
    });
  }

  plannedConquests.sort((a, b) => {
    const aNet = a.value - a.cost * 0.8 + (a.unlockableByLeech ? 6 : 0);
    const bNet = b.value - b.cost * 0.8 + (b.unlockableByLeech ? 6 : 0);
    return bNet - aNet;
  });

  const leechUnlockableKeys = new Set<string>();
  const plannedConquestTopKeys = new Set<string>();
  for (let i = 0; i < plannedConquests.length; i++) {
    const pc = plannedConquests[i];
    if (pc.unlockableByLeech) {
      leechUnlockableKeys.add(pc.hex.key);
    }
    if (i < 4) {
      plannedConquestTopKeys.add(pc.hex.key);
    }
  }

  return {
    turnsLeft,
    ownedCount,
    playerOwnedCount,
    income,
    upkeep,
    netMoisture,
    sugar,
    moisture,
    spores,
    weights,
    useDefence: diffDef.aiUseDefence,
    useSaving: diffDef.aiUseSaving,
    useLookahead: diffDef.aiUseLookahead,
    pickTopN: diffDef.aiPickTopN,
    nestAware: diffDef.aiNestAware,
    sporeFarm: diffDef.aiSporeFarm,
    brushBias: diffDef.aiBrushBias,
    isNearPlayer,
    isTouchingPlayer,
    minDistToPlayerCap,
    hasYeastAvailable,
    threatenedRivalHexes,
    plannedConquests,
    leechUnlockableKeys,
    plannedConquestTopKeys,
    existingRivalBrushes,
    rivalBrushRange,
    rivalBrushDamage,
    rivalBacteriaAttackCost,
    nearbyBacteriaCount,
    recentBacteriaEatenLast3Turns,
    nestsWithin3OfRival,
  };
}

function generateYeastCandidates(
  state: GameState,
  ctx: BoardContext,
  attacksUsed: number,
  maxAttacks: number,
  candidates: CandidateAction[]
): void {
  const costFactor = Math.max(
    0.22,
    Math.min(1.0, 12 / Math.max(8, ctx.income.sugar))
  );

  const rivalYeastAttackCost = getYeastAttackCost();
  const rivalYeastDamage = getYeastAttackDamageForColony(state, 'rival');
  const rivalMaxStack = getYeastMaxStack(state.rival.traits);
  const rivalFirstLeechBonus = state.rival.traits.includes('dimorphic_switch')
    ? CONFIG.dimorphicLeechFirstBonus
    : CONFIG.yeastLeechDiscount;

  // 1) ATTACK ENEMY YEAST: score player yeast (x0.4 everywhere except on or next to rival Capital)
  if (attacksUsed < maxAttacks && ctx.sugar >= rivalYeastAttackCost) {
    for (const cell of state.yeastCells) {
      if (cell.owner !== 'player') continue;
      if (!canAttackEnemyYeastForColony(state, 'rival', cell.key)) continue;

      const passiveHits = countColonyAntibioticSourcesInRange(
        state.hexes,
        'rival',
        state.rival.traits,
        cell
      );
      const passiveDmg = passiveHits * CONFIG.brushDamage;
      if (cell.hp - passiveDmg <= 0) {
        // Rival Brush/Capital will destroy this yeast passively this turn
        continue;
      }

      const nearRivalCapital =
        hexDistance(cell, state.rival.capitalCoord) <= 1;

      let touchedRivalHexes = 0;
      let touchesThreatened = false;
      const standingHex = state.hexes.get(cell.key);
      if (standingHex && standingHex.owner === 'rival') {
        touchedRivalHexes++;
        if (ctx.threatenedRivalHexes.has(standingHex.key)) {
          touchesThreatened = true;
        }
      }
      for (const dir of HEX_DIRECTIONS) {
        const nb = state.hexes.get(hexKey(cell.q + dir.q, cell.r + dir.r));
        if (!nb || nb.owner !== 'rival') continue;
        touchedRivalHexes++;
        if (ctx.threatenedRivalHexes.has(nb.key)) {
          touchesThreatened = true;
        }
      }

      if (!nearRivalCapital && touchedRivalHexes < 2) continue;

      let value = 20 + touchedRivalHexes * 6;
      if (cell.strain === 'dry' && (state.rival.isDrought || ctx.moisture <= 12 || ctx.netMoisture <= 1)) {
        value += 16;
      }
      if (cell.strain === 'leech' && touchesThreatened) {
        value += 12;
      }
      // Strongly prioritize finishing yeast already damaged
      if (cell.hp < cell.maxHp) {
        value += 30;
      }
      if (cell.hp - passiveDmg <= rivalYeastDamage) {
        value += 14;
      }

      let score = value - rivalYeastAttackCost * costFactor;
      if (!nearRivalCapital) {
        score *= 0.4;
      }
      if (score > 0) {
        const targetKey = cell.key;
        candidates.push({
          kind: 'kill_yeast',
          score,
          sugarCost: rivalYeastAttackCost,
          tieKey: `kill_yeast:${targetKey}`,
          targetKey,
          isUrgentDefence: nearRivalCapital,
          apply: (s) => attackEnemyYeastForColony(s, 'rival', targetKey),
        });
      }
    }
  }

  // 2) PLACE LEECH YEAST (0 placement cost, 2 Sugar/turn upkeep, 4 turns of life)
  const existingUpkeep = getColonyYeastUpkeep(
    state.yeastCells,
    'rival',
    state.rival.traits
  );
  const aliveRivalCount = state.yeastCells.filter((c) => c.owner === 'rival').length;
  const nextYeastIsFree =
    aliveRivalCount === 0 && state.rival.traits.includes('dimorphic_switch');
  const nextUpkeepStep = nextYeastIsFree ? 0 : CONFIG.yeastUpkeepCost;
  const upkeepHorizon = Math.min(CONFIG.yeastLeechLifespan - 1, ctx.turnsLeft);
  const upkeepCostPenalty =
    upkeepHorizon * nextUpkeepStep * costFactor;
  const totalPlacementCostPenalty =
    CONFIG.yeastSpreadCost * costFactor + upkeepCostPenalty;

  // Avoid placing yeast if rival can't sustainably afford its Sugar upkeep
  if (ctx.income.sugar - existingUpkeep - nextUpkeepStep < 2) {
    return;
  }

  const canConquerMoreThisTurn =
    state.rival.conquestsThisTurn < getMaxConquestsPerTurn(state, 'rival');
  const rivalHasOsmotic = hasColonyTrait(state, 'rival', 'osmotic_yeast');
  const leechYieldMult = rivalHasOsmotic ? 1.55 : 1.1;

  for (const hex of state.hexes.values()) {
    // Leech is placed on an enemy (player) hex next to rival territory
    if (hex.owner !== 'player') continue;
    if (!canSpreadYeastForColony(state, 'rival', hex.key, 'leech')) continue;

    // Skip hexes where the new Leech would be immediately blocked by a player Leech or Biofilm
    const wouldBeBlocked = state.yeastCells.some(
      (c) =>
        c.owner === 'player' &&
        (c.strain === 'leech' || c.strain === 'biofilm') &&
        hexDistance(c, hex) <= 1
    );
    if (wouldBeBlocked) continue;

    let bestConquestGain = 0;
    let yieldDenialBonus = 0;

    // Evaluate the hex itself AND all adjacent player hexes (distance <= 1)
    const affectedHexes: HexTile[] = [hex];
    for (const dir of HEX_DIRECTIONS) {
      const nb = state.hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (nb && nb.owner === 'player') {
        affectedHexes.push(nb);
      }
    }

    for (const nb of affectedHexes) {
      const currentStacks = countAdjacentColonyYeastByStrain(
        state.yeastCells,
        'rival',
        nb,
        'leech'
      );
      if (currentStacks >= rivalMaxStack) continue;

      const addedBonus =
        currentStacks === 0
          ? rivalFirstLeechBonus
          : CONFIG.yeastLeechExtraDiscount;

      const bd = getConquestBreakdown(state, 'rival', nb.key);
      if (!bd || bd.biofilmProtected) continue;

      const hexVal = evaluatePlayerHexValueForRival(
        state,
        nb,
        ctx.turnsLeft,
        ctx.weights
      );

      // First Leech cuts the enemy hex's yield (half, or quarter with Osmotic Yeast)
      if (currentStacks === 0) {
        const pYield = getTerrainYieldForColony(
          'player',
          nb.terrain,
          state.playerTraits,
          state.playerMold,
          getColonyEnzymes(state, 'player')
        );
        yieldDenialBonus +=
          (pYield.sugar + pYield.moisture + pYield.spores) * leechYieldMult;
        if (nb.district) yieldDenialBonus += rivalHasOsmotic ? 3.5 : 2.5;
      }

      if (bd.support < bd.needed) {
        if (bd.support + addedBonus >= bd.needed) {
          // Directly unlocks conquest (including via stacking!)
          const canFollowUpNow =
            canConquerMoreThisTurn &&
            ctx.sugar - CONFIG.yeastSpreadCost >= bd.cost;
          const gain = hexVal * (canFollowUpNow ? 0.92 : 0.52);
          if (gain > bestConquestGain) {
            bestConquestGain = gain;
          }
        } else if (
          bd.support + addedBonus === bd.needed - 1 &&
          (nb.isCapital || nb.district !== null)
        ) {
          // Advances a stack toward cracking a Capital or district
          const setupGain = hexVal * 0.25;
          if (setupGain > bestConquestGain) {
            bestConquestGain = setupGain;
          }
        }
      }
    }

    if (bestConquestGain > 0 || yieldDenialBonus >= 5) {
      const score =
        bestConquestGain +
        Math.min(7, yieldDenialBonus) -
        totalPlacementCostPenalty;
      if (score > 0) {
        const targetKey = hex.key;
        candidates.push({
          kind: 'raise_yeast',
          score,
          sugarCost: CONFIG.yeastSpreadCost,
          tieKey: `spread_yeast:leech:${targetKey}`,
          targetKey,
          apply: (s) => spreadYeastForColony(s, 'rival', targetKey, 'leech'),
        });
      }
    }
  }
}

function generateConquestCandidates(
  state: GameState,
  ctx: BoardContext,
  candidates: CandidateAction[],
  unaffordable: UnaffordableOpportunity[]
): void {
  if (state.rival.conquestsThisTurn >= getMaxConquestsPerTurn(state, 'rival')) {
    return;
  }

  const conquerableKeys = getConquerableHexKeysForColony(state, 'rival');
  const costFactor = Math.max(0.22, Math.min(1.0, 12 / Math.max(8, ctx.income.sugar)));

  if (conquerableKeys.size === 0) return;

  for (const key of conquerableKeys) {
    const hex = state.hexes.get(key);
    if (!hex) continue;

    const cost = getConquestCostForHex(state, 'rival', key);
    const isCladosporiumNonCap =
      state.playerMold === 'cladosporium' && !hex.isCapital;
    const isDamagedByRival =
      isCladosporiumNonCap && isHexDamagedBy(state, hex, 'rival');
    const isFirstCladosporiumHit = isCladosporiumNonCap && !isDamagedByRival;

    let score = evaluatePlayerHexValueForRival(state, hex, ctx.turnsLeft, ctx.weights);

    // Capital defense (all difficulties): +20 score to conquer a player hex within 2 of rival's own Capital
    if (hexDistance(hex, state.rival.capitalCoord) <= 2) {
      score += 20;
    }

    // Defence bonus: conquering a player hex adjacent to a threatened rival hex causes a +2 margin swing!
    let isUrgentDefence = false;
    if (ctx.useDefence && ctx.threatenedRivalHexes.size > 0) {
      for (const dir of HEX_DIRECTIONS) {
        const nbKey = hexKey(hex.q + dir.q, hex.r + dir.r);
        const threat = ctx.threatenedRivalHexes.get(nbKey);
        if (threat) {
          score += threat.importance * (isFirstCladosporiumHit ? 0.55 : 1.15);
          if (
            !isFirstCladosporiumHit &&
            threat.directlyConquerable &&
            threat.importance >= 18
          ) {
            isUrgentDefence = true;
          }
        }
      }
    }

    if (isFirstCladosporiumHit) {
      score *= 0.65;
    } else if (isDamagedByRival) {
      score += 6;
    }

    // Check drought risk (ignored if winning via Capital or only damaging Cladosporium)
    if (!hex.isCapital && !isUrgentDefence && !isFirstCladosporiumHit) {
      const tileYield = getTerrainYieldForColony(
        'rival',
        hex.terrain,
        state.rival.traits,
        state.rival.mold,
        getColonyEnzymes(state, 'rival')
      );
      const netAfter =
        ctx.income.moisture + tileYield.moisture - getNextUpkeep(ctx.ownedCount + 1);
      if (netAfter < 0 && ctx.moisture + netAfter < 1) {
        score -= 10;
      }
    }

    score -= cost * 0.85 * costFactor;
    if (score <= 0) continue;

    if (ctx.sugar >= cost) {
      candidates.push({
        kind: 'conquer',
        score,
        sugarCost: cost,
        tieKey: `conquer:${key}`,
        targetKey: key,
        isUrgentDefence,
        isGameWinning: hex.isCapital,
        apply: (s) => conquerHexForColony(s, 'rival', key),
      });
    } else {
      unaffordable.push({ score, sugarCost: cost });
    }
  }
}

function generateClaimCandidates(
  state: GameState,
  ctx: BoardContext,
  candidates: CandidateAction[]
): void {
  const claimableKeys = getClaimableHexKeysForColony(state, 'rival');
  if (claimableKeys.size === 0) return;

  const upkeepAfter = getNextUpkeep(ctx.ownedCount + 1);
  const horizon = Math.min(5, ctx.turnsLeft);
  const costFactor = Math.max(0.18, Math.min(0.95, 11 / Math.max(8, ctx.income.sugar)));

  // Check if rival has non-counter habitable claims (affects how urgent counter bridges are)
  let nonCounterClaimCount = 0;
  for (const k of claimableKeys) {
    const h = state.hexes.get(k);
    if (h && h.terrain !== 'counter') nonCounterClaimCount++;
  }

  for (const key of claimableKeys) {
    const hex = state.hexes.get(key);
    if (!hex) continue;

    const cost = getClaimCostForHex(state, 'rival', key);
    if (cost === null || ctx.sugar < cost) continue;

    const counts = countNeighborOwners(state.hexes, hex);
    const tileYield = getTerrainYieldForColony(
      'rival',
      hex.terrain,
      state.rival.traits,
      state.rival.mold,
      getColonyEnzymes(state, 'rival')
    );

    let value = 0;
    if (hex.terrain === 'counter') {
      const distToFood = findCounterStepsToUnownedFood(state, hex);
      if (distToFood === null) continue;
      // Bridges become much more valuable when running low on food hexes to expand into
      const islandBonus = nonCounterClaimCount <= 2 ? 5.5 : 2.0;
      value = 6.2 + islandBonus - distToFood * 1.3;
    } else if (hex.terrain === 'crust') {
      value = 4.2;
    } else {
      // Tile yield over the next ~5 turns + domination progress value
      value = weightedYield(tileYield, ctx.weights) * horizon + 4.8;
    }

    // Last 15 turns: every owned hex adds +10 to final Score
    if (ctx.turnsLeft <= 15) {
      const urgency = 1 + (15 - ctx.turnsLeft) / 15;
      value += 6.5 * urgency;
    }

    // Bonus for blocking player's growth toward good terrain & setting up conquests
    let blockingAndEncircle = 0;
    let touchesRichUnowned = false;
    for (const dir of HEX_DIRECTIONS) {
      const nb = state.hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (!nb) continue;

      if (nb.owner === 'player') {
        // Claiming next to a player hex increases rival neighbor count on that player hex!
        const nbBd = getConquestBreakdown(state, 'rival', nb.key);
        const pReq = nbBd ? nbBd.needed : getRequiredConquestMarginForHex(state, 'rival', 'player', nb);
        const pDiffAfter = nbBd ? nbBd.support + 1 : countNeighborOwners(state.hexes, nb).rival + 1 - countNeighborOwners(state.hexes, nb).player;

        if (nb.isCapital) {
          blockingAndEncircle += 14;
        } else if (nb.district !== null) {
          blockingAndEncircle += 7.0;
        } else {
          blockingAndEncircle += 3.2;
        }

        if (pDiffAfter >= pReq) {
          // Immediately unlocks conquest of nb!
          blockingAndEncircle += nb.isCapital ? 30 : nb.district ? 12 : 8.5;
        } else if (pDiffAfter === pReq - 1) {
          // Makes nb immediately Leech-unlockable (or 1 hex from encirclement)!
          blockingAndEncircle += ctx.hasYeastAvailable ? 11.5 : 5.5;
        }
      } else if (nb.owner === null && nb.terrain !== 'counter' && nb.terrain !== 'crust') {
        const nbY = getTerrainYieldForColony(
          'rival',
          nb.terrain,
          state.rival.traits,
          state.rival.mold,
          getColonyEnzymes(state, 'rival')
        );
        if (nbY.sugar + nbY.spores + nbY.moisture >= 2) {
          touchesRichUnowned = true;
        }
        // Flanking bonus: claiming `hex` reinforces an adjacent enemy notch hex `nb` so we can safely step into `nb` next!
        const nbCounts = countNeighborOwners(state.hexes, nb);
        if (nbCounts.player >= 2 && nbCounts.rival + 1 >= nbCounts.player) {
          blockingAndEncircle += 8.0;
        }
      }
    }

    if (
      (counts.player > 0 || isColonyWithinDistance(state.hexes, hex, 'player', 2)) &&
      (touchesRichUnowned || tileYield.sugar + tileYield.spores + tileYield.moisture >= 2)
    ) {
      blockingAndEncircle += 4.2;
    }
    value += blockingAndEncircle;

    if (ctx.nestAware > 0 || ctx.sporeFarm > 0) {
      for (const nest of state.nests) {
        if (hexDistance(nest, hex) > CONFIG.nestWakeRange) continue;
        let dUs = Infinity, dEnemy = Infinity;
        for (const h of state.hexes.values()) {
          if (h.owner === 'rival') dUs = Math.min(dUs, hexDistance(h, nest));
          else if (h.owner === 'player') dEnemy = Math.min(dEnemy, hexDistance(h, nest));
        }
        const dNew = hexDistance(hex, nest);
        if (!nest.awake && Math.min(dUs, dEnemy) <= CONFIG.nestWakeRange) continue; // waking anyway
        if (nest.awake && dNew >= Math.min(dUs, dEnemy)) continue;                 // not the new nearest target
        const covered = ctx.existingRivalBrushes.some((b) => hexDistance(b, nest) <= ctx.rivalBrushRange)
          || hexDistance(state.rival.capitalCoord, nest) <= ctx.rivalBrushRange;
        if (covered) value += ctx.sporeFarm * 10;            // our Brush farms its swarms for Spores
        else value -= ctx.nestAware * (nest.awake ? 9 : 12); // don't wake / feed bacteria next to us
      }
    }

    // Defence bonus: claiming adjacent to a threatened rival hex boosts its defense margin by +1
    let isUrgentDefence = false;
    if (ctx.useDefence && ctx.threatenedRivalHexes.size > 0) {
      for (const dir of HEX_DIRECTIONS) {
        const nbKey = hexKey(hex.q + dir.q, hex.r + dir.r);
        const threat = ctx.threatenedRivalHexes.get(nbKey);
        if (threat) {
          value += threat.importance * 0.9;
          if (threat.directlyConquerable && threat.importance >= 18) {
            isUrgentDefence = true;
          }
        }
      }
    }

    // Danger penalty: could the player conquer this hex immediately next turn (including pressure & Leech)?
    const reqPlayerMargin = getRequiredConquestMarginForHex(
      state,
      'player',
      'rival',
      hex
    );
    const playerPressureAfter = getAttackerPressure(
      state.hexes,
      'player',
      hex,
      state.difficulty,
      state.playerTraits,
      state.rival.traits
    ).pressure;
    const playerLeechAfter = getLeechYeastBonus(
      countAdjacentColonyYeastByStrain(state.yeastCells, 'player', hex, 'leech'),
      state.playerTraits
    );
    const playerSupportAfter =
      counts.player - counts.rival + playerPressureAfter + playerLeechAfter;
    if (counts.player > 0 && playerSupportAfter >= reqPlayerMargin) {
      if (!isUrgentDefence) {
        value -= 28;
      } else {
        value -= 6;
      }
    } else if (counts.player > 0 && playerSupportAfter === reqPlayerMargin - 1) {
      value -= 2.2;
    }

    // Swarm danger penalty: avoid claiming a hex right next to a living swarm we cannot kill this turn
    if (!isUrgentDefence && state.swarms.length > 0) {
      for (const swarm of state.swarms) {
        if (hexDistance(hex, swarm) !== 1) continue;
        const passiveHits = countColonyAntibioticSourcesInRange(
          state.hexes,
          'rival',
          state.rival.traits,
          swarm
        );
        const remHp = swarm.hp - passiveHits * ctx.rivalBrushDamage;
        if (remHp <= 0) continue;
        const neededSugar =
          Math.ceil(remHp / CONFIG.attackDamage) * ctx.rivalBacteriaAttackCost;
        if (ctx.sugar - cost < neededSugar) {
          value -= 22;
          break;
        }
      }
    }

    // Moisture upkeep / drought guard
    const netMoistureAfter =
      ctx.income.moisture + tileYield.moisture - upkeepAfter;
    if (netMoistureAfter < CONFIG.aiClaimMinNetMoistureAfter) {
      if (!isUrgentDefence) {
        if (ctx.moisture + netMoistureAfter < 2) {
          value -= 22;
        } else if (ctx.moisture < CONFIG.aiDewTapLowMoisture) {
          value -= 9;
        } else {
          value -= 2.5;
        }
      }
    }

    // Strategic advance toward the player's Capital to contest center & crack the enemy border
    const distToPlayerCap = hexDistance(hex, state.playerCapitalCoord);
    value += Math.max(0, 14 - distToPlayerCap) * 0.65;
    if (distToPlayerCap < ctx.minDistToPlayerCap && ctx.ownedCount >= 9) {
      // Spearhead bonus: strictly pushing our frontier closer to the player's Capital!
      value += ctx.income.sugar >= 18 ? 9.5 : 6.0;
    }

    // Close in on nearby awake nests sitting just out of attack range (distance 2) so we can kill them
    if (ctx.ownedCount >= 9 && ctx.nestsWithin3OfRival.length > 0) {
      for (const nest of ctx.nestsWithin3OfRival) {
        if (!nest.awake) continue;
        if (hexDistance(hex, nest) !== 1) continue;
        const alreadyAdjacent = isColonyWithinDistance(
          state.hexes,
          nest,
          'rival',
          1
        );
        if (!alreadyAdjacent) {
          value += ctx.recentBacteriaEatenLast3Turns >= 1 ? 14 : 9.5;
          break;
        }
      }
    }

    const score = value - cost * costFactor;
    if (score <= 0) continue;

    candidates.push({
      kind: 'claim',
      score,
      sugarCost: cost,
      tieKey: `claim:${key}`,
      targetKey: key,
      isUrgentDefence,
      apply: (s) => claimHexForColony(s, 'rival', key),
    });
  }
}

function generateDistrictCandidates(
  state: GameState,
  ctx: BoardContext,
  candidates: CandidateAction[],
  unaffordable: UnaffordableOpportunity[]
): void {
  const freeRivalHexes: HexTile[] = [];
  for (const hex of state.hexes.values()) {
    if (canBuildDistrictOnHexForColony(state, 'rival', hex.key)) {
      freeRivalHexes.push(hex);
    }
  }
  if (freeRivalHexes.length === 0) return;

  const economyHorizon = Math.min(13, ctx.turnsLeft);

  // 1. Economic districts: Pin Forest, Dew Tap, Spore Head
  const econTypes: Array<{ type: DistrictType; preferredTerrain: string }> = [
    { type: 'pin_forest', preferredTerrain: 'seed_hills' },
    { type: 'dew_tap', preferredTerrain: 'marsh' },
    { type: 'spore_head', preferredTerrain: 'butter_plains' },
  ];

  for (const { type, preferredTerrain } of econTypes) {
    const cost = getDistrictCost(type, state.rival.districtsBuiltCount);

    // Find best placement hex (prefer bonus terrain and safe interior hexes!)
    let bestHex: HexTile | null = null;
    let bestHexScore = -Infinity;

    for (const hex of freeRivalHexes) {
      const y = getDistrictYield(type, hex.terrain, state.rival.traits);
      const perTurn = weightedYield(y, ctx.weights);
      // Income per turn * turns left / cost
      let score = ((perTurn * economyHorizon) / Math.max(1, cost)) * 2.1 - cost * 0.35;

      if (type === 'dew_tap') {
        if (state.rival.isDrought || ctx.moisture < 5 || ctx.netMoisture < 0) {
          score += 22;
        } else if (
          ctx.moisture < CONFIG.aiDewTapLowMoisture ||
          ctx.netMoisture < CONFIG.aiDewTapMinNetMoisture
        ) {
          if (ctx.moisture >= 16 && ctx.netMoisture >= 0) {
            score -= 16;
          } else {
            score += 11;
          }
        } else if (ctx.moisture >= 14 && ctx.netMoisture >= 1) {
          score -= 16;
        }
      }

      if (type === 'pin_forest') {
        if (ctx.turnsLeft >= 15 && state.rival.districtsBuiltCount.pin_forest < 4) {
          score += 2.2;
        } else if (ctx.income.sugar >= 30) {
          score -= 6;
        }
      }

      if (type === 'spore_head') {
        if (ctx.income.spores >= 7 && ctx.turnsLeft > 15) {
          score -= 6;
        }
      }

      // Bonus for matching preferred terrain, penalty for threatened/frontline hexes
      if (hex.terrain === preferredTerrain) {
        score += 1.0;
      }
      const threat = ctx.threatenedRivalHexes.get(hex.key);
      if (threat) {
        score -= threat.directlyConquerable ? 18 : 8;
      } else {
        const counts = countNeighborOwners(state.hexes, hex);
        if (counts.player > 0) {
          score -= 3.0;
        }
      }

      if (
        score > bestHexScore + 1e-6 ||
        (Math.abs(score - bestHexScore) <= 1e-6 &&
          bestHex !== null &&
          hex.key < bestHex.key)
      ) {
        bestHexScore = score;
        bestHex = hex;
      }
    }

    if (!bestHex || bestHexScore <= 0) continue;

    const isUrgentDrought =
      type === 'dew_tap' &&
      (state.rival.isDrought || ctx.moisture < 5 || ctx.netMoisture < 0);

    if (ctx.sugar >= cost) {
      const chosenKey = bestHex.key;
      candidates.push({
        kind: 'build',
        score: bestHexScore,
        sugarCost: cost,
        tieKey: `build:${type}:${chosenKey}`,
        isUrgentDrought,
        apply: (s) => buildDistrictForColony(s, 'rival', chosenKey, type),
      });
    } else {
      unaffordable.push({ score: bestHexScore, sugarCost: cost });
    }
  }

  // 2. Brush district: scores high when 2+ rival hexes were eaten in the last 3 turns,
  // or a nest is within 3 hexes of rival land (plus active swarms / enemy yeast in range).
  {
    const cost = getDistrictCost('brush', state.rival.districtsBuiltCount);
    const range = ctx.rivalBrushRange;
    const dmg = ctx.rivalBrushDamage;
    const underHeavyBacteriaPressure = ctx.recentBacteriaEatenLast3Turns >= 2;
    const hasNearbyNest = ctx.nestsWithin3OfRival.length > 0;
    const antibioticSources: AxialCoord[] = [
      state.rival.capitalCoord,
      ...ctx.existingRivalBrushes,
    ];

    let bestBrushHex: HexTile | null = null;
    let bestBrushScore = -Infinity;
    let bestBrushUrgent = false;

    for (const hex of freeRivalHexes) {
      let tacticalValue = 0;
      let uncoveredDirectTargets = 0;
      let directTargets = 0;
      let coversUncoveredNearbyNest = false;
      let interceptsUncoveredNearbyNest = false;
      let coversUncoveredSwarm = false;

      // Evaluate swarms in or approaching range
      for (const swarm of state.swarms) {
        const d = hexDistance(hex, swarm);
        const alreadyCovered = antibioticSources.some(
          (src) => hexDistance(src, swarm) <= range
        );
        if (d <= range) {
          tacticalValue += (alreadyCovered ? 4.0 : 20.0) * dmg;
          directTargets++;
          if (!alreadyCovered) {
            uncoveredDirectTargets++;
            coversUncoveredSwarm = true;
          }
        } else if (d === range + 1 && !alreadyCovered) {
          tacticalValue += 7.0;
        }
      }

      // Evaluate bacteria nests in or near range
      for (const nest of state.nests) {
        const d = hexDistance(hex, nest);
        const alreadyDirectlyCovered = antibioticSources.some(
          (src) => hexDistance(src, nest) <= range
        );
        const alreadyGuarded = antibioticSources.some(
          (src) => hexDistance(src, nest) <= range + 1
        );
        const nestNearRival = ctx.nestsWithin3OfRival.some(
          (n) => n.id === nest.id
        );
        if (d <= range) {
          // Awake nests spawn swarms continuously — a Brush in direct range kills both nest and spawns
          const nestVal = nest.awake ? 26 : 18;
          tacticalValue += (alreadyDirectlyCovered ? nestVal * 0.2 : nestVal) * dmg;
          directTargets++;
          if (!alreadyDirectlyCovered) {
            uncoveredDirectTargets++;
            if (nestNearRival) coversUncoveredNearbyNest = true;
          }
        } else if (d === range + 1 && nestNearRival && !alreadyGuarded) {
          // Guard hex 1 step outside range facing an unguarded nearby nest intercepts incoming swarms
          tacticalValue += nest.awake ? 11.0 : 6.0;
          interceptsUncoveredNearbyNest = true;
        }
      }

      // Evaluate enemy yeast in range (Brushes damage enemy yeast by 1/turn within range)
      for (const cell of state.yeastCells) {
        if (cell.owner !== 'player') continue;
        const d = hexDistance(hex, cell);
        if (d <= range) {
          const alreadyCovered = antibioticSources.some(
            (src) => hexDistance(src, cell) <= range
          );
          tacticalValue += alreadyCovered ? 4.0 : 12.0;
          directTargets++;
          if (!alreadyCovered) {
            uncoveredDirectTargets++;
          }
        }
      }

      if (tacticalValue <= 0) continue;

      // Avoid putting a Brush where the player can instantly conquer it
      const threat = ctx.threatenedRivalHexes.get(hex.key);
      if (threat && threat.directlyConquerable) {
        tacticalValue -= 16;
      }

      // Never feed a fresh Brush directly to an adjacent swarm that will survive and eat it this turn
      let willBeEatenBySwarm = false;
      for (const swarm of state.swarms) {
        if (hexDistance(hex, swarm) !== 1) continue;
        const existingPassive =
          countColonyAntibioticSourcesInRange(
            state.hexes,
            'rival',
            state.rival.traits,
            swarm
          ) * dmg;
        const remHpAfterBrush = swarm.hp - (existingPassive + dmg);
        if (remHpAfterBrush > 0) {
          const attacksNeeded = Math.ceil(remHpAfterBrush / CONFIG.attackDamage);
          if (ctx.sugar - cost < attacksNeeded * ctx.rivalBacteriaAttackCost) {
            willBeEatenBySwarm = true;
            break;
          }
        }
      }
      if (willBeEatenBySwarm) continue;

      // Avoid clustering redundant Brushes right on top of each other unless directly covering a new target
      if (
        uncoveredDirectTargets === 0 &&
        antibioticSources.some((src) => hexDistance(src, hex) <= 1)
      ) {
        tacticalValue -= 10;
      }

      // High urgency bonus when a nest is within 3 hexes of rival land or 2+ hexes were recently eaten.
      // Pace urgency on turns 1-2 (before first spawns) and after 3+ Brushes so economy still snowballs.
      const earlyCalm = state.turn <= 2 && state.swarms.length === 0;
      const existingBrushCount = ctx.existingRivalBrushes.length;
      let urgencyBonus = 0;
      if (coversUncoveredNearbyNest) {
        if (earlyCalm) {
          urgencyBonus += 10;
        } else if (existingBrushCount < 3) {
          urgencyBonus += 32;
        } else if (existingBrushCount < 5) {
          urgencyBonus += 18;
        } else {
          urgencyBonus += 8;
        }
      } else if (hasNearbyNest && interceptsUncoveredNearbyNest) {
        if (!earlyCalm && existingBrushCount < 3) {
          urgencyBonus += 16;
        }
      }
      if (underHeavyBacteriaPressure) {
        if (coversUncoveredSwarm || coversUncoveredNearbyNest) {
          urgencyBonus += 34;
        } else if (uncoveredDirectTargets > 0 || interceptsUncoveredNearbyNest) {
          urgencyBonus += 22;
        }
      }

      // Scale cost penalty realistically so early Brushes (8-12 Sugar) beat claims when needed,
      // while 4th+ Brushes only trigger under real multi-target or sustained pressure.
      const brushScore =
        (tacticalValue / Math.max(4, cost)) * 6.0 +
        (uncoveredDirectTargets > 0 ? 10.0 : directTargets > 0 ? 3.0 : 0) +
        urgencyBonus -
        cost * 2.15;

      if (
        brushScore > bestBrushScore + 1e-6 ||
        (Math.abs(brushScore - bestBrushScore) <= 1e-6 &&
          bestBrushHex !== null &&
          hex.key < bestBrushHex.key)
      ) {
        bestBrushScore = brushScore;
        bestBrushHex = hex;
        bestBrushUrgent =
          (!earlyCalm && coversUncoveredNearbyNest && existingBrushCount < 4) ||
          (underHeavyBacteriaPressure &&
            (coversUncoveredSwarm || interceptsUncoveredNearbyNest));
      }
    }

    if (bestBrushHex && bestBrushScore > 0) {
      if (ctx.sugar >= cost) {
        const chosenKey = bestBrushHex.key;
        candidates.push({
          kind: 'build',
          score: bestBrushScore,
          sugarCost: cost,
          tieKey: `build:brush:${chosenKey}`,
          isUrgentDefence: bestBrushUrgent,
          apply: (s) => buildDistrictForColony(s, 'rival', chosenKey, 'brush'),
        });
      } else {
        unaffordable.push({ score: bestBrushScore, sugarCost: cost });
      }
    }
  }
}

function generateEvolutionCandidates(
  state: GameState,
  ctx: BoardContext,
  candidates: CandidateAction[]
): void {
  const preferredPath = MOLD_DEFAULT_PATH[state.rival.mold];

  // Precompute board stats relevant to situational traits
  let ownedCrumb = 0;
  let ownedResourceDistricts = 0;
  let playerPressureOnRivalBorder = 0;
  for (const h of state.hexes.values()) {
    if (h.owner !== 'rival') continue;
    if (h.terrain === 'crumb') ownedCrumb++;
    if (
      h.district === 'pin_forest' ||
      h.district === 'dew_tap' ||
      h.district === 'spore_head'
    ) {
      ownedResourceDistricts++;
    }
    const nbCounts = countNeighborOwners(state.hexes, h);
    if (nbCounts.player > 0 && !h.isCapital) {
      const pInfo = getAttackerPressure(
        state.hexes,
        'player',
        h,
        state.difficulty,
        state.playerTraits,
        state.rival.traits
      );
      if (pInfo.pressure > playerPressureOnRivalBorder) {
        playerPressureOnRivalBorder = pInfo.pressure;
      }
    }
  }

  const touchingJam = countColonyHexesTouchingTerrain(state.hexes, 'rival', 'jam_sea');
  const touchingSalt = countColonyHexesTouchingTerrain(state.hexes, 'rival', 'salt_field');
  const touchingCrust = countColonyHexesTouchingTerrain(state.hexes, 'rival', 'crust');
  const rivalYeastAlive = state.yeastCells.filter((c) => c.owner === 'rival').length;
  const playerYeastAlive = state.yeastCells.filter((c) => c.owner === 'player').length;

  let threatenedImportantCount = 0;
  for (const info of ctx.threatenedRivalHexes.values()) {
    if (info.importance >= 18) threatenedImportantCount++;
  }

  const claimableCount = getClaimableHexKeysForColony(state, 'rival').size;

  const rivalCoreUnlocked = hasColonyCoreUnlocked(state, 'rival');

  for (const trait of TRAIT_ORDER) {
    if (isTraitRemovedFromTree(trait)) continue;
    const status = getTraitStatusInfo(state, 'rival', trait);
    if (status.owned || status.locked || !status.affordable) continue;

    const def = CONFIG.traits[trait];
    const price = status.currentCost;

    // Late game: protect Spores score unless the trait gives an immediate combat/defense/spore boost
    if (
      state.turn > CONFIG.aiEvolutionMaxTurn &&
      trait !== 'invasive_hyphae' &&
      trait !== 'melanin_wall' &&
      trait !== 'mycotoxin' &&
      trait !== 'ferment'
    ) {
      continue;
    }

    let rawValue = 0;
    switch (trait) {
      case 'apical_growth':
        rawValue =
          state.difficulty === 'hard'
            ? ctx.isTouchingPlayer
              ? 18 + Math.min(8, ctx.plannedConquests.length * 2)
              : ctx.isNearPlayer
                ? 11
                : 5
            : ctx.isTouchingPlayer
              ? 8
              : 4;
        break;
      case 'hyphal_fusion':
        rawValue =
          ctx.turnsLeft >= 14
            ? 15 + Math.min(9, ctx.ownedCount * 0.35)
            : 5;
        break;
      case 'invasive_hyphae':
        rawValue = ctx.isTouchingPlayer
          ? 26 + Math.min(10, ctx.plannedConquests.length * 2.5)
          : ctx.isNearPlayer
            ? 15
            : 5;
        break;
      case 'fairy_ring':
        rawValue =
          state.difficulty === 'hard'
            ? ctx.isTouchingPlayer
              ? 22 + Math.min(10, ctx.ownedCount * 0.3)
              : ctx.isNearPlayer
                ? 13
                : 4
            : 4;
        break;
      case 'antibiotic_halo': {
        const sources: AxialCoord[] = [
          state.rival.capitalCoord,
          ...ctx.existingRivalBrushes,
        ];
        let range2Targets = 0;
        for (const sw of state.swarms) {
          if (sources.some((s) => hexDistance(s, sw) === CONFIG.antibioticHaloRange)) {
            range2Targets++;
          }
        }
        for (const n of state.nests) {
          if (sources.some((s) => hexDistance(s, n) === CONFIG.antibioticHaloRange)) {
            range2Targets++;
          }
        }
        for (const y of state.yeastCells) {
          if (
            y.owner === 'player' &&
            sources.some((s) => hexDistance(s, y) === CONFIG.antibioticHaloRange)
          ) {
            range2Targets++;
          }
        }
        rawValue =
          ctx.nearbyBacteriaCount * 4.5 +
          ctx.existingRivalBrushes.length * 4.5 +
          range2Targets * 6.0 +
          2;
        break;
      }
      case 'melanin_wall':
        rawValue =
          (ctx.useDefence ? threatenedImportantCount * 15 : 0) +
          (ctx.isTouchingPlayer ? 13 : ctx.isNearPlayer ? 7 : 2);
        break;
      case 'mycotoxin':
        rawValue =
          (ctx.isTouchingPlayer ? 15 : ctx.isNearPlayer ? 8 : 2) +
          playerPressureOnRivalBorder * 6 +
          threatenedImportantCount * 5 +
          Math.min(8, ctx.nearbyBacteriaCount * 2.5);
        break;
      case 'antibiotic_surge':
        rawValue =
          ctx.existingRivalBrushes.length > 0
            ? ctx.nearbyBacteriaCount * 5.5 + 4
            : 0;
        break;
      case 'dimorphic_switch':
        rawValue =
          (ctx.isTouchingPlayer && ctx.income.sugar >= 14 ? 17 : ctx.isNearPlayer ? 9 : 3) +
          rivalYeastAlive * 3;
        break;
      case 'osmotic_yeast':
        rawValue = ctx.isTouchingPlayer
          ? 14 +
            (ctx.income.sugar >= 14 ? 4 : 0) +
            rivalYeastAlive * 3
          : ctx.isNearPlayer
            ? 7
            : 2;
        break;
      case 'killer_yeast':
        rawValue =
          (ctx.isTouchingPlayer ? 16 : 5) +
          rivalYeastAlive * 4 +
          playerYeastAlive * 5;
        break;
      case 'ferment':
        rawValue =
          ctx.income.sugar >= 25
            ? 24 + Math.min(12, ctx.turnsLeft * 0.5)
            : ctx.income.sugar >= 18 && ctx.sugar >= 20
              ? 14
              : 4;
        break;
      case 'amylase_burst':
        rawValue =
          (ownedCrumb * 1.15 * Math.min(12, ctx.turnsLeft)) / 6 +
          2 +
          (!rivalCoreUnlocked ? 8 : 0);
        break;
      case 'osmotolerance':
        if (touchingJam === 0 && touchingSalt === 0) continue;
        rawValue = touchingJam * 5.2 + touchingSalt * 4.8 + 5;
        break;
      case 'airborne_conidia':
        rawValue =
          state.mapType !== 'bread_slice'
            ? 15
            : claimableCount <= 3
              ? 14
              : ctx.isNearPlayer
                ? 9
                : 6;
        break;
      case 'citric_etch':
        if (touchingCrust === 0) continue;
        rawValue = touchingCrust * 2.8 + (claimableCount <= 3 ? 10 : 3);
        break;
      case 'rhizomorph_cords':
        rawValue =
          ownedResourceDistricts * 4.4 + (ctx.turnsLeft >= 15 ? 5 : 0);
        break;
    }

    // Default mold path lean bonus (still allows situational tier-1 picks from any path)
    if (def.path === preferredPath) {
      rawValue += def.tier === 2 ? 6 : 4;
    }

    // Small stepping-stone bonus when buying the 2nd tier-1 trait unlocks that path's tier-2
    if (
      def.path !== 'digestion' &&
      def.tier === 1 &&
      status.tier1OwnedCount === CONFIG.tier2UnlockPerPath - 1
    ) {
      rawValue += def.path === preferredPath ? 4 : 2;
    }

    // Penalize spending Spores based on price (stricter later in match)
    const sporeCostFactor = ctx.turnsLeft <= 15 ? 0.95 : 0.55;
    const score = rawValue - price * sporeCostFactor;

    // Avoid blowing almost all Spores on a mediocre trait
    if (score <= 1.5) continue;
    if (price > ctx.spores * 0.75 && score < 7) continue;

    candidates.push({
      kind: 'buy_trait',
      score,
      sugarCost: 0,
      tieKey: `trait:${trait}`,
      isUrgentDefence:
        (trait === 'melanin_wall' || trait === 'mycotoxin') &&
        ctx.useDefence &&
        threatenedImportantCount > 0,
      apply: (s) => buyTraitForColony(s, 'rival', trait),
    });
  }
}

/**
 * Estimates how many rival hexes a swarm can eat over the next 2 turns if not killed,
 * and whether it is currently touching the rival's Capital, Starter, or a district.
 */
function estimateSwarmThreatToRival(
  state: GameState,
  swarm: BacteriaSwarm,
  passiveDmg: number
): { eatableIn2Turns: number; touchesImportant: boolean } {
  let touchesImportant = false;
  let firstEat: HexTile | null = null;
  let bestCapDist = Infinity;

  for (const dir of HEX_DIRECTIONS) {
    const nb = state.hexes.get(hexKey(swarm.q + dir.q, swarm.r + dir.r));
    if (!nb || nb.owner !== 'rival') continue;
    if (nb.isCapital || nb.district !== null) {
      touchesImportant = true;
    }
    const capDist = hexDistance(nb, state.rival.capitalCoord);
    if (
      capDist < bestCapDist ||
      (capDist === bestCapDist &&
        firstEat !== null &&
        (nb.q < firstEat.q || (nb.q === firstEat.q && nb.r < firstEat.r)))
    ) {
      bestCapDist = capDist;
      firstEat = nb;
    }
  }

  if (passiveDmg >= swarm.hp) {
    return { eatableIn2Turns: 0, touchesImportant };
  }

  if (!firstEat) {
    return { eatableIn2Turns: 0, touchesImportant };
  }

  let eatableIn2Turns = 1;
  const hasMycotoxin = hasColonyTrait(state, 'rival', 'mycotoxin');
  const hpAfterTurn1 =
    swarm.hp - passiveDmg - (hasMycotoxin ? CONFIG.mycotoxinSwarmDamage : 0);

  if (hpAfterTurn1 > 0) {
    // Check if from the first eaten hex it can eat a second rival hex on the next turn
    for (const dir of HEX_DIRECTIONS) {
      const nb2 = state.hexes.get(
        hexKey(firstEat.q + dir.q, firstEat.r + dir.r)
      );
      if (!nb2 || nb2.owner !== 'rival' || nb2.key === firstEat.key) continue;
      eatableIn2Turns = 2;
      break;
    }
  }

  return { eatableIn2Turns, touchesImportant };
}

function generateAttackCandidates(
  state: GameState,
  ctx: BoardContext,
  attacksUsed: number,
  maxAttacks: number,
  candidates: CandidateAction[]
): void {
  const attackCost = ctx.rivalBacteriaAttackCost;
  if (attacksUsed >= maxAttacks || ctx.sugar < attackCost) return;

  const CLAIM_VALUE_SAVED = 28;

  const evalTarget = (
    entity: BacteriaSwarm | BacteriaNest,
    isSwarm: boolean
  ) => {
    if (!canAttackHexForColony(state, 'rival', entity.key)) return;

    const passiveHits = countColonyAntibioticSourcesInRange(
      state.hexes,
      'rival',
      state.rival.traits,
      entity
    );
    const passiveDmg = passiveHits * ctx.rivalBrushDamage;
    const effectiveHpAfterPassive = entity.hp - passiveDmg;
    const willDiePassively = effectiveHpAfterPassive <= 0;
    const killsWithAttackAndPassive =
      !willDiePassively && effectiveHpAfterPassive <= CONFIG.attackDamage;

    let value = 0;
    let isUrgentDefence = false;
    let isUrgentSwarmDefence = false;

    if (isSwarm) {
      const swarm = entity as BacteriaSwarm;
      if (willDiePassively) {
        // Rival Brush/Capital will kill it for free BEFORE swarms eat this turn
        return;
      }

      const { eatableIn2Turns, touchesImportant } = estimateSwarmThreatToRival(
        state,
        swarm,
        passiveDmg
      );
      // Score by what killing this swarm saves: (hexes eaten in next 2 turns) * ~28, x2 if touching Capital/district/Starter
      value = Math.max(1, eatableIn2Turns) * CLAIM_VALUE_SAVED;
      if (touchesImportant) {
        value *= 2;
      }
      // Focus-fire bonus: finish off 1-HP swarms immediately before poking multi-HP nests
      if (killsWithAttackAndPassive) {
        value += eatableIn2Turns >= 1 ? 38 : 20;
      } else if (effectiveHpAfterPassive <= CONFIG.attackDamage * 2) {
        value += 14;
      }
      if (ctx.recentBacteriaEatenLast3Turns >= 1 && eatableIn2Turns >= 1) {
        value += 10;
      }
      isUrgentDefence = true;
      // Swarm touching rival land that will eat a hex next turn -> mandatory urgent defence on every difficulty
      isUrgentSwarmDefence = eatableIn2Turns >= 1;
    } else {
      // Nest: keeps spawning swarms, so scores higher than a healthy swarm when within 3 hexes of rival land
      const nest = entity as BacteriaNest;
      if (willDiePassively) {
        return;
      }
      const within3 = isColonyWithinDistance(state.hexes, nest, 'rival', 3);
      if (within3) {
        value = CLAIM_VALUE_SAVED * 2 + 8; // 64 base > standard 2-hex healthy swarm (56)
        if (nest.awake) value += 6;
        if (nest.spawnTimer <= 1) value += 8;
        if (killsWithAttackAndPassive) {
          value += 24; // Instant +5 Spores & permanently stops spawns
        } else if (nest.hp < nest.maxHp) {
          value += 6;
        }
        isUrgentDefence = true;
      } else {
        value = killsWithAttackAndPassive ? 24 : 12;
      }
    }

    const score = value - attackCost * 0.9;
    if (score <= 0) return;

    candidates.push({
      kind: 'attack',
      score,
      sugarCost: attackCost,
      tieKey: `attack:${isSwarm ? 'swarm' : 'nest'}:${entity.key}`,
      isUrgentDefence,
      isUrgentSwarmDefence,
      apply: (s) => attackBacteriaForColony(s, 'rival', entity.key),
    });
  };

  for (const swarm of state.swarms) {
    evalTarget(swarm, true);
  }
  for (const nest of state.nests) {
    evalTarget(nest, false);
  }
}

/**
 * Plans all discrete actions for the rival's turn using a unified scored-action loop.
 * Returns one GameState snapshot per action so the UI can play them back smoothly
 * or apply them instantaneously.
 */
export function planRivalTurnActions(
  stateAfterRivalStart: GameState,
  onDecision?: RivalDecisionCollector,
  options?: { forbidConquest?: boolean }
): GameState[] {
  const steps: GameState[] = [];
  let current = stateAfterRivalStart;
  let guard = 0;
  let attacksUsed = 0;
  const maxAttacks = getRivalAttacksPerTurn(current);

  // At the start of the rival's turn plan (before other spending), check if an enzyme
  // unlocks or boosts at least 2 unowned food hexes within 2 hexes of rival territory
  // using Spores (keeping its Sugar for expansion).
  if (
    !current.isGameOver &&
    current.rival.resources.spores >= CONFIG.enzymeCost
  ) {
    const rivalHexes: HexTile[] = [];
    for (const h of current.hexes.values()) {
      if (h.owner === 'rival') rivalHexes.push(h);
    }

    const hasOsmotolerance = hasColonyTrait(current, 'rival', 'osmotolerance');
    let bestEnzyme: EnzymeId | null = null;
    let bestCount = 0;
    const enzymeCandidates: RivalCandidateDecisionSummary[] = [];

    for (const enzyme of ENZYME_ORDER) {
      if (!canBuyEnzymeForColony(current, 'rival', enzyme)) continue;
      if (
        hasOsmotolerance &&
        (enzyme === 'pectinase' || enzyme === 'halotolerance')
      ) {
        continue;
      }
      const targetTerrain = CONFIG.enzymes[enzyme].terrain;
      let count = 0;
      for (const h of current.hexes.values()) {
        if (h.owner !== null || h.terrain !== targetTerrain) continue;
        for (const rh of rivalHexes) {
          if (hexDistance(rh, h) <= 2) {
            count++;
            break;
          }
        }
      }
      if (count >= 2) {
        enzymeCandidates.push({
          kind: 'buy_enzyme',
          tieKey: `enzyme:${enzyme}`,
          score: count,
          sugarCost: 0,
        });
        if (count > bestCount) {
          bestCount = count;
          bestEnzyme = enzyme;
        }
      }
    }

    if (bestEnzyme && bestCount >= 2) {
      const afterEnzyme = buyEnzymeForColony(current, 'rival', bestEnzyme);
      if (afterEnzyme !== current) {
        if (onDecision) {
          const tieKey = `enzyme:${bestEnzyme}`;
          onDecision({
            stepIndex: steps.length,
            chosen: {
              kind: 'buy_enzyme',
              tieKey,
              score: bestCount,
              sugarCost: 0,
            },
            considered: enzymeCandidates.map((c) => ({
              ...c,
              ...(c.tieKey === tieKey ? { chosen: true } : {}),
            })),
          });
        }
        current = afterEnzyme;
        steps.push(current);
      }
    }
  }

  // Tier 3 Mutations: once per turn before other Spore spending, buy the cheapest worth-it affordable mutation.
  if (!current.isGameOver) {
    const turnsLeft = Math.max(1, CONFIG.turnLimit - current.turn + 1);
    const touchesPlayer =
      countColonyHexesTouchingEnemy(current.hexes, 'rival') > 0;
    const preferredPath = MOLD_DEFAULT_PATH[current.rival.mold];

    let bestMutation: MutationPath | null = null;
    let bestCost = Infinity;
    let bestMatchesPreferred = false;
    const mutationCandidates: RivalCandidateDecisionSummary[] = [];

    for (const mPath of MUTATION_PATH_ORDER) {
      if (!canBuyMutationForColony(current, 'rival', mPath)) continue;
      const lvl = getMutationLevel(current, 'rival', mPath);
      const cost = getMutationCost(lvl);

      const worthIt =
        mPath === 'spread'
          ? turnsLeft >= 10
          : mPath === 'invade'
            ? touchesPlayer
            : CONFIG.sporulationSpores * turnsLeft > cost;

      if (!worthIt) continue;

      const matchesPreferred =
        mutationPathToTraitPath(mPath) === preferredPath;
      const score = 100 - cost + (matchesPreferred ? 1 : 0);
      mutationCandidates.push({
        kind: 'buy_mutation',
        tieKey: `mutation:${mPath}`,
        score,
        sugarCost: 0,
      });

      if (
        cost < bestCost ||
        (cost === bestCost && matchesPreferred && !bestMatchesPreferred)
      ) {
        bestCost = cost;
        bestMutation = mPath;
        bestMatchesPreferred = matchesPreferred;
      }
    }

    if (bestMutation !== null) {
      const afterMutation = buyMutationForColony(current, 'rival', bestMutation);
      if (afterMutation !== current) {
        if (onDecision) {
          const tieKey = `mutation:${bestMutation}`;
          const chosenSummary = mutationCandidates.find(
            (c) => c.tieKey === tieKey
          ) ?? {
            kind: 'buy_mutation' as const,
            tieKey,
            score: 100 - bestCost,
            sugarCost: 0,
          };
          onDecision({
            stepIndex: steps.length,
            chosen: chosenSummary,
            considered: mutationCandidates.map((c) => ({
              ...c,
              ...(c.tieKey === tieKey ? { chosen: true } : {}),
            })),
          });
        }
        current = afterMutation;
        steps.push(current);
      }
    }
  }

  // Biofilm defense (all difficulties): once per turn, if rival can still place a yeast
  // and has at least 6 Sugar, score own non-Capital hexes the player could conquer this turn
  // and place Biofilm on the best one if its score >= 0.4 (unless rival can win immediately).
  const canWinImmediately =
    !options?.forbidConquest &&
    !current.isGameOver &&
    getConquestBreakdown(current, 'rival', current.playerCapitalKey).canConquerWithSugar;
  if (
    !current.isGameOver &&
    !canWinImmediately &&
    current.rival.yeastSpreadThisTurn < 1 &&
    current.rival.resources.sugar >= 6 &&
    current.yeastCells.filter((c) => c.owner === 'rival').length <
      getMaxYeastAlive(current.rival.traits)
  ) {
    let bestBiofilmKey: string | null = null;
    let bestBiofilmScore = 0;
    const biofilmCandidates: RivalCandidateDecisionSummary[] = [];

    for (const hex of current.hexes.values()) {
      if (hex.owner !== 'rival' || hex.isCapital) continue;
      if (!canSpreadYeastForColony(current, 'rival', hex.key, 'biofilm')) continue;
      const playerBd = getConquestBreakdown(current, 'player', hex.key);
      if (
        !playerBd ||
        playerBd.biofilmProtected ||
        !playerBd.touching ||
        !playerBd.hasEnoughSupport
      ) {
        continue;
      }

      let bScore = 0;
      if (hex.district !== null) bScore += 3;
      const recentFlips = (hex.flipTurns ?? []).filter(
        (t) => t >= current.turn - 6
      ).length;
      bScore += recentFlips * 0.3;
      if (hexDistance(hex, current.rival.capitalCoord) <= 2) {
        bScore += 0.2;
      }

      if (bScore >= 0.4) {
        const roundedScore = Math.round(bScore * 100) / 100;
        biofilmCandidates.push({
          kind: 'raise_yeast',
          tieKey: `spread_yeast:biofilm:${hex.key}`,
          score: roundedScore,
          sugarCost: CONFIG.yeastSpreadCost,
        });
        if (
          bScore > bestBiofilmScore + 1e-6 ||
          (Math.abs(bScore - bestBiofilmScore) <= 1e-6 &&
            (bestBiofilmKey === null || hex.key < bestBiofilmKey))
        ) {
          bestBiofilmScore = bScore;
          bestBiofilmKey = hex.key;
        }
      }
    }

    if (bestBiofilmKey !== null && bestBiofilmScore >= 0.4) {
      const afterBiofilm = spreadYeastForColony(
        current,
        'rival',
        bestBiofilmKey,
        'biofilm'
      );
      if (afterBiofilm !== current) {
        if (onDecision) {
          const tieKey = `spread_yeast:biofilm:${bestBiofilmKey}`;
          const roundedScore = Math.round(bestBiofilmScore * 100) / 100;
          onDecision({
            stepIndex: steps.length,
            chosen: {
              kind: 'raise_yeast',
              tieKey,
              score: roundedScore,
              sugarCost: CONFIG.yeastSpreadCost,
            },
            considered: biofilmCandidates.map((c) => ({
              ...c,
              ...(c.tieKey === tieKey ? { chosen: true } : {}),
            })),
          });
        }
        current = afterBiofilm;
        steps.push(current);
      }
    }
  }

  while (!current.isGameOver && guard < CONFIG.aiMaxActionsPerTurn) {
    const ctx = buildBoardContext(current);
    const candidates: CandidateAction[] = [];
    const unaffordable: UnaffordableOpportunity[] = [];

    if (!options?.forbidConquest) {
      generateConquestCandidates(current, ctx, candidates, unaffordable);
    }
    generateClaimCandidates(current, ctx, candidates);
    generateDistrictCandidates(current, ctx, candidates, unaffordable);
    generateEvolutionCandidates(current, ctx, candidates);
    generateAttackCandidates(current, ctx, attacksUsed, maxAttacks, candidates);
    generateYeastCandidates(current, ctx, attacksUsed, maxAttacks, candidates);

    if (candidates.length === 0) break;

    if (ctx.brushBias !== 0) {
      for (const cand of candidates) {
        if (cand.score > 0 && cand.tieKey.startsWith('build:brush')) {
          cand.score += ctx.brushBias;
        }
      }
    }

    // Sort by base score descending (deterministic tie-break)
    candidates.sort((a, b) => {
      if (Math.abs(b.score - a.score) > 1e-6) return b.score - a.score;
      return a.tieKey < b.tieKey ? -1 : a.tieKey > b.tieKey ? 1 : 0;
    });

    // Hard 1-step lookahead: simulate top candidates and subtract the player's best conquest threat
    if (ctx.useLookahead) {
      const baselineThreat = computeBestPlayerConquestThreat(
        current,
        ctx.turnsLeft,
        ctx.weights
      );
      const evalLimit = Math.min(10, candidates.length);
      for (let i = 0; i < evalLimit; i++) {
        const cand = candidates[i];
        if (cand.isGameWinning) continue;
        const simState = cand.apply(current);
        if (simState === current) {
          cand.score = -999;
          continue;
        }
        const nextThreat = computeBestPlayerConquestThreat(
          simState,
          ctx.turnsLeft,
          ctx.weights
        );
        // Penalize moves that increase player's best conquest value; reward moves that reduce it!
        const threatDelta = nextThreat - baselineThreat;
        cand.score -= threatDelta * 0.75;
      }

      candidates.sort((a, b) => {
        if (Math.abs(b.score - a.score) > 1e-6) return b.score - a.score;
        return a.tieKey < b.tieKey ? -1 : a.tieKey > b.tieKey ? 1 : 0;
      });
    }

    // Hard only: trained rival score multipliers & tactical modifiers
    if (current.difficulty === 'hard') {
      for (const cand of candidates) {
        if (cand.score > 0) {
          switch (cand.kind) {
            case 'conquer':
              cand.score *= 1.07;
              break;
            case 'claim':
              cand.score *= 0.6;
              break;
            case 'build':
              cand.score *= 1.1;
              break;
            case 'buy_trait':
              cand.score *= 1.2;
              break;
            case 'raise_yeast':
              cand.score *= 1.41;
              break;
            case 'attack':
              cand.score *= 1.29;
              break;
            // kill_yeast stays x0.4 from generateYeastCandidates
            default:
              break;
          }
        }

        if (cand.kind === 'conquer' && cand.targetKey) {
          const targetHex = current.hexes.get(cand.targetKey);
          if (targetHex) {
            // Retake brake: conquest of a hex rival lost to player in the last 3 turns gets -3
            const lostTurn =
              targetHex.lostToPlayerTurn ??
              (targetHex.settledBy === 'player'
                ? targetHex.settledTurn
                : undefined);
            if (
              lostTurn != null &&
              current.turn - lostTurn >= 0 &&
              current.turn - lostTurn <= 3
            ) {
              cand.score -= 3;
            }
            // Window trap: conquest of a hex whose player Biofilm died this turn gets -10
            if (
              targetHex.biofilmDiedBy === 'player' &&
              targetHex.biofilmDiedTurn === current.turn
            ) {
              cand.score -= 10;
            }
          }
        }

        // Fortify: claim next to a hex the rival conquered in the last 2 turns gets -1
        if (cand.kind === 'claim' && cand.targetKey) {
          const claimHex = current.hexes.get(cand.targetKey);
          if (claimHex) {
            let nextToRecentRivalConquest = false;
            for (const dir of HEX_DIRECTIONS) {
              const nb = current.hexes.get(
                hexKey(claimHex.q + dir.q, claimHex.r + dir.r)
              );
              if (
                nb &&
                nb.owner === 'rival' &&
                nb.conqueredByRivalTurn != null &&
                current.turn - nb.conqueredByRivalTurn >= 0 &&
                current.turn - nb.conqueredByRivalTurn <= 2
              ) {
                nextToRecentRivalConquest = true;
                break;
              }
            }
            if (nextToRecentRivalConquest) {
              cand.score -= 1;
            }
          }
        }

        // Reserve: any action that would leave the rival with < 5 Sugar gets -0.6
        if (ctx.sugar - cand.sugarCost < 5) {
          cand.score -= 0.6;
        }
      }

      candidates.sort((a, b) => {
        if (Math.abs(b.score - a.score) > 1e-6) return b.score - a.score;
        return a.tieKey < b.tieKey ? -1 : a.tieKey > b.tieKey ? 1 : 0;
      });
    }

    // Filter to strictly positive actions
    const positive = candidates.filter((c) => c.score > 0);
    if (positive.length === 0) break;

    // Hard Saving logic: if the best affordable Sugar-spending move is weak and a much
    // stronger move costs just a little more than current Sugar, save Sugar instead!
    let eligible = positive;
    if (ctx.useSaving && unaffordable.length > 0) {
      const nextTurnBudget = ctx.sugar + Math.max(4, ctx.income.sugar * 1.15);
      let bestSaveTarget: UnaffordableOpportunity | null = null;
      for (const opp of unaffordable) {
        if (opp.sugarCost > ctx.sugar && opp.sugarCost <= nextTurnBudget) {
          if (!bestSaveTarget || opp.score > bestSaveTarget.score) {
            bestSaveTarget = opp;
          }
        }
      }

      if (bestSaveTarget && bestSaveTarget.score >= 12) {
        const saveBar =
          bestSaveTarget.score * 0.72 * (current.difficulty === 'hard' ? 1.4 : 1);
        // Keep free 0-Sugar actions, urgent defence/drought/winning moves, and high-score moves
        eligible = positive.filter(
          (c) =>
            c.sugarCost === 0 ||
            c.isGameWinning ||
            c.isUrgentDefence ||
            c.isUrgentDrought ||
            c.score >= saveBar
        );
        if (eligible.length === 0) break;
      }
    }

    // Urgent defence against a swarm about to eat rival land: always attack first,
    // never random on any difficulty (ignore aiPickTopN).
    const urgentSwarmCandidates = eligible.filter((c) => c.isUrgentSwarmDefence);
    let chosen = eligible[0];
    if (urgentSwarmCandidates.length > 0) {
      chosen = urgentSwarmCandidates[0];
    } else if (ctx.pickTopN > 1 && eligible.length > 1) {
      const poolSize = Math.min(ctx.pickTopN, eligible.length);
      const pickIdx = deterministicHash(current.seed, current.turn, guard) % poolSize;
      chosen = eligible[pickIdx];
    }

    const next = chosen.apply(current);
    if (next === current) {
      // Safeguard against a no-op action stalling the loop
      break;
    }

    if (onDecision) {
      const top5 = eligible.slice(0, 5);
      const considered: RivalCandidateDecisionSummary[] = top5.map((cand) => ({
        kind: cand.kind,
        tieKey: cand.tieKey,
        score: Math.round(cand.score * 100) / 100,
        sugarCost: cand.sugarCost,
        ...(cand === chosen ? { chosen: true } : {}),
      }));
      if (!top5.includes(chosen)) {
        considered.push({
          kind: chosen.kind,
          tieKey: chosen.tieKey,
          score: Math.round(chosen.score * 100) / 100,
          sugarCost: chosen.sugarCost,
          chosen: true,
        });
      }
      onDecision({
        stepIndex: steps.length,
        chosen: {
          kind: chosen.kind,
          tieKey: chosen.tieKey,
          score: Math.round(chosen.score * 100) / 100,
          sugarCost: chosen.sugarCost,
        },
        considered,
      });
    }

    if (chosen.kind === 'attack' || chosen.kind === 'kill_yeast') {
      attacksUsed++;
    }
    current = next;
    steps.push(current);
    guard++;
  }

  // After conquests, claims, and other actions, convert spare Sugar via Ferment if owned
  if (!current.isGameOver && canFermentForColony(current, 'rival')) {
    const afterFerment = fermentForColony(current, 'rival');
    if (afterFerment !== current) {
      if (onDecision) {
        onDecision({
          stepIndex: steps.length,
          chosen: {
            kind: 'ferment',
            tieKey: 'ferment',
            score: 10,
            sugarCost: CONFIG.fermentSugarCost,
          },
          considered: [
            {
              kind: 'ferment',
              tieKey: 'ferment',
              score: 10,
              sugarCost: CONFIG.fermentSugarCost,
              chosen: true,
            },
          ],
        });
      }
      current = afterFerment;
      steps.push(current);
    }
  }

  return steps;
}

/**
 * Executes a full turn synchronously (rival start -> all rival AI actions -> bacteria -> next player turn).
 * Used for instant debug turn skipping ("Next turn x10").
 */
export function runFullTurnInstant(state: GameState): GameState {
  if (state.isGameOver) return state;

  const afterRivalStart = applyRivalStartOfTurn(state);
  const steps = planRivalTurnActions(afterRivalStart);
  const afterRivalActions =
    steps.length > 0 ? steps[steps.length - 1] : afterRivalStart;

  if (afterRivalActions.isGameOver) {
    return afterRivalActions;
  }

  return finishTurnAfterRival(afterRivalActions);
}

export function advanceTurnsInstant(state: GameState, count: number): GameState {
  let current = state;
  for (let i = 0; i < count; i++) {
    if (current.isGameOver) break;
    current = runFullTurnInstant(current);
  }
  return current;
}
