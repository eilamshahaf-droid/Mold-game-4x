import {
  AxialCoord,
  BacteriaNest,
  CONFIG,
  ColonyId,
  HEX_DIRECTIONS,
  HexTile,
  MapTypeId,
  ORIGIN_COORD,
  TerrainType,
  hexDistance,
  hexKey,
  isHabitableForColony,
  isHabitableTerrain,
} from './rules';

export type SeededRng = () => number;

export interface GeneratedMap {
  hexes: Map<string, HexTile>;
  nests: BacteriaNest[];
  playerCapitalCoord: AxialCoord;
  rivalCapitalCoord: AxialCoord;
}

/**
 * Deterministic 32-bit PRNG (Mulberry32).
 */
export function createSeededRng(seed: number): SeededRng {
  let a = (Math.floor(seed) >>> 0) || 1;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateRandomSeed(previousSeed?: number): number {
  const span = CONFIG.seedMax - CONFIG.seedMin + 1;
  let candidate = CONFIG.seedMin + Math.floor(Math.random() * span);
  if (previousSeed !== undefined && candidate === previousSeed) {
    candidate = CONFIG.seedMin + ((candidate - CONFIG.seedMin + 1) % span);
  }
  return candidate;
}

function randomInt(rng: SeededRng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pickRandom<T>(rng: SeededRng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function shuffleInPlace<T>(rng: SeededRng, arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function isClearBy(
  coord: AxialCoord,
  playerCapitalCoord: AxialCoord,
  rivalCapitalCoord: AxialCoord,
  clearance: number
): boolean {
  return (
    hexDistance(coord, playerCapitalCoord) >= clearance &&
    hexDistance(coord, rivalCapitalCoord) >= clearance
  );
}

/**
 * Checks if both Capitals are connected through non-Crust hexes.
 */
function areCapitalsConnected(
  hexes: Map<string, HexTile>,
  playerCapitalCoord: AxialCoord,
  rivalCapitalCoord: AxialCoord
): boolean {
  const startKey = hexKey(playerCapitalCoord.q, playerCapitalCoord.r);
  const targetKey = hexKey(rivalCapitalCoord.q, rivalCapitalCoord.r);
  const start = hexes.get(startKey);
  if (!start || start.terrain === 'crust') return false;

  const visited = new Set<string>([startKey]);
  const queue: AxialCoord[] = [playerCapitalCoord];
  let head = 0;

  while (head < queue.length) {
    const curr = queue[head++];
    for (const dir of HEX_DIRECTIONS) {
      const nq = curr.q + dir.q;
      const nr = curr.r + dir.r;
      const nKey = hexKey(nq, nr);
      if (visited.has(nKey)) continue;
      const tile = hexes.get(nKey);
      if (!tile || tile.terrain === 'crust') continue;
      if (nKey === targetKey) return true;
      visited.add(nKey);
      queue.push({ q: nq, r: nr });
    }
  }

  return false;
}

/**
 * Builds one colony's start identically for both player and rival:
 * - Capital hex becomes Crumb.
 * - Any neighbour of the Capital that is Jam Sea, Salt Field or Burnt Lands becomes Crumb.
 * - One non-Crust hex at distance 2 from the Capital, and two of that hex's non-Crust neighbours
 *   that are also at distance >= 2 from that Capital, become Marsh.
 * - The mold owns its Capital and its habitable neighbours.
 */
function buildColonyStart(
  rng: SeededRng,
  hexes: Map<string, HexTile>,
  orderedHexes: readonly HexTile[],
  colony: ColonyId,
  capitalCoord: AxialCoord
): void {
  const capKey = hexKey(capitalCoord.q, capitalCoord.r);
  const capital = hexes.get(capKey);
  if (!capital) return;

  capital.terrain = 'crumb';
  capital.isCapital = true;
  capital.capitalOf = colony;

  // Any neighbour of the Capital that is locked at start (Butter, Jam, Salt, Burnt) becomes Crumb.
  for (const dir of HEX_DIRECTIONS) {
    const neighbor = hexes.get(
      hexKey(capitalCoord.q + dir.q, capitalCoord.r + dir.r)
    );
    if (
      neighbor &&
      (neighbor.terrain === 'butter_plains' ||
        neighbor.terrain === 'jam_sea' ||
        neighbor.terrain === 'salt_field' ||
        neighbor.terrain === 'burnt_lands')
    ) {
      neighbor.terrain = 'crumb';
    }
  }

  // One non-Crust hex at distance 2 from the Capital, and two of its non-Crust neighbours
  // that are also at distance >= 2 from that Capital, become Marsh.
  const getValidMarshNeighbors = (tile: HexTile): HexTile[] => {
    const list: HexTile[] = [];
    for (const dir of HEX_DIRECTIONS) {
      const neighbor = hexes.get(hexKey(tile.q + dir.q, tile.r + dir.r));
      if (
        neighbor &&
        neighbor.terrain !== 'crust' &&
        !neighbor.isCapital &&
        hexDistance(neighbor, capitalCoord) >= CONFIG.startMarshCapitalDist
      ) {
        list.push(neighbor);
      }
    }
    return list;
  };

  const dist2Candidates = orderedHexes.filter(
    (tile) =>
      tile.terrain !== 'crust' &&
      !tile.isCapital &&
      hexDistance(tile, capitalCoord) === CONFIG.startMarshCapitalDist
  );

  const preferredDist2 = dist2Candidates.filter(
    (tile) => getValidMarshNeighbors(tile).length >= CONFIG.startMarshExtraNeighbors
  );
  const marshSeedPool =
    preferredDist2.length > 0 ? preferredDist2 : dist2Candidates;

  if (marshSeedPool.length > 0) {
    const marshSeed = pickRandom(rng, marshSeedPool);
    marshSeed.terrain = 'marsh';

    const neighborPool = getValidMarshNeighbors(marshSeed);
    for (
      let i = 0;
      i < CONFIG.startMarshExtraNeighbors && neighborPool.length > 0;
      i++
    ) {
      const idx = Math.floor(rng() * neighborPool.length);
      const chosen = neighborPool.splice(idx, 1)[0];
      chosen.terrain = 'marsh';
    }
  }

  // Each mold owns its Capital and its habitable neighbours.
  capital.owner = colony;
  capital.owned = colony === 'player';
  for (const dir of HEX_DIRECTIONS) {
    const neighbor = hexes.get(
      hexKey(capitalCoord.q + dir.q, capitalCoord.r + dir.r)
    );
    if (
      neighbor &&
      neighbor.owner === null &&
      isHabitableForColony(colony, neighbor.terrain)
    ) {
      neighbor.owner = colony;
      neighbor.owned = colony === 'player';
    }
  }
}

function placeBacteriaNests(
  rng: SeededRng,
  orderedHexes: readonly HexTile[],
  playerCapitalCoord: AxialCoord,
  rivalCapitalCoord: AxialCoord,
  nestCount: number = CONFIG.nestCount
): BacteriaNest[] {
  const eligible = orderedHexes.filter(
    (tile) =>
      tile.owner === null &&
      isHabitableTerrain(tile.terrain) &&
      hexDistance(tile, playerCapitalCoord) >= CONFIG.nestMinCapitalDist &&
      hexDistance(tile, rivalCapitalCoord) >= CONFIG.nestMinRivalCapitalDist
  );

  let bestCoords: HexTile[] = [];

  for (let attempt = 0; attempt < CONFIG.nestPlacementAttempts; attempt++) {
    const shuffled = [...eligible];
    shuffleInPlace(rng, shuffled);
    const chosen: HexTile[] = [];

    for (const tile of shuffled) {
      if (
        chosen.every(
          (other) => hexDistance(tile, other) >= CONFIG.nestMinOtherDist
        )
      ) {
        chosen.push(tile);
        if (chosen.length === nestCount) {
          break;
        }
      }
    }

    if (chosen.length > bestCoords.length) {
      bestCoords = chosen;
    }
    if (bestCoords.length === nestCount) {
      break;
    }
  }

  return bestCoords.map((tile, idx) => ({
    id: `nest-${idx + 1}`,
    q: tile.q,
    r: tile.r,
    key: tile.key,
    hp: CONFIG.nestMaxHp,
    maxHp: CONFIG.nestMaxHp,
    awake: false,
    spawnTimer: 0,
  }));
}

/** Turns a few free Crumb hexes near each Capital into Morsels (one-time Spores). */
function placeStartMorsels(
  rng: SeededRng,
  orderedHexes: readonly HexTile[],
  nests: readonly BacteriaNest[],
  playerCapitalCoord: AxialCoord,
  rivalCapitalCoord: AxialCoord
): void {
  const nestKeys = new Set(nests.map((n) => n.key));
  const placed: HexTile[] = [];
  for (const dist of CONFIG.startMorselDistances) {
    const picks: HexTile[] = [];
    for (const [own, other] of [
      [playerCapitalCoord, rivalCapitalCoord],
      [rivalCapitalCoord, playerCapitalCoord],
    ]) {
      const pool = orderedHexes.filter(
        (t) =>
          t.owner === null &&
          t.terrain === 'crumb' &&
          !nestKeys.has(t.key) &&
          hexDistance(t, own) === dist &&
          hexDistance(t, other) > dist &&
          placed.every((p) => hexDistance(p, t) >= 2)
      );
      if (pool.length > 0) picks.push(pickRandom(rng, pool));
    }
    // Fair or not at all
    if (picks.length < 2) continue;
    for (const p of picks) {
      p.terrain = 'morsel';
      placed.push(p);
    }
  }
}

function generateMapOnce(seed: number, radius: number): GeneratedMap {
  const rng = createSeededRng(seed);
  const hexes = new Map<string, HexTile>();
  const orderedHexes: HexTile[] = [];

  // Step 1: Create every hex within `radius` of (0,0) as Crumb; distance == radius becomes Crust.
  for (let q = -radius; q <= radius; q++) {
    const rMin = Math.max(-radius, -q - radius);
    const rMax = Math.min(radius, -q + radius);
    for (let r = rMin; r <= rMax; r++) {
      const key = hexKey(q, r);
      const shade = (rng() * 2 - 1) * CONFIG.shadeVariationRange;
      const dist = hexDistance({ q, r }, ORIGIN_COORD);
      const tile: HexTile = {
        q,
        r,
        key,
        terrain: dist === radius ? 'crust' : 'crumb',
        owned: false,
        owner: null,
        isCapital: false,
        capitalOf: null,
        shade,
        district: null,
        etchedFromCrust: false,
      };
      hexes.set(key, tile);
      orderedHexes.push(tile);
    }
  }

  // Step 2: Capitals first — random hex direction, 4 steps from centre vs opposite direction (8 apart).
  const capDir = pickRandom(rng, HEX_DIRECTIONS);
  const playerCapitalCoord: AxialCoord = {
    q: capDir.q * CONFIG.capitalCenterDist,
    r: capDir.r * CONFIG.capitalCenterDist,
  };
  const rivalCapitalCoord: AxialCoord = {
    q: -capDir.q * CONFIG.capitalCenterDist,
    r: -capDir.r * CONFIG.capitalCenterDist,
  };

  // Step 3: Three Crust ridges — start at dist radius-1 clear by 4, walk 9 steps into Crumb clear by 3.
  for (let ridgeIdx = 0; ridgeIdx < CONFIG.crustRidgeCount; ridgeIdx++) {
    const ridgeStarts = orderedHexes.filter(
      (tile) =>
        tile.terrain === 'crumb' &&
        hexDistance(tile, ORIGIN_COORD) === radius - 1 &&
        isClearBy(
          tile,
          playerCapitalCoord,
          rivalCapitalCoord,
          CONFIG.crustRidgeStartClearance
        )
    );
    if (ridgeStarts.length === 0) break;

    let current = pickRandom(rng, ridgeStarts);
    current.terrain = 'crust';

    for (let step = 0; step < CONFIG.crustRidgeSteps; step++) {
      const candidates: HexTile[] = [];
      for (const dir of HEX_DIRECTIONS) {
        const neighbor = hexes.get(hexKey(current.q + dir.q, current.r + dir.r));
        if (
          neighbor &&
          neighbor.terrain === 'crumb' &&
          isClearBy(
            neighbor,
            playerCapitalCoord,
            rivalCapitalCoord,
            CONFIG.crustRidgeStepClearance
          )
        ) {
          candidates.push(neighbor);
        }
      }
      if (candidates.length === 0) break;
      current = pickRandom(rng, candidates);
      current.terrain = 'crust';
    }
  }

  // Step 4: Region blobs in exact CONFIG.regions order.
  const blobStarts: AxialCoord[] = [];

  for (const region of CONFIG.regions) {
    const targetSize = randomInt(rng, region.minSize, region.maxSize);

    let startCandidates = orderedHexes.filter(
      (tile) =>
        tile.terrain === 'crumb' &&
        isClearBy(
          tile,
          playerCapitalCoord,
          rivalCapitalCoord,
          CONFIG.blobStartClearance
        ) &&
        blobStarts.every(
          (prev) => hexDistance(tile, prev) >= CONFIG.blobStartMinOtherDist
        )
    );

    if (startCandidates.length === 0) {
      startCandidates = orderedHexes.filter(
        (tile) =>
          tile.terrain === 'crumb' &&
          isClearBy(
            tile,
            playerCapitalCoord,
            rivalCapitalCoord,
            CONFIG.blobStartClearance
          )
      );
    }

    if (startCandidates.length === 0) continue;

    const startTile = pickRandom(rng, startCandidates);
    blobStarts.push({ q: startTile.q, r: startTile.r });
    startTile.terrain = region.terrain as TerrainType;

    const blobTiles: HexTile[] = [startTile];

    while (blobTiles.length < targetSize) {
      const frontierKeys = new Set<string>();
      const frontier: HexTile[] = [];

      for (const member of blobTiles) {
        for (const dir of HEX_DIRECTIONS) {
          const nKey = hexKey(member.q + dir.q, member.r + dir.r);
          if (frontierKeys.has(nKey)) continue;
          const neighbor = hexes.get(nKey);
          if (
            neighbor &&
            neighbor.terrain === 'crumb' &&
            isClearBy(
              neighbor,
              playerCapitalCoord,
              rivalCapitalCoord,
              CONFIG.blobGrowClearance
            )
          ) {
            frontierKeys.add(nKey);
            frontier.push(neighbor);
          }
        }
      }

      if (frontier.length === 0) break;
      const nextTile = pickRandom(rng, frontier);
      nextTile.terrain = region.terrain as TerrainType;
      blobTiles.push(nextTile);
    }
  }

  // Step 5: Both starts are built the same way.
  buildColonyStart(rng, hexes, orderedHexes, 'player', playerCapitalCoord);
  buildColonyStart(rng, hexes, orderedHexes, 'rival', rivalCapitalCoord);

  // Step 6: Place 11 bacteria nests (dist >= 5 from both Capitals, >= 4 from each other).
  const nests = placeBacteriaNests(
    rng,
    orderedHexes,
    playerCapitalCoord,
    rivalCapitalCoord
  );

  // Step 7: early finds, the same number at the same distance for both molds.
  placeStartMorsels(rng, orderedHexes, nests, playerCapitalCoord, rivalCapitalCoord);

  return { hexes, nests, playerCapitalCoord, rivalCapitalCoord };
}

function createCounterGrid(
  rng: SeededRng,
  radius: number
): { hexes: Map<string, HexTile>; orderedHexes: HexTile[] } {
  const hexes = new Map<string, HexTile>();
  const orderedHexes: HexTile[] = [];

  for (let q = -radius; q <= radius; q++) {
    const rMin = Math.max(-radius, -q - radius);
    const rMax = Math.min(radius, -q + radius);
    for (let r = rMin; r <= rMax; r++) {
      const key = hexKey(q, r);
      const tile: HexTile = {
        q,
        r,
        key,
        terrain: 'counter',
        owned: false,
        owner: null,
        isCapital: false,
        capitalOf: null,
        shade: (rng() * 2 - 1) * CONFIG.shadeVariationRange,
        district: null,
      };
      hexes.set(key, tile);
      orderedHexes.push(tile);
    }
  }

  return { hexes, orderedHexes };
}

function pickOppositeCapitalsAtDist(
  rng: SeededRng,
  orderedHexes: readonly HexTile[],
  distFromCenter: number
): { playerCapitalCoord: AxialCoord; rivalCapitalCoord: AxialCoord } {
  const ring = orderedHexes.filter(
    (tile) => hexDistance(tile, ORIGIN_COORD) === distFromCenter
  );
  const chosen = pickRandom(rng, ring);
  return {
    playerCapitalCoord: { q: chosen.q, r: chosen.r },
    rivalCapitalCoord: { q: -chosen.q, r: -chosen.r },
  };
}

function touchesOtherIsland(
  tile: HexTile,
  islandIdByKey: ReadonlyMap<string, number>,
  ownIslandId: number
): boolean {
  for (const dir of HEX_DIRECTIONS) {
    const nKey = hexKey(tile.q + dir.q, tile.r + dir.r);
    const otherId = islandIdByKey.get(nKey);
    if (otherId !== undefined && otherId !== ownIslandId) {
      return true;
    }
  }
  return false;
}

function touchesAnyIsland(
  tile: HexTile,
  islandIdByKey: ReadonlyMap<string, number>
): boolean {
  for (const dir of HEX_DIRECTIONS) {
    if (islandIdByKey.has(hexKey(tile.q + dir.q, tile.r + dir.r))) {
      return true;
    }
  }
  return false;
}

function hasIslandHexWithinDistance(
  tile: HexTile,
  allIslandTiles: readonly HexTile[],
  maxDist: number
): boolean {
  for (const other of allIslandTiles) {
    if (hexDistance(tile, other) <= maxDist) {
      return true;
    }
  }
  return false;
}

/**
 * Shared "Grow an island" helper for Leftovers & Cutting Board:
 * starts from seedTile and repeatedly adds a random Counter hex that touches the island,
 * is not on the outer ring, does not touch any other island, and satisfies optional extraFilter.
 */
function growIsland(
  rng: SeededRng,
  hexes: Map<string, HexTile>,
  radius: number,
  seedTile: HexTile,
  targetSize: number,
  islandId: number,
  islandIdByKey: Map<string, number>,
  extraFilter?: (tile: HexTile) => boolean
): HexTile[] {
  seedTile.terrain = 'crumb';
  islandIdByKey.set(seedTile.key, islandId);
  const islandTiles: HexTile[] = [seedTile];

  while (islandTiles.length < targetSize) {
    const frontierKeys = new Set<string>();
    const frontier: HexTile[] = [];

    for (const member of islandTiles) {
      for (const dir of HEX_DIRECTIONS) {
        const nKey = hexKey(member.q + dir.q, member.r + dir.r);
        if (frontierKeys.has(nKey)) continue;
        const neighbor = hexes.get(nKey);
        if (!neighbor || neighbor.terrain !== 'counter') continue;
        if (hexDistance(neighbor, ORIGIN_COORD) >= radius) continue;
        if (touchesOtherIsland(neighbor, islandIdByKey, islandId)) continue;
        if (extraFilter && !extraFilter(neighbor)) continue;

        frontierKeys.add(nKey);
        frontier.push(neighbor);
      }
    }

    if (frontier.length === 0) break;
    const nextTile = pickRandom(rng, frontier);
    nextTile.terrain = 'crumb';
    islandIdByKey.set(nextTile.key, islandId);
    islandTiles.push(nextTile);
  }

  return islandTiles;
}

/**
 * Shared "Paint a patch" helper: turns a connected group of hexes inside one island
 * into a terrain type, growing hex by hex from a random eligible start hex.
 */
function paintPatch(
  rng: SeededRng,
  hexes: Map<string, HexTile>,
  islandTiles: readonly HexTile[],
  terrain: TerrainType,
  targetSize: number,
  startFilter: (tile: HexTile) => boolean,
  growFilter: (tile: HexTile) => boolean
): HexTile[] {
  if (targetSize <= 0 || islandTiles.length === 0) return [];
  const islandKeys = new Set<string>(islandTiles.map((t) => t.key));

  const startCandidates = islandTiles.filter(startFilter);
  if (startCandidates.length === 0) return [];

  const startTile = pickRandom(rng, startCandidates);
  startTile.terrain = terrain;
  const painted: HexTile[] = [startTile];
  const paintedKeys = new Set<string>([startTile.key]);

  while (painted.length < targetSize) {
    const frontierKeys = new Set<string>();
    const frontier: HexTile[] = [];

    for (const member of painted) {
      for (const dir of HEX_DIRECTIONS) {
        const nKey = hexKey(member.q + dir.q, member.r + dir.r);
        if (
          !islandKeys.has(nKey) ||
          paintedKeys.has(nKey) ||
          frontierKeys.has(nKey)
        ) {
          continue;
        }
        const neighbor = hexes.get(nKey);
        if (!neighbor || !growFilter(neighbor)) continue;
        frontierKeys.add(nKey);
        frontier.push(neighbor);
      }
    }

    if (frontier.length === 0) break;
    const nextTile = pickRandom(rng, frontier);
    nextTile.terrain = terrain;
    paintedKeys.add(nextTile.key);
    painted.push(nextTile);
  }

  return painted;
}

/**
 * Shared "Crust rim" helper: a food hex of an island/continent that touches Counter
 * becomes Crust with the given chance, except within 2 steps of a Capital.
 */
function applyCrustRim(
  rng: SeededRng,
  hexes: Map<string, HexTile>,
  islandTiles: readonly HexTile[],
  chance: number,
  playerCapitalCoord: AxialCoord,
  rivalCapitalCoord: AxialCoord
): void {
  for (const tile of islandTiles) {
    if (tile.terrain === 'counter' || tile.terrain === 'crust') continue;
    if (
      hexDistance(tile, playerCapitalCoord) <=
        CONFIG.counterMapCrustRimCapSafeDist ||
      hexDistance(tile, rivalCapitalCoord) <=
        CONFIG.counterMapCrustRimCapSafeDist
    ) {
      continue;
    }

    let touchesCounter = false;
    for (const dir of HEX_DIRECTIONS) {
      const nb = hexes.get(hexKey(tile.q + dir.q, tile.r + dir.r));
      if (nb && nb.terrain === 'counter') {
        touchesCounter = true;
        break;
      }
    }
    if (!touchesCounter) continue;

    if (rng() < chance) {
      tile.terrain = 'crust';
    }
  }
}

/**
 * Same colony starting area as Bread Slice, except the Marsh patch at distance 2
 * is placed ONLY on food hexes, never on Counter (or Crust).
 */
function buildCounterColonyStart(
  rng: SeededRng,
  hexes: Map<string, HexTile>,
  orderedHexes: readonly HexTile[],
  colony: ColonyId,
  capitalCoord: AxialCoord
): void {
  const capKey = hexKey(capitalCoord.q, capitalCoord.r);
  const capital = hexes.get(capKey);
  if (!capital) return;

  capital.terrain = 'crumb';
  capital.isCapital = true;
  capital.capitalOf = colony;

  for (const dir of HEX_DIRECTIONS) {
    const neighbor = hexes.get(
      hexKey(capitalCoord.q + dir.q, capitalCoord.r + dir.r)
    );
    if (
      neighbor &&
      (neighbor.terrain === 'butter_plains' ||
        neighbor.terrain === 'jam_sea' ||
        neighbor.terrain === 'salt_field' ||
        neighbor.terrain === 'burnt_lands')
    ) {
      neighbor.terrain = 'crumb';
    }
  }

  const isFoodHex = (tile: HexTile): boolean =>
    tile.terrain !== 'crust' && tile.terrain !== 'counter';

  const getValidMarshNeighbors = (tile: HexTile): HexTile[] => {
    const list: HexTile[] = [];
    for (const dir of HEX_DIRECTIONS) {
      const neighbor = hexes.get(hexKey(tile.q + dir.q, tile.r + dir.r));
      if (
        neighbor &&
        isFoodHex(neighbor) &&
        !neighbor.isCapital &&
        hexDistance(neighbor, capitalCoord) >= CONFIG.startMarshCapitalDist
      ) {
        list.push(neighbor);
      }
    }
    return list;
  };

  const dist2Candidates = orderedHexes.filter(
    (tile) =>
      isFoodHex(tile) &&
      !tile.isCapital &&
      hexDistance(tile, capitalCoord) === CONFIG.startMarshCapitalDist
  );

  const preferredDist2 = dist2Candidates.filter(
    (tile) =>
      getValidMarshNeighbors(tile).length >= CONFIG.startMarshExtraNeighbors
  );
  const marshSeedPool =
    preferredDist2.length > 0 ? preferredDist2 : dist2Candidates;

  if (marshSeedPool.length > 0) {
    const marshSeed = pickRandom(rng, marshSeedPool);
    marshSeed.terrain = 'marsh';

    const neighborPool = getValidMarshNeighbors(marshSeed);
    for (
      let i = 0;
      i < CONFIG.startMarshExtraNeighbors && neighborPool.length > 0;
      i++
    ) {
      const idx = Math.floor(rng() * neighborPool.length);
      const chosen = neighborPool.splice(idx, 1)[0];
      chosen.terrain = 'marsh';
    }
  }

  capital.owner = colony;
  capital.owned = colony === 'player';
  for (const dir of HEX_DIRECTIONS) {
    const neighbor = hexes.get(
      hexKey(capitalCoord.q + dir.q, capitalCoord.r + dir.r)
    );
    if (
      neighbor &&
      neighbor.owner === null &&
      isHabitableForColony(colony, neighbor.terrain)
    ) {
      neighbor.owner = colony;
      neighbor.owned = colony === 'player';
    }
  }
}

function placeCounterMorsels(
  rng: SeededRng,
  orderedHexes: readonly HexTile[],
  radius: number,
  islandIdByKey: ReadonlyMap<string, number>,
  count: number
): void {
  const candidates = orderedHexes.filter(
    (tile) =>
      tile.terrain === 'counter' &&
      hexDistance(tile, ORIGIN_COORD) < radius &&
      !touchesAnyIsland(tile, islandIdByKey)
  );
  shuffleInPlace(rng, candidates);
  const limit = Math.min(count, candidates.length);
  for (let i = 0; i < limit; i++) {
    candidates[i].terrain = 'morsel';
  }
}

function generateLeftoversOnce(seed: number, radius: number): GeneratedMap {
  const rng = createSeededRng(seed);
  const { hexes, orderedHexes } = createCounterGrid(rng, radius);
  const { playerCapitalCoord, rivalCapitalCoord } = pickOppositeCapitalsAtDist(
    rng,
    orderedHexes,
    CONFIG.counterMapCapitalCenterDist
  );

  const islandIdByKey = new Map<string, number>();
  const allIslandTiles: HexTile[] = [];
  let nextIslandId = 1;

  // 1. Two home islands (30 hexes each, >= 2 steps closer to own Capital than the other)
  const playerCapTile = hexes.get(
    hexKey(playerCapitalCoord.q, playerCapitalCoord.r)
  )!;
  const rivalCapTile = hexes.get(
    hexKey(rivalCapitalCoord.q, rivalCapitalCoord.r)
  )!;

  const playerHome = growIsland(
    rng,
    hexes,
    radius,
    playerCapTile,
    CONFIG.leftoversHomeIslandSize,
    nextIslandId++,
    islandIdByKey,
    (tile) =>
      hexDistance(tile, playerCapitalCoord) + CONFIG.leftoversHomeAdvantage <=
      hexDistance(tile, rivalCapitalCoord)
  );
  allIslandTiles.push(...playerHome);

  const rivalHome = growIsland(
    rng,
    hexes,
    radius,
    rivalCapTile,
    CONFIG.leftoversHomeIslandSize,
    nextIslandId++,
    islandIdByKey,
    (tile) =>
      hexDistance(tile, rivalCapitalCoord) + CONFIG.leftoversHomeAdvantage <=
      hexDistance(tile, playerCapitalCoord)
  );
  allIslandTiles.push(...rivalHome);

  // Paint a Seed Hills patch of 12% on each home island & apply 30% Crust rim
  for (const { home, cap } of [
    { home: playerHome, cap: playerCapitalCoord },
    { home: rivalHome, cap: rivalCapitalCoord },
  ]) {
    const seedPatchSize = Math.max(
      1,
      Math.round(home.length * CONFIG.leftoversHomeSeedHillsFraction)
    );
    paintPatch(
      rng,
      hexes,
      home,
      'seed_hills',
      seedPatchSize,
      (t) => t.terrain === 'crumb' && hexDistance(t, cap) >= 1,
      (t) => t.terrain === 'crumb' && hexDistance(t, cap) >= 1
    );
    applyCrustRim(
      rng,
      hexes,
      home,
      CONFIG.leftoversHomeCrustChance,
      playerCapitalCoord,
      rivalCapitalCoord
    );
  }

  // 2. 11 themed islands (7 to 16 hexes each)
  for (const theme of CONFIG.leftoversIslandThemes) {
    const seedCandidates = orderedHexes.filter(
      (tile) =>
        tile.terrain === 'counter' &&
        hexDistance(tile, ORIGIN_COORD) < radius &&
        hexDistance(tile, playerCapitalCoord) >=
          CONFIG.counterMapIslandMinCapDist &&
        hexDistance(tile, rivalCapitalCoord) >=
          CONFIG.counterMapIslandMinCapDist &&
        !hasIslandHexWithinDistance(
          tile,
          allIslandTiles,
          CONFIG.counterMapIslandClearance
        )
    );
    if (seedCandidates.length === 0) continue;

    const seedTile = pickRandom(rng, seedCandidates);
    const targetSize = randomInt(
      rng,
      CONFIG.leftoversIslandMinSize,
      CONFIG.leftoversIslandMaxSize
    );
    const island = growIsland(
      rng,
      hexes,
      radius,
      seedTile,
      targetSize,
      nextIslandId++,
      islandIdByKey
    );
    allIslandTiles.push(...island);

    if (theme === 'crumb') {
      // Bread island: 15% Seed Hills patch and 40% Crust rim
      const seedPatchSize = Math.max(
        1,
        Math.round(island.length * CONFIG.leftoversBreadIslandSeedHillsFraction)
      );
      paintPatch(
        rng,
        hexes,
        island,
        'seed_hills',
        seedPatchSize,
        (t) => t.terrain === 'crumb',
        (t) => t.terrain === 'crumb'
      );
      applyCrustRim(
        rng,
        hexes,
        island,
        CONFIG.leftoversBreadIslandCrustChance,
        playerCapitalCoord,
        rivalCapitalCoord
      );
    } else {
      // Paint 75% of the island with its theme terrain; rest stays Crumb
      const themeSize = Math.max(
        1,
        Math.round(island.length * CONFIG.leftoversIslandThemeFraction)
      );
      paintPatch(
        rng,
        hexes,
        island,
        theme,
        themeSize,
        (t) => t.terrain === 'crumb',
        (t) => t.terrain === 'crumb'
      );
    }
  }

  // 3. 18 Morsels on open Counter touching no island and not on outer ring
  placeCounterMorsels(
    rng,
    orderedHexes,
    radius,
    islandIdByKey,
    CONFIG.leftoversMorselCount
  );

  // 4. Starting areas (Marsh patch at dist 2 only on food hexes, never Counter)
  buildCounterColonyStart(
    rng,
    hexes,
    orderedHexes,
    'player',
    playerCapitalCoord
  );
  buildCounterColonyStart(
    rng,
    hexes,
    orderedHexes,
    'rival',
    rivalCapitalCoord
  );

  // 5. 9 bacteria nests
  const nests = placeBacteriaNests(
    rng,
    orderedHexes,
    playerCapitalCoord,
    rivalCapitalCoord,
    CONFIG.counterMapNestCount
  );

  return { hexes, nests, playerCapitalCoord, rivalCapitalCoord };
}

function generateCuttingBoardOnce(seed: number, radius: number): GeneratedMap {
  const rng = createSeededRng(seed);
  const { hexes, orderedHexes } = createCounterGrid(rng, radius);
  const { playerCapitalCoord, rivalCapitalCoord } = pickOppositeCapitalsAtDist(
    rng,
    orderedHexes,
    CONFIG.counterMapCapitalCenterDist
  );

  const islandIdByKey = new Map<string, number>();
  const allIslandTiles: HexTile[] = [];
  let nextIslandId = 1;

  // 1. Two continents (110 hexes each, >= 1 step closer to own Capital than the other)
  const playerCapTile = hexes.get(
    hexKey(playerCapitalCoord.q, playerCapitalCoord.r)
  )!;
  const rivalCapTile = hexes.get(
    hexKey(rivalCapitalCoord.q, rivalCapitalCoord.r)
  )!;

  const playerContinent = growIsland(
    rng,
    hexes,
    radius,
    playerCapTile,
    CONFIG.cuttingBoardContinentSize,
    nextIslandId++,
    islandIdByKey,
    (tile) =>
      hexDistance(tile, playerCapitalCoord) + CONFIG.cuttingBoardHomeAdvantage <=
      hexDistance(tile, rivalCapitalCoord)
  );
  allIslandTiles.push(...playerContinent);

  const rivalContinent = growIsland(
    rng,
    hexes,
    radius,
    rivalCapTile,
    CONFIG.cuttingBoardContinentSize,
    nextIslandId++,
    islandIdByKey,
    (tile) =>
      hexDistance(tile, rivalCapitalCoord) + CONFIG.cuttingBoardHomeAdvantage <=
      hexDistance(tile, playerCapitalCoord)
  );
  allIslandTiles.push(...rivalContinent);

  // 2. Paint continent patches (starting >= 3 from Capital, never within 1 step of it) & 25% Crust rim
  for (const { continent, cap } of [
    { continent: playerContinent, cap: playerCapitalCoord },
    { continent: rivalContinent, cap: rivalCapitalCoord },
  ]) {
    for (const patchSpec of CONFIG.cuttingBoardContinentPatches) {
      const targetSize = randomInt(rng, patchSpec.minSize, patchSpec.maxSize);
      const painted = paintPatch(
        rng,
        hexes,
        continent,
        patchSpec.terrain,
        targetSize,
        (t) =>
          t.terrain === 'crumb' &&
          hexDistance(t, cap) >= CONFIG.cuttingBoardPatchStartMinCapDist,
        (t) =>
          t.terrain === 'crumb' &&
          hexDistance(t, cap) >= CONFIG.cuttingBoardPatchGrowMinCapDist
      );
      // Fallback if continent Crumb is tight: allow starting on any non-capital-adjacent tile >= 3
      if (painted.length === 0) {
        paintPatch(
          rng,
          hexes,
          continent,
          patchSpec.terrain,
          targetSize,
          (t) => hexDistance(t, cap) >= CONFIG.cuttingBoardPatchStartMinCapDist,
          (t) => hexDistance(t, cap) >= CONFIG.cuttingBoardPatchGrowMinCapDist
        );
      }
    }

    applyCrustRim(
      rng,
      hexes,
      continent,
      CONFIG.cuttingBoardCrustChance,
      playerCapitalCoord,
      rivalCapitalCoord
    );
  }

  // 3. 3 small islands of 5 to 9 hexes in open Counter (Butter, Marsh, Seed Hills; 70% theme, rest Crumb)
  for (const theme of CONFIG.cuttingBoardSmallIslandThemes) {
    const seedCandidates = orderedHexes.filter(
      (tile) =>
        tile.terrain === 'counter' &&
        hexDistance(tile, ORIGIN_COORD) < radius &&
        hexDistance(tile, playerCapitalCoord) >=
          CONFIG.counterMapIslandMinCapDist &&
        hexDistance(tile, rivalCapitalCoord) >=
          CONFIG.counterMapIslandMinCapDist &&
        !hasIslandHexWithinDistance(
          tile,
          allIslandTiles,
          CONFIG.counterMapIslandClearance
        )
    );
    if (seedCandidates.length === 0) continue;

    const seedTile = pickRandom(rng, seedCandidates);
    const targetSize = randomInt(
      rng,
      CONFIG.cuttingBoardSmallIslandMinSize,
      CONFIG.cuttingBoardSmallIslandMaxSize
    );
    const island = growIsland(
      rng,
      hexes,
      radius,
      seedTile,
      targetSize,
      nextIslandId++,
      islandIdByKey
    );
    allIslandTiles.push(...island);

    const themeSize = Math.max(
      1,
      Math.round(island.length * CONFIG.cuttingBoardSmallIslandThemeFraction)
    );
    paintPatch(
      rng,
      hexes,
      island,
      theme,
      themeSize,
      (t) => t.terrain === 'crumb',
      (t) => t.terrain === 'crumb'
    );
  }

  // 4. 12 Morsels on open Counter touching no island and not on outer ring
  placeCounterMorsels(
    rng,
    orderedHexes,
    radius,
    islandIdByKey,
    CONFIG.cuttingBoardMorselCount
  );

  // 5. Starting areas (Marsh patch at dist 2 only on food hexes, never Counter)
  buildCounterColonyStart(
    rng,
    hexes,
    orderedHexes,
    'player',
    playerCapitalCoord
  );
  buildCounterColonyStart(
    rng,
    hexes,
    orderedHexes,
    'rival',
    rivalCapitalCoord
  );

  // 6. 9 bacteria nests
  const nests = placeBacteriaNests(
    rng,
    orderedHexes,
    playerCapitalCoord,
    rivalCapitalCoord,
    CONFIG.counterMapNestCount
  );

  return { hexes, nests, playerCapitalCoord, rivalCapitalCoord };
}

function generateMapOnceByType(
  seed: number,
  radius: number,
  mapType: MapTypeId
): GeneratedMap {
  if (mapType === 'leftovers') {
    return generateLeftoversOnce(seed, radius);
  }
  if (mapType === 'cutting_board') {
    return generateCuttingBoardOnce(seed, radius);
  }
  return generateMapOnce(seed, radius);
}

/**
 * Generates a freshly populated hex map for the selected map type (Bread Slice, Leftovers,
 * or Cutting Board) with connectivity safety (retrying with seed + 1 if disconnected).
 */
export function generateMap(
  seed: number,
  radius: number = CONFIG.mapRadius,
  mapType: MapTypeId = CONFIG.defaultMapType
): GeneratedMap {
  let attemptSeed = seed;
  let lastResult = generateMapOnceByType(attemptSeed, radius, mapType);

  for (let retry = 0; retry < CONFIG.mapGenMaxRetries; retry++) {
    if (
      areCapitalsConnected(
        lastResult.hexes,
        lastResult.playerCapitalCoord,
        lastResult.rivalCapitalCoord
      )
    ) {
      return lastResult;
    }
    attemptSeed += 1;
    lastResult = generateMapOnceByType(attemptSeed, radius, mapType);
  }

  return lastResult;
}
