import {
  BacteriaNest,
  BacteriaSwarm,
  CONFIG,
  GameState,
  HEX_DIRECTIONS,
  HexTile,
  TRAIT_ORDER,
  TerrainType,
  TraitId,
  YeastCell,
  YeastMode,
  applyRivalStartOfTurn,
  attackBacteriaForColony,
  buildDistrictForColony,
  buyTraitForColony,
  calculateTurnIncomeForColony,
  canRaiseYeastForColony,
  canWakeYeastForColony,
  claimHexForColony,
  conquerHexForColony,
  countColonyHexes,
  countColonyHexesTouchingTerrain,
  countNeighborOwners,
  findColonyStarterHex,
  finishTurnAfterRival,
  getClaimCostForColony,
  getClaimCostForHex,
  getClaimableHexKeysForColony,
  getConquerableHexKeysForColony,
  getConquestCostForColony,
  getDistrictCost,
  getDistrictYield,
  getMaxConquestsPerTurn,
  getNextUpkeep,
  getRequiredConquestMargin,
  getRequiredConquestMarginForHex,
  getRivalAttacksPerTurn,
  getTerrainYieldForColony,
  getTraitCurrentCost,
  getYeastReachableHexKeys,
  hasColonyStarter,
  hasColonyTrait,
  hasFireWaker,
  hexDistance,
  hexKey,
  isAdjacentToColony,
  isColonyWithinDistance,
  isDigestibleTerrainForYeast,
  isHabitableForColony,
  isHexInColonyAntibioticRange,
  isTier2Unlocked,
  moveYeastCellForColony,
  raiseYeastForColony,
  setYeastModeForColony,
  wakeYeastCellForColony,
} from './rules';

function compareHexCoords(
  a: { q: number; r: number },
  b: { q: number; r: number }
): number {
  if (a.q !== b.q) return a.q - b.q;
  return a.r - b.r;
}

function findClosestAdjacentSwarm(state: GameState): BacteriaSwarm | null {
  let best: BacteriaSwarm | null = null;
  let bestDist = Infinity;

  for (const swarm of state.swarms) {
    if (!isAdjacentToColony(state.hexes, swarm, 'rival')) continue;
    const dist = hexDistance(swarm, state.rival.capitalCoord);
    if (
      dist < bestDist ||
      (dist === bestDist && best !== null && compareHexCoords(swarm, best) < 0)
    ) {
      bestDist = dist;
      best = swarm;
    }
  }
  return best;
}

function findAdjacentNest(state: GameState): BacteriaNest | null {
  let best: BacteriaNest | null = null;
  let bestDist = Infinity;

  for (const nest of state.nests) {
    if (!isAdjacentToColony(state.hexes, nest, 'rival')) continue;
    const dist = hexDistance(nest, state.rival.capitalCoord);
    if (
      dist < bestDist ||
      (dist === bestDist && best !== null && compareHexCoords(nest, best) < 0)
    ) {
      bestDist = dist;
      best = nest;
    }
  }
  return best;
}

function pickCheapestEligibleRivalTrait(state: GameState): TraitId | null {
  if (state.turn > CONFIG.aiEvolutionMaxTurn) return null;

  const spores = state.rival.resources.spores;
  let bestTrait: TraitId | null = null;
  let bestCost = Infinity;

  const tier2Unlocked = isTier2Unlocked(state, 'rival');

  for (const trait of TRAIT_ORDER) {
    if (hasColonyTrait(state, 'rival', trait)) continue;
    if (CONFIG.traits[trait].tier === 2 && !tier2Unlocked) continue;

    if (
      trait === 'glycerol_core' &&
      countColonyHexesTouchingTerrain(state.hexes, 'rival', 'jam_sea') === 0
    ) {
      continue;
    }
    if (
      trait === 'salt_pump' &&
      countColonyHexesTouchingTerrain(state.hexes, 'rival', 'salt_field') === 0
    ) {
      continue;
    }
    if (
      trait === 'citric_etch' &&
      countColonyHexesTouchingTerrain(state.hexes, 'rival', 'crust') === 0
    ) {
      continue;
    }

    const price = getTraitCurrentCost(state, 'rival', trait);
    if (price * CONFIG.aiEvolutionMaxSporeDivisor > spores) continue;

    if (price < bestCost) {
      bestCost = price;
      bestTrait = trait;
    }
  }

  return bestTrait;
}

