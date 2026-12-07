import {
  BacteriaNest,
  BacteriaSwarm,
  CONFIG,
  ColonyId,
  DistrictType,
  GameState,
  HEX_DIRECTIONS,
  HexTile,
  TRAIT_ORDER,
  TraitId,
  YeastCell,
  YeastMode,
  applyRivalStartOfTurn,
  attackBacteriaForColony,
  buildDistrictForColony,
  buyTraitForColony,
  calculateTurnIncomeForColony,
  canAttackHexForColony,
  canBuildDistrictOnHexForColony,
  canRaiseYeastForColony,
  canSetYeastTargetHex,
  canWakeYeastForColony,
  claimHexForColony,
  conquerHexForColony,
  countColonyAntibioticSourcesInRange,
  countColonyHexes,
  countColonyHexesTouchingTerrain,
  countNeighborOwners,
  findColonyStarterHex,
  finishTurnAfterRival,
  getClaimCostForHex,
  getClaimableHexKeysForColony,
  getConquerableHexKeysForColony,
  getConquestCostForColony,
  getDifficultyDefinition,
  getDistrictCost,
  getDistrictYield,
  getMaxConquestsPerTurn,
  getNextUpkeep,
  getRequiredConquestMarginForHex,
  getRivalAttacksPerTurn,
  getTerrainYieldForColony,
  getTraitCurrentCost,
  getYeastPlannedPath,
  getYeastReachableHexKeys,
  hasColonyStarter,
  hasColonyTrait,
  hasFireWaker,
  hexDistance,
  hexKey,
  isColonyWithinDistance,
  isDigestibleTerrainForYeast,
  isHabitableForColony,
  isHexInColonyAntibioticRange,
  isTier2Unlocked,
  moveYeastCellForColony,
  planDormantYeastRoute,
  raiseYeastForColony,
  setYeastModeForColony,
  setYeastTargetForColony,
  wakeYeastCellForColony,
} from './rules';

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

interface YeastPlan {
  targetKey: string;
  mode: YeastMode;
  score: number;
  dist: number;
  unlocksConquestNow: boolean;
}

type CandidateActionKind =
  | 'conquer'
  | 'claim'
  | 'build'
  | 'buy_trait'
  | 'attack'
  | 'raise_yeast'
  | 'wake_yeast'
  | 'yeast_travel'
  | 'yeast_mode';

interface CandidateAction {
  kind: CandidateActionKind;
  score: number;
  sugarCost: number;
  tieKey: string;
  isUrgentDefence?: boolean;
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
  isNearPlayer: boolean;
  isTouchingPlayer: boolean;
  minDistToPlayerCap: number;
  hasStarterOrYeast: boolean;
  threatenedRivalHexes: Map<string, ThreatenedHexInfo>;
  plannedConquests: PlannedConquestInfo[];
  leechUnlockableKeys: Set<string>;
  plannedConquestTopKeys: Set<string>;
  existingRivalBrushes: HexTile[];
  rivalBrushRange: number;
  rivalBrushDamage: number;
  nearbyBacteriaCount: number;
  nearbyPlayerYeastCount: number;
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
    case 'starter':
      return 14;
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
    state.playerMold
  );
  const playerDistrictYield = hex.district
    ? getDistrictYield(hex.district, hex.terrain, state.playerTraits)
    : { sugar: 0, moisture: 0, spores: 0 };

  const rivalTerrainYield = getTerrainYieldForColony(
    'rival',
    hex.terrain,
    state.rival.traits,
    state.rival.mold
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

  // Base territory swing value (each conquest is a +1/-1 domination swing)
  let value = 5.5 + deniedTerrain * 0.65 + deniedDistrict * 0.7 + gainedTerrain * 0.65;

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
    state.rival.mold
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

  if (hex.isCapital) {
    loss = loss * 3 + 150;
  }

  return loss;
}

/**
 * Finds rival hexes the player could conquer on their next turn (ignoring playerConquestsThisTurn),
 * plus high-value hexes (Capital, Starter, districts) that are 1 neighbor away from being conquerable.
 */
