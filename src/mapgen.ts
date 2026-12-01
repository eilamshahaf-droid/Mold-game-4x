import {
  AxialCoord,
  BacteriaNest,
  CONFIG,
  ColonyId,
  HEX_DIRECTIONS,
  HexTile,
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

  // Any neighbour of the Capital that is Jam Sea, Salt Field or Burnt Lands becomes Crumb.
  for (const dir of HEX_DIRECTIONS) {
    const neighbor = hexes.get(
      hexKey(capitalCoord.q + dir.q, capitalCoord.r + dir.r)
    );
    if (
      neighbor &&
      (neighbor.terrain === 'jam_sea' ||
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
  rivalCapitalCoord: AxialCoord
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
        if (chosen.length === CONFIG.nestCount) {
          break;
        }
      }
    }

    if (chosen.length > bestCoords.length) {
      bestCoords = chosen;
    }
    if (bestCoords.length === CONFIG.nestCount) {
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

  return { hexes, nests, playerCapitalCoord, rivalCapitalCoord };
}

/**
 * Generates a freshly populated hex map with symmetric Capital starts, 3 Crust ridges,
 * 20 region blobs, 11 bacteria nests, and connectivity safety (retrying with seed + 1 if disconnected).
 */
export function generateMap(
  seed: number,
  radius: number = CONFIG.mapRadius
): GeneratedMap {
  let attemptSeed = seed;
  let lastResult = generateMapOnce(attemptSeed, radius);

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
    lastResult = generateMapOnce(attemptSeed, radius);
  }

  return lastResult;
}