function pickFreeRivalBuildHex(
  state: GameState,
  preferredTerrain: TerrainType
): HexTile | null {
  let bestPreferred: HexTile | null = null;
  let bestPreferredDist = Infinity;
  let bestAny: HexTile | null = null;
  let bestAnyDist = Infinity;

  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'rival' || hex.isCapital || hex.district !== null) {
      continue;
    }
    const dist = hexDistance(hex, state.rival.capitalCoord);

    if (hex.terrain === preferredTerrain) {
      if (
        dist < bestPreferredDist ||
        (dist === bestPreferredDist &&
          bestPreferred !== null &&
          compareHexCoords(hex, bestPreferred) < 0)
      ) {
        bestPreferredDist = dist;
        bestPreferred = hex;
      }
    }

    if (
      dist < bestAnyDist ||
      (dist === bestAnyDist &&
        bestAny !== null &&
        compareHexCoords(hex, bestAny) < 0)
    ) {
      bestAnyDist = dist;
      bestAny = hex;
    }
  }

  return bestPreferred ?? bestAny;
}

function pickBestConquerTarget(state: GameState): HexTile | null {
  if (state.rival.conquestsThisTurn >= getMaxConquestsPerTurn(state, 'rival')) {
    return null;
  }

  const conquerableKeys = getConquerableHexKeysForColony(state, 'rival');
  if (conquerableKeys.size === 0) return null;

  const ownedCount = countColonyHexes(state.hexes, 'rival');
  const sugar = state.rival.resources.sugar;

  let best: HexTile | null = null;
  let bestPlayerCapDist = Infinity;

  for (const key of conquerableKeys) {
    const hex = state.hexes.get(key);
    if (!hex) continue;
    const cost = getConquestCostForColony(
      'rival',
      hex.terrain,
      ownedCount,
      state.rival.isDrought,
      state.rival.traits,
      state.playerTraits,
      state.rival.mold
    );
    if (sugar < cost) continue;

    const dist = hexDistance(hex, state.playerCapitalCoord);
    if (
      dist < bestPlayerCapDist ||
      (dist === bestPlayerCapDist &&
        best !== null &&
        compareHexCoords(hex, best) < 0)
    ) {
      bestPlayerCapDist = dist;
      best = hex;
    }
  }

  return best;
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

function pickBestClaimTarget(state: GameState): HexTile | null {
  const claimableKeys = getClaimableHexKeysForColony(state, 'rival');
  if (claimableKeys.size === 0) return null;

  const ownedCount = countColonyHexes(state.hexes, 'rival');
  const income = calculateTurnIncomeForColony(
    state.hexes,
    'rival',
    state.rival.traits,
    state.rival.mold,
    state.yeastCells
  );
  const sugar = state.rival.resources.sugar;
  const upkeepAfterClaim = getNextUpkeep(ownedCount + 1);

  let best: HexTile | null = null;
  let bestValue = -Infinity;
  let bestPlayerCapDist = Infinity;

  for (const key of claimableKeys) {
    const hex = state.hexes.get(key);
    if (!hex) continue;

    // Never claim a free hex that the player could conquer straight away on the next turn
    const neighborCounts = countNeighborOwners(state.hexes, hex);
    const requiredPlayerConquestMargin = getRequiredConquestMarginForHex(
      state,
      'player',
      'rival',
      hex
    );
    if (
      neighborCounts.player - neighborCounts.rival >=
      requiredPlayerConquestMargin
    ) {
      continue;
    }

    const cost = getClaimCostForHex(state, 'rival', key);
    if (cost === null || sugar < cost) continue;

    const tileYield = getTerrainYieldForColony(
      'rival',
      hex.terrain,
      state.rival.traits,
      state.rival.mold
    );
    const netMoistureAfter =
      income.moisture + tileYield.moisture - upkeepAfterClaim;
    if (netMoistureAfter < CONFIG.aiClaimMinNetMoistureAfter) continue;

    let value: number;
    if (hex.terrain === 'counter') {
      const distToFood = findCounterStepsToUnownedFood(state, hex);
      if (distToFood === null) continue;
      value =
        CONFIG.aiCounterBaseScore - CONFIG.aiCounterStepPenalty * distToFood;
    } else if (hex.terrain === 'crust') {
      value = CONFIG.aiCrustClaimValue;
    } else {
      value =
        tileYield.sugar +
        tileYield.spores +
        CONFIG.aiClaimMoistureWeight * tileYield.moisture;
    }
    const distToPlayerCap = hexDistance(hex, state.playerCapitalCoord);

    if (
      value > bestValue + 1e-9 ||
      (Math.abs(value - bestValue) <= 1e-9 &&
        (distToPlayerCap < bestPlayerCapDist ||
          (distToPlayerCap === bestPlayerCapDist &&
            best !== null &&
            compareHexCoords(hex, best) < 0)))
    ) {
      bestValue = value;
      bestPlayerCapDist = distToPlayerCap;
      best = hex;
    }
  }

  return best;
}

function pickStarterHexClosestToPlayerCapital(state: GameState): HexTile | null {
  let best: HexTile | null = null;
  let bestDist = Infinity;

  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'rival' || hex.isCapital || hex.district !== null) {
      continue;
    }
    const dist = hexDistance(hex, state.playerCapitalCoord);
    if (
      dist < bestDist ||
      (dist === bestDist && best !== null && compareHexCoords(hex, best) < 0)
    ) {
      bestDist = dist;
      best = hex;
    }
  }

  return best;
}