function findThreatenedRivalHexes(
  state: GameState
): Map<string, ThreatenedHexInfo> {
  const threatened = new Map<string, ThreatenedHexInfo>();

  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'rival') continue;
    const counts = countNeighborOwners(state.hexes, hex);
    if (counts.player === 0) continue;

    const reqMargin = getRequiredConquestMarginForHex(
      state,
      'player',
      'rival',
      hex
    );
    const diff = counts.player - counts.rival;

    let importance = 6;
    if (hex.isCapital) importance = 48;
    else if (hex.district === 'starter') importance = 26;
    else if (hex.district !== null) importance = 18;

    if (diff >= reqMargin) {
      threatened.set(hex.key, {
        hex,
        importance,
        directlyConquerable: true,
      });
    } else if (diff === reqMargin - 1 && importance >= 18) {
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
    const counts = countNeighborOwners(state.hexes, hex);
    if (counts.player === 0) continue;

    const reqMargin = getRequiredConquestMarginForHex(
      state,
      'player',
      'rival',
      hex
    );
    if (counts.player - counts.rival < reqMargin) continue;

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
          state.rival.mold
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
    state.yeastCells
  );
  const upkeep = getNextUpkeep(ownedCount);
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
  const hasStarterOrYeast =
    hasColonyStarter(state.hexes, 'rival') ||
    state.yeastCells.some((c) => c.owner === 'rival');

  let nearbyBacteriaCount = 0;
  for (const swarm of state.swarms) {
    if (isColonyWithinDistance(state.hexes, swarm, 'rival', 3)) {
      nearbyBacteriaCount++;
    }
  }
  for (const nest of state.nests) {
    if (isColonyWithinDistance(state.hexes, nest, 'rival', 3)) {
      nearbyBacteriaCount++;
    }
  }

  let nearbyPlayerYeastCount = 0;
  for (const cell of state.yeastCells) {
    if (cell.owner === 'player' && isColonyWithinDistance(state.hexes, cell, 'rival', 2)) {
      nearbyPlayerYeastCount++;
    }
  }

  const threatenedRivalHexes = diffDef.aiUseDefence
    ? findThreatenedRivalHexes(state)
    : new Map<string, ThreatenedHexInfo>();

  // Identify rival's best planned conquest targets (adjacent to rival territory)
  const plannedConquests: PlannedConquestInfo[] = [];
  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'player') continue;
    const counts = countNeighborOwners(state.hexes, hex);
    if (counts.rival === 0) continue;

    const reqMargin = getRequiredConquestMarginForHex(
      state,
      'rival',
      'player',
      hex
    );
    const diff = counts.rival - counts.player;
    const value = evaluatePlayerHexValueForRival(state, hex, turnsLeft, weights);
    const cost = getConquestCostForColony(
      'rival',
      hex.terrain,
      ownedCount,
      state.rival.isDrought,
      state.rival.traits,
      state.playerTraits,
      state.rival.mold
    );

    // Check if an awake rival leech yeast isn't already covering this hex
    const alreadyLeeched = state.yeastCells.some(
      (c) =>
        c.owner === 'rival' &&
        !c.dormant &&
        c.mode === 'leech' &&
        hexDistance(c, hex) <= 1
    );
    const unlockableByLeech =
      !alreadyLeeched &&
      diff < reqMargin &&
      diff >= reqMargin - CONFIG.yeastLeechDiscount;

    plannedConquests.push({
      hex,
      value,
      cost,
      diff,
      requiredMargin: reqMargin,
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
    isNearPlayer,
    isTouchingPlayer,
    minDistToPlayerCap,
    hasStarterOrYeast,
    threatenedRivalHexes,
    plannedConquests,
    leechUnlockableKeys,
    plannedConquestTopKeys,
    existingRivalBrushes,
    rivalBrushRange,
    rivalBrushDamage,
    nearbyBacteriaCount,
    nearbyPlayerYeastCount,
  };
}

/**
 * Evaluates all legal yeast destinations for a specific rival yeast cell,
 * returning its highest-value plan (`targetKey` + `mode`).
 */