function scoreRivalYeastHex(
  state: GameState,
  cell: YeastCell,
  cellIndex: number,
  cand: HexTile,
  dist: number
): { score: number; mode: YeastMode } | null {
  const distPenalty = dist * CONFIG.aiYeastDistPenalty;
  const basePlayerConquestMargin = getRequiredConquestMargin(state, 'player');

  // Leech score (counts the hex the cell stands on if it belongs to the player, plus every player neighbour)
  let leechScore = -Infinity;
  let touchingPlayer = false;
  let leechRaw = cellIndex === 0 ? CONFIG.aiYeastFirstCellLeechBonus : 0;

  const leechedCandidates: HexTile[] = [];
  if (cand.owner === 'player') {
    leechedCandidates.push(cand);
  }
  for (const dir of HEX_DIRECTIONS) {
    const pHex = state.hexes.get(hexKey(cand.q + dir.q, cand.r + dir.r));
    if (pHex && pHex.owner === 'player') {
      leechedCandidates.push(pHex);
    }
  }

  for (const pHex of leechedCandidates) {
    touchingPlayer = true;
    leechRaw += CONFIG.aiYeastLeechNeighborBonus;

    // Check if this affected player hex becomes conquerable thanks to this Leech
    const alreadyLeechedByOther = state.yeastCells.some(
      (other) =>
        other.id !== cell.id &&
        !other.dormant &&
        other.owner === 'rival' &&
        other.mode === 'leech' &&
        hexDistance(other, pHex) <= 1
    );
    if (!alreadyLeechedByOther) {
      const counts = countNeighborOwners(state.hexes, pHex);
      const diff = counts.rival - counts.player;
      if (
        diff < basePlayerConquestMargin &&
        diff >= basePlayerConquestMargin - CONFIG.yeastLeechDiscount
      ) {
        leechRaw += CONFIG.aiYeastLeechConquerBonus;
      }
    }

    // Sugar + Spores yield of this affected player hex
    const terrainYield = getTerrainYieldForColony(
      'player',
      pHex.terrain,
      state.playerTraits,
      state.playerMold
    );
    const districtYield = pHex.district
      ? getDistrictYield(pHex.district, pHex.terrain, state.playerTraits)
      : { sugar: 0, moisture: 0, spores: 0 };
    const hexYieldSS =
      terrainYield.sugar +
      districtYield.sugar +
      terrainYield.spores +
      districtYield.spores;
    leechRaw += CONFIG.aiYeastLeechYieldWeight * hexYieldSS;
  }

  if (touchingPlayer) {
    leechScore = leechRaw - distPenalty;
  }

  // Digest score: 2 on Flour, 1.5 next to inner Crust or Burnt Lands (Neurospora ignores Burnt)
  const ignoreBurnt = hasFireWaker(state.rival.mold);
  let digestBase = -Infinity;
  if (cand.terrain === 'flour_dunes') {
    digestBase = Math.max(digestBase, CONFIG.aiYeastDigestFlourScore);
  }
  for (const dir of HEX_DIRECTIONS) {
    const nb = state.hexes.get(hexKey(cand.q + dir.q, cand.r + dir.r));
    if (nb && isDigestibleTerrainForYeast(nb, ignoreBurnt)) {
      digestBase = Math.max(digestBase, CONFIG.aiYeastDigestAdjacentScore);
      break;
    }
  }
  const digestScore =
    digestBase > -Infinity ? digestBase - distPenalty : -Infinity;

  if (leechScore === -Infinity && digestScore === -Infinity) {
    return null;
  }
  if (leechScore >= digestScore) {
    return { score: leechScore, mode: 'leech' };
  }
  return { score: digestScore, mode: 'digest' };
}

function runRivalYeastPhase(
  initialState: GameState,
  steps: GameState[],
  guardRef: { count: number }
): GameState {
  let current = initialState;

  // 1. Build Starter when >= 15 hexes and >= 8 Sugar, on free hex closest to player's Capital
  if (
    !current.isGameOver &&
    guardRef.count < CONFIG.aiMaxActionsPerTurn &&
    !hasColonyStarter(current.hexes, 'rival') &&
    countColonyHexes(current.hexes, 'rival') >= CONFIG.yeastUnlockHexes &&
    current.rival.resources.sugar >= CONFIG.aiYeastMinSugar
  ) {
    const starterHex = pickStarterHexClosestToPlayerCapital(current);
    if (starterHex) {
      const next = buildDistrictForColony(
        current,
        'rival',
        starterHex.key,
        'starter'
      );
      if (next !== current) {
        current = next;
        steps.push(current);
        guardRef.count++;
      }
    }
  }

  // 2. Raise a yeast cell whenever allowed and Sugar >= 8
  if (
    !current.isGameOver &&
    guardRef.count < CONFIG.aiMaxActionsPerTurn &&
    current.rival.resources.sugar >= CONFIG.aiYeastMinSugar
  ) {
    const starter = findColonyStarterHex(current.hexes, 'rival');
    if (starter && canRaiseYeastForColony(current, 'rival', starter.key)) {
      const next = raiseYeastForColony(current, 'rival', starter.key);
      if (next !== current) {
        current = next;
        steps.push(current);
        guardRef.count++;
      }
    }
  }

  // 3. Move & configure each rival yeast cell (first cell first)
  const rivalCellIds = current.yeastCells
    .filter((c) => c.owner === 'rival')
    .map((c) => c.id);
  const targetedKeys = new Set<string>();

  for (let cellIdx = 0; cellIdx < rivalCellIds.length; cellIdx++) {
    if (current.isGameOver || guardRef.count >= CONFIG.aiMaxActionsPerTurn) {
      break;
    }
    const cellId = rivalCellIds[cellIdx];
    const cell = current.yeastCells.find((c) => c.id === cellId);
    if (!cell) continue;

    // BFS across any non-Crust hexes up to CONFIG.aiYeastSearchSteps (8) steps
    const distMap = new Map<string, number>([[cell.key, 0]]);
    const parentMap = new Map<string, string | null>([[cell.key, null]]);
    const queue: HexTile[] = [];
    const startHex = current.hexes.get(cell.key);
    if (!startHex) continue;
    queue.push(startHex);

    let head = 0;
    while (head < queue.length) {
      const curHex = queue[head++];
      const curDist = distMap.get(curHex.key) ?? 0;
      if (curDist >= CONFIG.aiYeastSearchSteps) continue;

      for (const dir of HEX_DIRECTIONS) {
        const nKey = hexKey(curHex.q + dir.q, curHex.r + dir.r);
        if (distMap.has(nKey)) continue;
        const nb = current.hexes.get(nKey);
        if (!nb || nb.terrain === 'crust') continue;
        distMap.set(nKey, curDist + 1);
        parentMap.set(nKey, curHex.key);
        queue.push(nb);
      }
    }

    let bestTargetKey: string | null = null;
    let bestMode: YeastMode = 'digest';
    let bestScore = -Infinity;
    let bestDist = Infinity;

    for (const [candKey, dist] of distMap.entries()) {
      if (targetedKeys.has(candKey)) continue;
      const candHex = current.hexes.get(candKey);
      if (!candHex || candHex.terrain === 'crust') continue;
      if (
        !isColonyWithinDistance(
          current.hexes,
          candHex,
          'rival',
          CONFIG.yeastOutRange
        )
      ) {
        continue;
      }
      if (isHexInColonyAntibioticRange(current, 'player', candHex)) {
        continue;
      }

      const evaluated = scoreRivalYeastHex(current, cell, cellIdx, candHex, dist);
      if (!evaluated) continue;

      const bestTargetHex = bestTargetKey
        ? current.hexes.get(bestTargetKey) ?? null
        : null;
      if (
        evaluated.score > bestScore + 1e-9 ||
        (Math.abs(evaluated.score - bestScore) <= 1e-9 &&
          (dist < bestDist ||
            (dist === bestDist &&
              bestTargetHex !== null &&
              compareHexCoords(candHex, bestTargetHex) < 0)))
      ) {
        bestScore = evaluated.score;
        bestMode = evaluated.mode;
        bestTargetKey = candKey;
        bestDist = dist;
      }
    }

    if (!bestTargetKey) continue;
    targetedKeys.add(bestTargetKey);

    let activeCell = cell;
    if (
      activeCell.dormant &&
      guardRef.count < CONFIG.aiMaxActionsPerTurn &&
      canWakeYeastForColony(current, 'rival', activeCell.id)
    ) {
      const woke = wakeYeastCellForColony(
        current,
        'rival',
        activeCell.id,
        bestMode
      );
      if (woke !== current) {
        current = woke;
        steps.push(current);
        guardRef.count++;
        const refreshed = current.yeastCells.find((c) => c.id === activeCell.id);
        if (!refreshed) continue;
        activeCell = refreshed;
      }
    }

    if (bestTargetKey === activeCell.key) {
      if (activeCell.mode !== bestMode) {
        const next = setYeastModeForColony(
          current,
          'rival',
          activeCell.id,
          bestMode
        );
        if (next !== current) {
          current = next;
          steps.push(current);
          guardRef.count++;
        }
      }
      continue;
    }

    // Reconstruct shortest path through rival hexes from cell.key to bestTargetKey
    const path: string[] = [];
    let cursor: string | null = bestTargetKey;
    while (cursor !== null) {
      path.push(cursor);
      cursor = parentMap.get(cursor) ?? null;
    }
    path.reverse();

    const reachableNow = getYeastReachableHexKeys(current, cell.id);
    const maxStepIdx = Math.min(CONFIG.yeastMove, path.length - 1);
    let chosenDestKey: string | null = null;
    for (let stepIdx = maxStepIdx; stepIdx >= 1; stepIdx--) {
      if (reachableNow.has(path[stepIdx])) {
        chosenDestKey = path[stepIdx];
        break;
      }
    }

    if (chosenDestKey) {
      const moved = moveYeastCellForColony(
        current,
        'rival',
        cell.id,
        chosenDestKey
      );
      if (moved !== current) {
        current = moved;
        steps.push(current);
        guardRef.count++;
      }

      // Switch to the matching mode when the cell arrives at its target hex
      if (
        chosenDestKey === bestTargetKey &&
        guardRef.count < CONFIG.aiMaxActionsPerTurn
      ) {
        const updatedCell = current.yeastCells.find((c) => c.id === cell.id);
        if (updatedCell && updatedCell.mode !== bestMode) {
          const switched = setYeastModeForColony(
            current,
            'rival',
            cell.id,
            bestMode
          );
          if (switched !== current) {
            current = switched;
            steps.push(current);
            guardRef.count++;
          }
        }
      }
    }
  }

  return current;
}