function planBestYeastDestination(
  state: GameState,
  ctx: BoardContext,
  cell: YeastCell,
  reservedTargets: Set<string>
): YeastPlan | null {
  const startHex = state.hexes.get(cell.key);
  if (!startHex) return null;

  // BFS up to 12 steps across non-Crust hexes to compute shortest travel distances
  const maxSearch = 12;
  const distMap = new Map<string, number>([[cell.key, 0]]);
  const queue: HexTile[] = [startHex];
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    const d = distMap.get(cur.key) ?? 0;
    if (d >= maxSearch) continue;
    for (const dir of HEX_DIRECTIONS) {
      const nKey = hexKey(cur.q + dir.q, cur.r + dir.r);
      if (distMap.has(nKey)) continue;
      const nb = state.hexes.get(nKey);
      if (!nb || nb.terrain === 'crust') continue;
      distMap.set(nKey, d + 1);
      queue.push(nb);
    }
  }

  const ignoreBurnt = hasFireWaker(state.rival.mold);
  const canConquerThisTurn =
    state.rival.conquestsThisTurn < getMaxConquestsPerTurn(state, 'rival');

  let best: YeastPlan | null = null;

  for (const [candKey, dist] of distMap.entries()) {
    if (reservedTargets.has(candKey)) continue;
    const candHex = state.hexes.get(candKey);
    if (!candHex || candHex.terrain === 'crust') continue;
    if (!isColonyWithinDistance(state.hexes, candHex, 'rival', CONFIG.yeastOutRange)) {
      continue;
    }
    const inEnemyAntibiotic = isHexInColonyAntibioticRange(state, 'player', candHex);
    // Don't pick a hex occupied by another yeast cell
    if (state.yeastCells.some((other) => other.id !== cell.id && other.key === candKey)) {
      continue;
    }

    const turnsToReach = Math.ceil(dist / CONFIG.yeastMove);
    const outsidePenalty = candHex.owner !== 'rival' ? 0.9 : 0;
    const hysteresis = cell.targetKey === candKey ? 2.2 : 0;

    // --- 1. LEECH score ---
    let leechScore = -Infinity;
    let unlocksConquestNow = false;
    const touchedPlayerHexes: HexTile[] = [];
    if (candHex.owner === 'player') {
      touchedPlayerHexes.push(candHex);
    }
    for (const dir of HEX_DIRECTIONS) {
      const nb = state.hexes.get(hexKey(candHex.q + dir.q, candHex.r + dir.r));
      if (nb && nb.owner === 'player') {
        touchedPlayerHexes.push(nb);
      }
    }

    if (touchedPlayerHexes.length > 0) {
      let rawLeech = 4.0;

      for (const pHex of touchedPlayerHexes) {
        rawLeech += 1.8;

        // Check if this hex is one of our planned conquests (or Leech-unlockable!)
        const pc = ctx.plannedConquests.find((p) => p.hex.key === pHex.key);
        if (pc) {
          if (pc.unlockableByLeech) {
            // Huge priority: Leech unlocks a conquest!
            const conquestNet = Math.max(6, pc.value - pc.cost * 0.5);
            rawLeech += 20 + Math.min(24, conquestNet * 0.5);
            if (
              canConquerThisTurn &&
              dist <= CONFIG.yeastMove &&
              ctx.sugar >= pc.cost
            ) {
              unlocksConquestNow = true;
              rawLeech += 18;
            }
          } else if (ctx.plannedConquestTopKeys.has(pHex.key)) {
            rawLeech += 8.5;
          } else {
            rawLeech += 4.0;
          }
        }

        // Leeching Sugar & Spores from rich player hexes
        const pTerrainY = getTerrainYieldForColony(
          'player',
          pHex.terrain,
          state.playerTraits,
          state.playerMold
        );
        const pDistrictY = pHex.district
          ? getDistrictYield(pHex.district, pHex.terrain, state.playerTraits)
          : { sugar: 0, moisture: 0, spores: 0 };
        const ss =
          pTerrainY.sugar + pDistrictY.sugar + pTerrainY.spores + pDistrictY.spores;
        rawLeech += ss * 1.4;
      }

      // Only step into enemy antibiotic range when Leech actually unlocks an affordable conquest RIGHT NOW!
      const leechAntibioticPenalty = inEnemyAntibiotic
        ? unlocksConquestNow
          ? 1.0
          : 30.0
        : 0;

      leechScore =
        rawLeech -
        dist * 1.0 -
        turnsToReach * 0.7 -
        outsidePenalty -
        leechAntibioticPenalty +
        hysteresis;
    } else if (!inEnemyAntibiotic && ctx.plannedConquests.length > 0) {
      // Safe staging hex just behind the frontline (within 2 steps of a Leech-unlockable or top planned conquest)
      // Lets the yeast wait outside enemy antibiotic range and dash in on the exact turn conquest is ready!
      let bestStage = 0;
      for (const pc of ctx.plannedConquests.slice(0, 4)) {
        const dToPc = hexDistance(candHex, pc.hex);
        if (dToPc === 2) {
          const val = pc.unlockableByLeech ? 15.5 : 9.5;
          if (val > bestStage) bestStage = val;
        }
      }
      if (bestStage > 0) {
        leechScore =
          bestStage - dist * 0.9 - turnsToReach * 0.6 - outsidePenalty + hysteresis;
      }
    }

    // --- 2. DIGEST score ---
    let digestScore = -Infinity;
    let rawDigest = -Infinity;

    if (!inEnemyAntibiotic) {
      if (candHex.terrain === 'flour_dunes') {
        // +2 Sugar/turn while standing on Flour
        rawDigest = Math.max(rawDigest, 11.5);
      }

      let bestObstacleBonus = 0;
      for (const dir of HEX_DIRECTIONS) {
        const nb = state.hexes.get(hexKey(candHex.q + dir.q, candHex.r + dir.r));
        if (!nb || !isDigestibleTerrainForYeast(nb, ignoreBurnt)) continue;

        // Check if digesting this Crust / Burnt opens expansion toward food or player
        let opensPath = false;
        for (const dir2 of HEX_DIRECTIONS) {
          const beyond = state.hexes.get(hexKey(nb.q + dir2.q, nb.r + dir2.r));
          if (!beyond) continue;
          if (
            beyond.owner === 'player' ||
            (beyond.owner === null &&
              beyond.terrain !== 'crust' &&
              beyond.terrain !== 'counter')
          ) {
            opensPath = true;
            break;
          }
        }
        bestObstacleBonus = Math.max(bestObstacleBonus, opensPath ? 10.0 : 6.0);
      }

      if (bestObstacleBonus > 0) {
        rawDigest = Math.max(rawDigest, bestObstacleBonus);
      }
    }

    if (rawDigest > -Infinity) {
      digestScore =
        rawDigest - dist * 1.05 - turnsToReach * 0.8 - outsidePenalty + hysteresis;
    }

    let chosenMode: YeastMode = 'digest';
    let chosenScore = -Infinity;
    let chosenUnlocks = false;

    if (leechScore >= digestScore && leechScore > 0) {
      chosenMode = 'leech';
      chosenScore = leechScore;
      chosenUnlocks = unlocksConquestNow;
    } else if (digestScore > 0) {
      chosenMode = 'digest';
      chosenScore = digestScore;
      chosenUnlocks = false;
    }

    if (chosenScore <= 0) continue;

    if (
      !best ||
      chosenScore > best.score + 1e-6 ||
      (Math.abs(chosenScore - best.score) <= 1e-6 &&
        (dist < best.dist || (dist === best.dist && candKey < best.targetKey)))
    ) {
      best = {
        targetKey: candKey,
        mode: chosenMode,
        score: chosenScore,
        dist,
        unlocksConquestNow: chosenUnlocks,
      };
    }
  }

  return best;
}