/**
 * Plans all discrete actions for Neurospora's turn, returning one GameState snapshot per action
 * so the UI can play them back sequentially (~150 ms each) or apply them instantaneously.
 *
 * Decision order:
 * a. While a swarm touches its territory and Sugar >= 4: attack swarm closest to its Capital.
 * b. While a nest touches its territory and Sugar >= 10: attack it.
 * b2. Up to turn 30: while an eligible unowned trait costs <= half its Spores, buy the cheapest one.
 * c. Repeat until nothing more can be done:
 *    1. If Moisture < 8 or (Moisture income - upkeep < 1) and can pay: build Dew Tap (prefer Marsh).
 *    2. If not conquered this turn, can conquer a player hex and can pay: conquer closest to player Capital.
 *    3. Compare claim cost, Pin Forest price, Spore Head price:
 *       - Pin Forest if price <= claimCost and price <= sporeHeadPrice + 2 (prefer Seed Hills).
 *       - Otherwise Spore Head if price <= claimCost (prefer Butter Plains).
 *       - Otherwise claim best value free neighbour (Sugar + Spores + 0.7 * Moisture; ties closer to player Capital)
 *         if Moisture income - upkeep would still be >= 0 after the claim.
 *    4. If none is possible, stop.
 */
export function planRivalTurnActions(stateAfterRivalStart: GameState): GameState[] {
  const steps: GameState[] = [];
  let current = stateAfterRivalStart;
  let guard = 0;
  let attacksUsed = 0;
  const maxAttacks = getRivalAttacksPerTurn(current);

  // Step (a): Attack touching swarms while Sugar >= 4 (up to difficulty's rivalAttacksPerTurn)
  while (
    !current.isGameOver &&
    guard < CONFIG.aiMaxActionsPerTurn &&
    attacksUsed < maxAttacks &&
    current.rival.resources.sugar >= CONFIG.aiAttackSwarmMinSugar
  ) {
    const swarm = findClosestAdjacentSwarm(current);
    if (!swarm) break;
    const next = attackBacteriaForColony(current, 'rival', swarm.key);
    if (next === current) break;
    current = next;
    steps.push(current);
    attacksUsed++;
    guard++;
  }

  // Step (b): Attack touching nests while Sugar >= 10 (up to difficulty's rivalAttacksPerTurn)
  while (
    !current.isGameOver &&
    guard < CONFIG.aiMaxActionsPerTurn &&
    attacksUsed < maxAttacks &&
    current.rival.resources.sugar >= CONFIG.aiAttackNestMinSugar
  ) {
    const nest = findAdjacentNest(current);
    if (!nest) break;
    const next = attackBacteriaForColony(current, 'rival', nest.key);
    if (next === current) break;
    current = next;
    steps.push(current);
    attacksUsed++;
    guard++;
  }

  // Evolution step (right after attacking bacteria, up to turn 40)
  while (
    !current.isGameOver &&
    guard < CONFIG.aiMaxActionsPerTurn &&
    current.turn <= CONFIG.aiEvolutionMaxTurn
  ) {
    const trait = pickCheapestEligibleRivalTrait(current);
    if (!trait) break;
    const next = buyTraitForColony(current, 'rival', trait);
    if (next === current) break;
    current = next;
    steps.push(current);
    guard++;
  }

  // Yeast phase (after evolution and before claiming)
  const guardRef = { count: guard };
  current = runRivalYeastPhase(current, steps, guardRef);
  guard = guardRef.count;

  // Step (c): Economic growth, conquest & expansion loop
  while (!current.isGameOver && guard < CONFIG.aiMaxActionsPerTurn) {
    const ownedCount = countColonyHexes(current.hexes, 'rival');
    const income = calculateTurnIncomeForColony(
      current.hexes,
      'rival',
      current.rival.traits,
      current.rival.mold,
      current.yeastCells
    );
    const upkeep = getNextUpkeep(ownedCount);
    const netMoisture = income.moisture - upkeep;
    const sugar = current.rival.resources.sugar;

    // (c.1) Low moisture or low net moisture -> Dew Tap (prefer Marsh)
    if (
      current.rival.resources.moisture < CONFIG.aiDewTapLowMoisture ||
      netMoisture < CONFIG.aiDewTapMinNetMoisture
    ) {
      const dewTapCost = getDistrictCost(
        'dew_tap',
        current.rival.districtsBuiltCount
      );
      if (sugar >= dewTapCost) {
        const buildHex = pickFreeRivalBuildHex(current, 'marsh');
        if (buildHex) {
          const next = buildDistrictForColony(
            current,
            'rival',
            buildHex.key,
            'dew_tap'
          );
          if (next !== current) {
            current = next;
            steps.push(current);
            guard++;
            continue;
          }
        }
      }
    }

    // (c.2) Conquest (once per turn, closest to player Capital)
    const conquerTarget = pickBestConquerTarget(current);
    if (conquerTarget) {
      const next = conquerHexForColony(current, 'rival', conquerTarget.key);
      if (next !== current) {
        current = next;
        steps.push(current);
        guard++;
        continue;
      }
    }

    // (c.3) Compare claim cost, Pin Forest price, Spore Head price
    const claimCost = getClaimCostForColony(
      'rival',
      'crumb',
      ownedCount,
      current.rival.isDrought,
      false,
      current.rival.traits,
      current.rival.mold
    );
    const pinForestPrice = getDistrictCost(
      'pin_forest',
      current.rival.districtsBuiltCount
    );
    const sporeHeadPrice = getDistrictCost(
      'spore_head',
      current.rival.districtsBuiltCount
    );

    const pinHex = pickFreeRivalBuildHex(current, 'seed_hills');
    const sporeHex = pickFreeRivalBuildHex(current, 'butter_plains');

    let acted = false;

    if (
      pinHex !== null &&
      pinForestPrice <= claimCost &&
      pinForestPrice <= sporeHeadPrice + CONFIG.aiPinForestVsSporeHeadMargin
    ) {
      if (sugar >= pinForestPrice) {
        const next = buildDistrictForColony(
          current,
          'rival',
          pinHex.key,
          'pin_forest'
        );
        if (next !== current) {
          current = next;
          steps.push(current);
          acted = true;
        }
      }
    } else if (sporeHex !== null && sporeHeadPrice <= claimCost) {
      if (sugar >= sporeHeadPrice) {
        const next = buildDistrictForColony(
          current,
          'rival',
          sporeHex.key,
          'spore_head'
        );
        if (next !== current) {
          current = next;
          steps.push(current);
          acted = true;
        }
      }
    }

    if (!acted) {
      const claimTarget = pickBestClaimTarget(current);
      if (claimTarget) {
        const next = claimHexForColony(current, 'rival', claimTarget.key);
        if (next !== current) {
          current = next;
          steps.push(current);
          acted = true;
        }
      }
    }

    // (c.4) If none of these is possible, stop.
    if (!acted) break;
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