/**
 * Checks if any rival yeast cell can immediately enable a better conquest this turn
 * by moving onto/adjacent to a Leech-unlockable player hex.
 */
function generateYeastCandidates(
  state: GameState,
  ctx: BoardContext,
  candidates: CandidateAction[],
  unaffordable: UnaffordableOpportunity[]
): void {
  const rivalYeast = state.yeastCells.filter((c) => c.owner === 'rival');

  // 1. Raising a new Yeast cell at Starter
  const starter = findColonyStarterHex(state.hexes, 'rival');
  if (starter && rivalYeast.length < CONFIG.yeastMaxAlive && ctx.turnsLeft >= 6) {
    const canAfford = canRaiseYeastForColony(state, 'rival', starter.key);
    // Value is highest when near player (for Leech) or Flour/blocking Crust
    let hasGoodRole = ctx.isNearPlayer || ctx.plannedConquests.length > 0;
    if (!hasGoodRole) {
      for (const h of state.hexes.values()) {
        if (
          h.terrain === 'flour_dunes' &&
          isColonyWithinDistance(state.hexes, h, 'rival', CONFIG.yeastOutRange + 2)
        ) {
          hasGoodRole = true;
          break;
        }
      }
    }

    const baseRaiseValue =
      (rivalYeast.length === 0 ? 18 : 12.5) +
      (ctx.leechUnlockableKeys.size > 0 ? 7 : 0) +
      (ctx.isTouchingPlayer ? 4 : 0) -
      (hasGoodRole ? 0 : 8) -
      CONFIG.yeastCellCost * 0.85;

    if (baseRaiseValue > 0) {
      if (canAfford) {
        candidates.push({
          kind: 'raise_yeast',
          score: baseRaiseValue,
          sugarCost: CONFIG.yeastCellCost,
          tieKey: `raise_yeast:${starter.key}`,
          apply: (s) => raiseYeastForColony(s, 'rival', starter.key),
        });
      } else if (
        state.rival.resources.sugar < CONFIG.yeastCellCost &&
        !state.yeastCells.some((c) => c.key === starter.key)
      ) {
        unaffordable.push({
          score: baseRaiseValue,
          sugarCost: CONFIG.yeastCellCost,
        });
      }
    }
  }

  // 2. Plan & score actions for each existing rival yeast cell
  const reservedTargets = new Set<string>();
  for (const cell of rivalYeast) {
    const plan = planBestYeastDestination(state, ctx, cell, reservedTargets);
    if (!plan) continue;
    reservedTargets.add(plan.targetKey);

    // Case A: Already standing on its target hex
    if (cell.key === plan.targetKey) {
      if (cell.dormant) {
        if (canWakeYeastForColony(state, 'rival', cell.id)) {
          const moistureGuard =
            ctx.moisture <= CONFIG.yeastWakeMoisture + 1 && ctx.netMoisture <= 0
              ? -8
              : 0;
          const score =
            plan.score + (plan.unlocksConquestNow ? 22 : 5) + moistureGuard;
          if (score > 0) {
            candidates.push({
              kind: 'wake_yeast',
              score,
              sugarCost: 0,
              tieKey: `wake_at:${cell.id}`,
              apply: (s) => wakeYeastCellForColony(s, 'rival', cell.id, plan.mode),
            });
          }
        }
      } else if (cell.mode !== plan.mode) {
        const score = plan.score + (plan.unlocksConquestNow ? 28 : 10);
        candidates.push({
          kind: 'yeast_mode',
          score,
          sugarCost: 0,
          tieKey: `mode:${cell.id}:${plan.mode}`,
          apply: (s) => setYeastModeForColony(s, 'rival', cell.id, plan.mode),
        });
      }
      continue;
    }

    // Case B: Not yet at targetKey and has not moved this turn
    if (cell.movedThisTurn) {
      continue;
    }

    // If dormant, consider waking FIRST when moisture permits and waking lets us head directly toward target
    if (cell.dormant) {
      const targetHex = state.hexes.get(plan.targetKey);
      const canWake = canWakeYeastForColony(state, 'rival', cell.id);
      const dormantRoute = planDormantYeastRoute(
        state.hexes,
        state.yeastCells,
        { ...cell, targetKey: plan.targetKey },
        state.playerTraits,
        true
      );
      const atBorderExit =
        !dormantRoute ||
        dormantRoute.ownPath.length < 2 ||
        (targetHex !== undefined && targetHex.owner !== 'rival' && plan.dist <= CONFIG.yeastMove);

      const safeToSpendMoisture =
        ctx.moisture >= CONFIG.yeastWakeMoisture + 2 ||
        ctx.netMoisture >= 1 ||
        plan.unlocksConquestNow;

      if (canWake && safeToSpendMoisture && (atBorderExit || plan.unlocksConquestNow)) {
        const wakeScore = plan.score + (plan.unlocksConquestNow ? 26 : 8);
        if (wakeScore > 0) {
          candidates.push({
            kind: 'wake_yeast',
            score: wakeScore,
            sugarCost: 0,
            tieKey: `wake_move:${cell.id}`,
            apply: (s) => {
              let next = setYeastTargetForColony(
                s,
                'rival',
                cell.id,
                plan.targetKey,
                plan.mode
              );
              next = wakeYeastCellForColony(next, 'rival', cell.id, plan.mode);
              return next;
            },
          });
        }
      }

      // Dormant movement inside rival land toward nearest border exit (persisting targetKey!)
      if (dormantRoute && dormantRoute.ownPath.length >= 2) {
        const reachableNow = getYeastReachableHexKeys(state, cell.id);
        const maxStepIdx = Math.min(CONFIG.yeastMove, dormantRoute.ownPath.length - 1);
        let chosenStepKey: string | null = null;
        for (let idx = maxStepIdx; idx >= 1; idx--) {
          if (reachableNow.has(dormantRoute.ownPath[idx])) {
            chosenStepKey = dormantRoute.ownPath[idx];
            break;
          }
        }
        if (chosenStepKey) {
          const stepKey = chosenStepKey;
          candidates.push({
            kind: 'yeast_travel',
            score: plan.score + 3,
            sugarCost: 0,
            tieKey: `yeast_dormant:${cell.id}:${stepKey}`,
            apply: (s) => {
              let next = canSetYeastTargetHex(s.hexes, 'rival', plan.targetKey, cell.key)
                ? setYeastTargetForColony(s, 'rival', cell.id, plan.targetKey, plan.mode)
                : s;
              next = moveYeastCellForColony(next, 'rival', cell.id, stepKey, true);
              return next;
            },
          });
        }
      }
      continue;
    }

    // Awake cell: set targetKey + arrivalMode and step along shortest safe planned path
    const plannedPath = getYeastPlannedPath(
      state.hexes,
      state.yeastCells,
      { ...cell, targetKey: plan.targetKey },
      state.playerTraits,
      true,
      false
    );
    if (plannedPath.length < 2) continue;

    const reachableNow = getYeastReachableHexKeys(state, cell.id);
    const maxStepIdx = Math.min(CONFIG.yeastMove, plannedPath.length - 1);
    let chosenStepKey: string | null = null;
    for (let idx = maxStepIdx; idx >= 1; idx--) {
      const candidateStep = plannedPath[idx];
      if (!reachableNow.has(candidateStep)) continue;
      const stepHex = state.hexes.get(candidateStep);
      if (stepHex && isHexInColonyAntibioticRange(state, 'player', stepHex)) {
        continue;
      }
      chosenStepKey = candidateStep;
      break;
    }
    if (!chosenStepKey && plan.unlocksConquestNow) {
      // Only step directly into enemy antibiotic range when unlocking a conquest this exact turn
      for (let idx = maxStepIdx; idx >= 1; idx--) {
        if (reachableNow.has(plannedPath[idx])) {
          chosenStepKey = plannedPath[idx];
          break;
        }
      }
    }

    if (chosenStepKey) {
      const stepKey = chosenStepKey;
      const arrivesNow = stepKey === plan.targetKey;
      const moveScore =
        plan.score + (plan.unlocksConquestNow && arrivesNow ? 28 : 6);
      candidates.push({
        kind: 'yeast_travel',
        score: moveScore,
        sugarCost: 0,
        tieKey: `yeast_move:${cell.id}:${stepKey}`,
        apply: (s) => {
          let next = canSetYeastTargetHex(s.hexes, 'rival', plan.targetKey, cell.key)
            ? setYeastTargetForColony(s, 'rival', cell.id, plan.targetKey, plan.mode)
            : s;
          next = moveYeastCellForColony(next, 'rival', cell.id, stepKey, true);
          return next;
        },
      });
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

  // Also register Leech-unlockable planned conquests as saving targets when a rival yeast is staged within dash range
  if (ctx.useSaving && ctx.leechUnlockableKeys.size > 0) {
    const rivalYeast = state.yeastCells.filter((c) => c.owner === 'rival');
    if (rivalYeast.length > 0) {
      for (const pc of ctx.plannedConquests) {
        if (!pc.unlockableByLeech || ctx.sugar >= pc.cost) continue;
        const hasStagedYeast = rivalYeast.some(
          (c) => hexDistance(c, pc.hex) <= CONFIG.yeastMove + 1
        );
        if (!hasStagedYeast) continue;
        const netScore = pc.value - pc.cost * 0.85 * costFactor;
        if (netScore > 0) {
          unaffordable.push({ score: netScore + 6, sugarCost: pc.cost });
        }
      }
    }
  }

  if (conquerableKeys.size === 0) return;

  for (const key of conquerableKeys) {
    const hex = state.hexes.get(key);
    if (!hex) continue;

    const cost = getConquestCostForColony(
      'rival',
      hex.terrain,
      ctx.ownedCount,
      state.rival.isDrought,
      state.rival.traits,
      state.playerTraits,
      state.rival.mold
    );

    let score = evaluatePlayerHexValueForRival(state, hex, ctx.turnsLeft, ctx.weights);

    // Defence bonus: conquering a player hex adjacent to a threatened rival hex causes a +2 margin swing!
    let isUrgentDefence = false;
    if (ctx.useDefence && ctx.threatenedRivalHexes.size > 0) {
      for (const dir of HEX_DIRECTIONS) {
        const nbKey = hexKey(hex.q + dir.q, hex.r + dir.r);
        const threat = ctx.threatenedRivalHexes.get(nbKey);
        if (threat) {
          score += threat.importance * 1.15;
          if (threat.directlyConquerable && threat.importance >= 18) {
            isUrgentDefence = true;
          }
        }
      }
    }

    // Check drought risk (ignored if winning via Capital)
    if (!hex.isCapital && !isUrgentDefence) {
      const tileYield = getTerrainYieldForColony(
        'rival',
        hex.terrain,
        state.rival.traits,
        state.rival.mold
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
      state.rival.mold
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

    // Bonus for blocking player's growth toward good terrain & setting up conquests
    let blockingAndEncircle = 0;
    let touchesRichUnowned = false;
    for (const dir of HEX_DIRECTIONS) {
      const nb = state.hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (!nb) continue;

      if (nb.owner === 'player') {
        // Claiming next to a player hex increases rival neighbor count on that player hex!
        const pCounts = countNeighborOwners(state.hexes, nb);
        const pReq = getRequiredConquestMarginForHex(state, 'rival', 'player', nb);
        const pDiffAfter = pCounts.rival + 1 - pCounts.player;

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
          blockingAndEncircle += ctx.hasStarterOrYeast ? 11.5 : 5.5;
        }
      } else if (nb.owner === null && nb.terrain !== 'counter' && nb.terrain !== 'crust') {
        const nbY = getTerrainYieldForColony('rival', nb.terrain, state.rival.traits, state.rival.mold);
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

    // Danger penalty: could the player conquer this hex immediately next turn?
    const reqPlayerMargin = getRequiredConquestMarginForHex(
      state,
      'player',
      'rival',
      hex
    );
    const playerMarginAfter = counts.player - counts.rival;
    if (playerMarginAfter >= reqPlayerMargin) {
      if (!isUrgentDefence) {
        value -= 28;
      } else {
        value -= 6;
      }
    } else if (playerMarginAfter === reqPlayerMargin - 1) {
      value -= 2.2;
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

    const score = value - cost * costFactor;
    if (score <= 0) continue;

    candidates.push({
      kind: 'claim',
      score,
      sugarCost: cost,
      tieKey: `claim:${key}`,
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

  // 2. Brush district: scores strongly when bacteria nests or swarms (or player yeast) are near rival land
  {
    const cost = getDistrictCost('brush', state.rival.districtsBuiltCount);
    const range = ctx.rivalBrushRange;
    const dmg = ctx.rivalBrushDamage;

    let bestBrushHex: HexTile | null = null;
    let bestBrushScore = -Infinity;

    for (const hex of freeRivalHexes) {
      let tacticalValue = 0;
      let directTargets = 0;

      // Evaluate swarms in or approaching range
      for (const swarm of state.swarms) {
        const d = hexDistance(hex, swarm);
        if (d <= range) {
          const alreadyCovered = ctx.existingRivalBrushes.some(
            (b) => hexDistance(b, swarm) <= range
          );
          tacticalValue += (alreadyCovered ? 5.5 : 13.5) * dmg;
          directTargets++;
        } else if (d === range + 1) {
          const alreadyCovered = ctx.existingRivalBrushes.some(
            (b) => hexDistance(b, swarm) <= range
          );
          tacticalValue += alreadyCovered ? 2.0 : 6.0;
        }
      }

      // Evaluate bacteria nests in or near range
      for (const nest of state.nests) {
        const d = hexDistance(hex, nest);
        if (d <= range) {
          const alreadyCovered = ctx.existingRivalBrushes.some(
            (b) => hexDistance(b, nest) <= range
          );
          // Awake nests spawn swarms continuously — Brushes are the #1 counter
          const nestVal = nest.awake ? 18 : 13;
          tacticalValue += (alreadyCovered ? nestVal * 0.45 : nestVal) * dmg;
          directTargets++;
        } else if (d === range + 1) {
          const alreadyCovered = ctx.existingRivalBrushes.some(
            (b) => hexDistance(b, nest) <= range
          );
          tacticalValue += alreadyCovered ? 2.0 : nest.awake ? 7.5 : 4.5;
        }
      }

      // Evaluate enemy yeast cells in range
      for (const cell of state.yeastCells) {
        if (cell.owner !== 'player') continue;
        const d = hexDistance(hex, cell);
        if (d <= range) {
          tacticalValue += 9.5 * dmg;
          directTargets++;
        } else if (d === range + 1) {
          tacticalValue += 3.5;
        }
      }

      if (tacticalValue <= 0) continue;

      // Avoid putting a Brush where the player can instantly conquer it
      const threat = ctx.threatenedRivalHexes.get(hex.key);
      if (threat && threat.directlyConquerable) {
        tacticalValue -= 14;
      }

      const brushCostFactor = Math.max(0.25, Math.min(0.85, 10 / Math.max(8, ctx.income.sugar)));
      const brushScore =
        (tacticalValue / Math.max(3, cost)) * 5.2 +
        (directTargets > 0 ? 7.5 : 1.5) -
        cost * 0.45 * brushCostFactor;

      if (
        brushScore > bestBrushScore + 1e-6 ||
        (Math.abs(brushScore - bestBrushScore) <= 1e-6 &&
          bestBrushHex !== null &&
          hex.key < bestBrushHex.key)
      ) {
        bestBrushScore = brushScore;
        bestBrushHex = hex;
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
          apply: (s) => buildDistrictForColony(s, 'rival', chosenKey, 'brush'),
        });
      } else {
        unaffordable.push({ score: bestBrushScore, sugarCost: cost });
      }
    }
  }

  // 3. Starter district (unlocks Yeast cells at >= 15 hexes)
  if (
    !hasColonyStarter(state.hexes, 'rival') &&
    ctx.ownedCount >= CONFIG.yeastUnlockHexes &&
    ctx.turnsLeft >= 8
  ) {
    const cost = getDistrictCost('starter', state.rival.districtsBuiltCount);
    let bestStarterHex: HexTile | null = null;
    let bestStarterScore = -Infinity;

    for (const hex of freeRivalHexes) {
      const threat = ctx.threatenedRivalHexes.get(hex.key);
      if (threat && threat.directlyConquerable) continue;

      const distToPlayerCap = hexDistance(hex, state.playerCapitalCoord);
      const counts = countNeighborOwners(state.hexes, hex);
      // Prefer safe hex close to the frontline (distance 1-2 behind border)
      let placement = Math.max(0, 14 - distToPlayerCap) * 0.45;
      if (counts.player > 0) {
        placement -= 3.5; // slightly safer 1 hex back from enemy border
      } else if (isColonyWithinDistance(state.hexes, hex, 'player', 2)) {
        placement += 2.5;
      }

      const baseStarterVal =
        18.5 +
        (ctx.isNearPlayer ? 4.5 : 0) +
        (ctx.leechUnlockableKeys.size > 0 ? 4.0 : 0) +
        placement -
        cost * 0.65;

      if (
        baseStarterVal > bestStarterScore + 1e-6 ||
        (Math.abs(baseStarterVal - bestStarterScore) <= 1e-6 &&
          bestStarterHex !== null &&
          hex.key < bestStarterHex.key)
      ) {
        bestStarterScore = baseStarterVal;
        bestStarterHex = hex;
      }
    }

    if (bestStarterHex && bestStarterScore > 0) {
      if (ctx.sugar >= cost) {
        const chosenKey = bestStarterHex.key;
        candidates.push({
          kind: 'build',
          score: bestStarterScore,
          sugarCost: cost,
          tieKey: `build:starter:${chosenKey}`,
          apply: (s) => buildDistrictForColony(s, 'rival', chosenKey, 'starter'),
        });
      } else {
        unaffordable.push({ score: bestStarterScore, sugarCost: cost });
      }
    }
  }
}

function generateEvolutionCandidates(
  state: GameState,
  ctx: BoardContext,
  candidates: CandidateAction[]
): void {
  const tier2Unlocked = isTier2Unlocked(state, 'rival');

  // Precompute board stats relevant to situational traits
  let ownedCrumb = 0;
  let ownedResourceDistricts = 0;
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
  }

  const touchingJam = countColonyHexesTouchingTerrain(state.hexes, 'rival', 'jam_sea');
  const touchingSalt = countColonyHexesTouchingTerrain(state.hexes, 'rival', 'salt_field');
  const touchingCrust = countColonyHexesTouchingTerrain(state.hexes, 'rival', 'crust');

  let threatenedImportantCount = 0;
  for (const info of ctx.threatenedRivalHexes.values()) {
    if (info.importance >= 18) threatenedImportantCount++;
  }

  const claimableCount = getClaimableHexKeysForColony(state, 'rival').size;

  for (const trait of TRAIT_ORDER) {
    if (hasColonyTrait(state, 'rival', trait)) continue;
    if (CONFIG.traits[trait].tier === 2 && !tier2Unlocked) continue;

    const price = getTraitCurrentCost(state, 'rival', trait);
    if (ctx.spores < price) continue;

    // Late game: protect Spores score unless the trait gives an immediate combat/defense win
    if (
      state.turn > CONFIG.aiEvolutionMaxTurn &&
      trait !== 'invasive_hyphae' &&
      trait !== 'melanin_wall'
    ) {
      continue;
    }

    let rawValue = 0;
    switch (trait) {
      case 'glycerol_core':
        if (touchingJam === 0) continue;
        rawValue = touchingJam * 5.0 + 4.5;
        break;
      case 'salt_pump':
        if (touchingSalt === 0) continue;
        rawValue = touchingSalt * 4.5 + 3.5;
        break;
      case 'citric_etch':
        if (touchingCrust === 0) continue;
        rawValue = touchingCrust * 2.5 + (claimableCount <= 3 ? 8 : 1.5);
        break;
      case 'amylase_burst':
        rawValue = ownedCrumb * 1.15 * Math.min(12, ctx.turnsLeft) / 6;
        break;
      case 'hyphal_fusion':
        rawValue = ctx.turnsLeft >= 14 ? 14 + Math.min(8, ctx.ownedCount * 0.4) : 4;
        break;
      case 'rhizomorph_cords':
        rawValue = ownedResourceDistricts * 4.2 + (ctx.turnsLeft >= 15 ? 4 : 0);
        break;
      case 'airborne_conidia':
        rawValue =
          state.mapType !== 'bread_slice'
            ? 14
            : claimableCount <= 3
              ? 13
              : ctx.isNearPlayer
                ? 8
                : 5;
        break;
      case 'invasive_hyphae':
        rawValue = ctx.isTouchingPlayer
          ? 24 + Math.min(10, ctx.plannedConquests.length * 2.5)
          : ctx.isNearPlayer
            ? 14
            : 4;
        break;
      case 'mycotoxin':
        rawValue =
          (ctx.isTouchingPlayer ? 13 : ctx.isNearPlayer ? 7 : 2) +
          threatenedImportantCount * 5 +
          Math.min(8, ctx.nearbyBacteriaCount * 2.5);
        break;
      case 'melanin_wall':
        rawValue =
          (ctx.useDefence ? threatenedImportantCount * 15 : 0) +
          (ctx.isTouchingPlayer ? 12 : ctx.isNearPlayer ? 6 : 1);
        break;
      case 'antibiotic_halo':
        rawValue =
          ctx.nearbyBacteriaCount * 4.5 +
          ctx.existingRivalBrushes.length * 4.0 +
          ctx.nearbyPlayerYeastCount * 5.0;
        break;
      case 'antibiotic_surge':
        rawValue =
          ctx.existingRivalBrushes.length > 0
            ? ctx.nearbyBacteriaCount * 5.0 + ctx.nearbyPlayerYeastCount * 5.5
            : 0;
        break;
    }

    // Penalize spending Spores based on price (stricter later in match)
    const sporeCostFactor = ctx.turnsLeft <= 15 ? 1.1 : 0.65;
    const score = rawValue - price * sporeCostFactor;

    // Avoid blowing almost all Spores on a mediocre trait
    if (score <= 1.5) continue;
    if (price > ctx.spores * 0.7 && score < 8) continue;

    candidates.push({
      kind: 'buy_trait',
      score,
      sugarCost: 0,
      tieKey: `trait:${trait}`,
      isUrgentDefence:
        trait === 'melanin_wall' && ctx.useDefence && threatenedImportantCount > 0,
      apply: (s) => buyTraitForColony(s, 'rival', trait),
    });
  }
}

function generateAttackCandidates(
  state: GameState,
  ctx: BoardContext,
  attacksUsed: number,
  maxAttacks: number,
  candidates: CandidateAction[]
): void {
  if (attacksUsed >= maxAttacks || ctx.sugar < CONFIG.attackCost) return;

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
    const killsNow = entity.hp <= CONFIG.attackDamage;
    const willDiePassively = passiveDmg >= entity.hp;

    let value = 0;
    if (isSwarm) {
      if (willDiePassively) {
        // Rival Brush/Capital will kill it for free at end of turn!
        value = 1.5;
      } else {
        value = killsNow ? 12.5 : 8.5;
        // Bonus if swarm touches rival Capital, Starter, or district
        for (const dir of HEX_DIRECTIONS) {
          const nb = state.hexes.get(hexKey(entity.q + dir.q, entity.r + dir.r));
          if (nb && nb.owner === 'rival') {
            if (nb.isCapital) value += 9;
            else if (nb.district !== null) value += 5;
          }
        }
      }
    } else {
      // Nest
      const nest = entity as BacteriaNest;
      if (willDiePassively) {
        value = 1.0;
      } else if (killsNow) {
        value = 15.0; // Instant +5 Spores & removes spawner!
      } else if (nest.awake) {
        // Better to build a Brush next to an awake 5-HP nest than burn 20 Sugar attacking,
        // unless rival already has plenty of Sugar or Brush already hitting it
        value = passiveDmg > 0 ? 5.5 : ctx.sugar >= 10 ? 7.5 : 4.2;
      } else {
        value = 3.0;
      }
    }

    const score = value - CONFIG.attackCost * 0.9;
    if (score <= 0) return;

    candidates.push({
      kind: 'attack',
      score,
      sugarCost: CONFIG.attackCost,
      tieKey: `attack:${isSwarm ? 'swarm' : 'nest'}:${entity.key}`,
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
export function planRivalTurnActions(stateAfterRivalStart: GameState): GameState[] {
  const steps: GameState[] = [];
  let current = stateAfterRivalStart;
  let guard = 0;
  let attacksUsed = 0;
  const maxAttacks = getRivalAttacksPerTurn(current);

  while (!current.isGameOver && guard < CONFIG.aiMaxActionsPerTurn) {
    const ctx = buildBoardContext(current);
    const candidates: CandidateAction[] = [];
    const unaffordable: UnaffordableOpportunity[] = [];

    generateConquestCandidates(current, ctx, candidates, unaffordable);
    generateClaimCandidates(current, ctx, candidates);
    generateDistrictCandidates(current, ctx, candidates, unaffordable);
    generateEvolutionCandidates(current, ctx, candidates);
    generateAttackCandidates(current, ctx, attacksUsed, maxAttacks, candidates);
    generateYeastCandidates(current, ctx, candidates, unaffordable);

    if (candidates.length === 0) break;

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
        const saveBar = bestSaveTarget.score * 0.72;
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

    // Difficulty selection: Easy picks randomly among top 3; Normal & Hard pick #1
    let chosen = eligible[0];
    if (ctx.pickTopN > 1 && eligible.length > 1) {
      const poolSize = Math.min(ctx.pickTopN, eligible.length);
      const pickIdx = deterministicHash(current.seed, current.turn, guard) % poolSize;
      chosen = eligible[pickIdx];
    }

    const next = chosen.apply(current);
    if (next === current) {
      // Safeguard against a no-op action stalling the loop
      break;
    }

    if (chosen.kind === 'attack') {
      attacksUsed++;
    }
    current = next;
    steps.push(current);
    guard++;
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
