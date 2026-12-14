import {
  CONFIG,
  ColonyId,
  DifficultyDefinition,
  DifficultyId,
  DistrictType,
  GameState,
  HexTile,
  MapTypeId,
  MoldId,
  TerrainType,
  TraitId,
  calculateTurnIncomeForColony,
  countColonyHexes,
  countColonyYeastCells,
  getColonyMutations,
  getDifficultyDefinition,
  getMapTypeDefinition,
  hasColonyTrait,
  hexDistance,
  isColonyOverextended,
} from './rules';
import type {
  RivalActionDecisionRecord,
  RivalCandidateDecisionSummary,
} from './ai';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { BUILD_VERSION_SHORT } from './testerTools';

export const GAME_LOG_STORAGE_KEY = 'mold_city_game_log_v1';
export const UPLOAD_QUEUE_STORAGE_KEY = 'mold_city_upload_queue_v1';
export const CLOUD_AUTO_STORAGE_KEY = 'mold_city_cloud_auto';
export const MAX_LOGGED_GAMES = 30;

const STORAGE_PROBE_KEY = 'mold_city_storage_probe';
const VALID_DOC_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export interface PlayerTurnActions {
  claims: number;
  conquests: number;
  districts: number;
  traits: number;
  attacks: number;
  yeastSpread: number;
}

export function createEmptyPlayerTurnActions(): PlayerTurnActions {
  return {
    claims: 0,
    conquests: 0,
    districts: 0,
    traits: 0,
    attacks: 0,
    yeastSpread: 0,
  };
}

export interface TurnBacteriaEvents {
  hexesEaten: Array<[string, ColonyId]>;
  swarmsKilled: ColonyId[];
  nestsDestroyed: string[];
  nestsWoken: string[];
}

export function createEmptyBacteriaEvents(): TurnBacteriaEvents {
  return {
    hexesEaten: [],
    swarmsKilled: [],
    nestsDestroyed: [],
    nestsWoken: [],
  };
}

export function mergeBacteriaEvents(
  a: TurnBacteriaEvents,
  b: TurnBacteriaEvents
): TurnBacteriaEvents {
  return {
    hexesEaten: [...a.hexesEaten, ...b.hexesEaten],
    swarmsKilled: [...a.swarmsKilled, ...b.swarmsKilled],
    nestsDestroyed: [...a.nestsDestroyed, ...b.nestsDestroyed],
    nestsWoken: [...a.nestsWoken, ...b.nestsWoken],
  };
}

export type GameLogActionType =
  | 'claim'
  | 'conquer'
  | 'district'
  | 'trait'
  | 'enzyme'
  | 'mutation'
  | 'attack_bacteria'
  | 'yeast'
  | 'ferment'
  | 'end_turn';

export interface GameLogAction {
  turn: number;
  side: ColonyId;
  type: GameLogActionType;
  key?: string;
  detail?: string;
  sugarCost: number;
  moistureCost: number;
  sporeCost: number;
  msSinceTurnStart?: number;
  considered?: RivalCandidateDecisionSummary[];
}

export type SerializableDifficultyDefinition = Omit<
  DifficultyDefinition,
  'rivalAttacksPerTurn'
> & {
  rivalAttacksPerTurn: number | 'Infinity';
};

export interface GameBalanceConfigSnapshot {
  turnLimit: number;
  dominationFraction: number;
  startingResources: { sugar: number; moisture: number; spores: number };
  rivalStartingResources: { sugar: number; moisture: number; spores: number };
  upkeepDivisor: number;
  droughtSafeHexCount: number;
  moistureCap: number;
  claimBaseCost: number;
  claimGrowthDivisor: number;
  flourDunesDiscount: number;
  rivalClaimDiscount: number;
  bridgeExtra: number;
  citricEtchExtraSugarCost: number;
  airborneExtraSugarCost: number;
  droughtCostMultiplier: number;
  conquestCostMultiplier: number;
  baseConquestMargin: number;
  melaninConquestMargin: number;
  maxConquestsPerTurn: number;
  invasiveHyphaeMaxConquestsPerTurn: number;
  invasiveHyphaeConquestMultiplierReduction: number;
  mycotoxinConquestMultiplierBonus: number;
  overextendGap: number;
  baseBrushRange: number;
  antibioticHaloRange: number;
  brushDamage: number;
  antibioticSurgeBrushDamage: number;
  attackCost: number;
  attackDamage: number;
  mycotoxinSwarmDamage: number;
  yeastLeechDiscount: number;
  yeastSpreadCost: number;
  yeastSpreadTurns: number;
  yeastMaxAlive: number;
  yeastLeechFactor: number;
  nestCount: number;
  counterMapNestCount: number;
  nestMaxHp: number;
  nestWakeRange: number;
  nestSpawnInterval: number;
  nestMaxSwarms: number;
  swarmMaxHp: number;
  swarmDestroyReward: number;
  nestDestroyReward: number;
  difficulty: SerializableDifficultyDefinition;
}

export interface InitialMapSnapshot {
  hexKeys: string[];
  terrains: TerrainType[];
  nests: Array<{ key: string; hp: number }>;
}

export interface ColonyTurnSnapshot {
  hexes: number;
  sugar: number;
  moisture: number;
  spores: number;
  income: {
    sugar: number;
    moisture: number;
    spores: number;
  };
  districts: Record<DistrictType, number>;
  traits: TraitId[];
  yeastAlive: number;
  overextended: boolean;
  hexesConquered: number;
  hexesLostToConquest: number;
  hexesLostToBacteria: number;
}

export interface GameLogTurnRow {
  turn: number;
  seconds: number;
  player: ColonyTurnSnapshot;
  rival: ColonyTurnSnapshot;
  playerActions: PlayerTurnActions;
  owners: string;
  districts: Array<[string, DistrictType]>;
  yeast: Array<[string, ColonyId, number]>;
  bacteria: TurnBacteriaEvents;
}

export interface GameLogEntry {
  id: string;
  startedAt: string;
  buildVersion: string;
  map: MapTypeId;
  playerMold: MoldId;
  rivalMold: MoldId;
  difficulty: DifficultyId;
  seed: number;
  balanceConfig: GameBalanceConfigSnapshot;
  initialMap: InitialMapSnapshot;
  turns: GameLogTurnRow[];
  actions: GameLogAction[];
  finished: boolean;
  winner?: ColonyId | 'draw';
  reason?: string;
  endTurn?: number;
  endedAt?: string;
  finalSpores?: { player: number; rival: number };
  finalHexes?: { player: number; rival: number };
  totalMinutes?: number;
}

let lastGameLogSaveFailed = false;
let inMemoryCloudAutoUpload = true;
let inMemoryGameLogs: GameLogEntry[] | null = null;
let inMemoryUploadQueue: GameLogEntry[] | null = null;

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function checkLocalStorageWritable(): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    const probeVal = `ok_${Date.now()}`;
    storage.setItem(STORAGE_PROBE_KEY, probeVal);
    const readBack = storage.getItem(STORAGE_PROBE_KEY);
    storage.removeItem(STORAGE_PROBE_KEY);
    return readBack === probeVal;
  } catch {
    return false;
  }
}

export function canSaveGameLog(): boolean {
  return !lastGameLogSaveFailed && checkLocalStorageWritable();
}

export function getCloudAutoUpload(): boolean {
  const storage = getStorage();
  if (!storage) return inMemoryCloudAutoUpload;
  try {
    const raw = storage.getItem(CLOUD_AUTO_STORAGE_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
    return inMemoryCloudAutoUpload;
  } catch {
    return inMemoryCloudAutoUpload;
  }
}

export function setCloudAutoUpload(enabled: boolean): boolean {
  inMemoryCloudAutoUpload = enabled;
  const storage = getStorage();
  if (!storage) return true;
  try {
    const val = enabled ? 'true' : 'false';
    storage.setItem(CLOUD_AUTO_STORAGE_KEY, val);
    return storage.getItem(CLOUD_AUTO_STORAGE_KEY) === val;
  } catch {
    return false;
  }
}

export function loadGameLog(): GameLogEntry[] {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(GAME_LOG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          inMemoryGameLogs = parsed as GameLogEntry[];
          return parsed as GameLogEntry[];
        }
      }
    } catch {
      // fall back to in-memory mirror
    }
  }
  return inMemoryGameLogs ? [...inMemoryGameLogs] : [];
}

function saveGameLog(entries: GameLogEntry[]): boolean {
  const trimmed =
    entries.length > MAX_LOGGED_GAMES
      ? entries.slice(entries.length - MAX_LOGGED_GAMES)
      : entries;
  inMemoryGameLogs = [...trimmed];

  const storage = getStorage();
  if (!storage) {
    lastGameLogSaveFailed = true;
    return false;
  }
  try {
    const payload = JSON.stringify(trimmed);
    storage.setItem(GAME_LOG_STORAGE_KEY, payload);
    const verified = storage.getItem(GAME_LOG_STORAGE_KEY) === payload;
    lastGameLogSaveFailed = !verified;
    return verified;
  } catch {
    lastGameLogSaveFailed = true;
    return false;
  }
}

function loadUploadQueue(): GameLogEntry[] {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(UPLOAD_QUEUE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          inMemoryUploadQueue = parsed as GameLogEntry[];
          return parsed as GameLogEntry[];
        }
      }
    } catch {
      // fall back to in-memory queue
    }
  }
  return inMemoryUploadQueue ? [...inMemoryUploadQueue] : [];
}

function saveUploadQueue(queue: GameLogEntry[]): void {
  inMemoryUploadQueue = [...queue];
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(UPLOAD_QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // ignore storage errors
  }
}

export function getUploadQueueCount(): number {
  return loadUploadQueue().length;
}

export function enqueueGameForUpload(entry: GameLogEntry): void {
  const queue = loadUploadQueue();
  const idx = queue.findIndex((e) => e.id === entry.id);
  if (idx !== -1) {
    queue[idx] = entry;
  } else {
    queue.push(entry);
  }
  saveUploadQueue(queue);
}

function countOwnedDistrictsByType(
  state: GameState,
  colony: ColonyId
): Record<DistrictType, number> {
  const counts: Record<DistrictType, number> = {
    pin_forest: 0,
    dew_tap: 0,
    spore_head: 0,
    brush: 0,
  };
  for (const hex of state.hexes.values()) {
    if (hex.owner === colony && hex.district) {
      counts[hex.district] += 1;
    }
  }
  return counts;
}

function buildBalanceConfigSnapshot(state: GameState): GameBalanceConfigSnapshot {
  const diff = getDifficultyDefinition(state.difficulty);
  const mapDef = getMapTypeDefinition(state.mapType);
  const serializedDifficulty: SerializableDifficultyDefinition = {
    ...diff,
    rivalAttacksPerTurn: Number.isFinite(diff.rivalAttacksPerTurn)
      ? diff.rivalAttacksPerTurn
      : 'Infinity',
  };

  return {
    turnLimit: CONFIG.turnLimit,
    dominationFraction: mapDef.dominationFraction,
    startingResources: { ...CONFIG.startingResources },
    rivalStartingResources: { ...CONFIG.rivalStartingResources },
    upkeepDivisor: CONFIG.upkeepDivisor,
    droughtSafeHexCount: CONFIG.droughtSafeHexCount,
    moistureCap: CONFIG.moistureCap,
    claimBaseCost: CONFIG.claimBaseCost,
    claimGrowthDivisor: CONFIG.claimGrowthDivisor,
    flourDunesDiscount: CONFIG.flourDunesDiscount,
    rivalClaimDiscount: CONFIG.rivalClaimDiscount,
    bridgeExtra: CONFIG.bridgeExtra,
    citricEtchExtraSugarCost: CONFIG.citricEtchExtraSugarCost,
    airborneExtraSugarCost: CONFIG.airborneExtraSugarCost,
    droughtCostMultiplier: CONFIG.droughtCostMultiplier,
    conquestCostMultiplier: CONFIG.conquestCostMultiplier,
    baseConquestMargin: CONFIG.baseConquestMargin,
    melaninConquestMargin: CONFIG.melaninConquestMargin,
    maxConquestsPerTurn: CONFIG.maxConquestsPerTurn,
    invasiveHyphaeMaxConquestsPerTurn: CONFIG.invasiveHyphaeMaxConquestsPerTurn,
    invasiveHyphaeConquestMultiplierReduction:
      CONFIG.invasiveHyphaeConquestMultiplierReduction,
    mycotoxinConquestMultiplierBonus: CONFIG.mycotoxinConquestMultiplierBonus,
    overextendGap: CONFIG.overextendGap,
    baseBrushRange: CONFIG.baseBrushRange,
    antibioticHaloRange: CONFIG.antibioticHaloRange,
    brushDamage: CONFIG.brushDamage,
    antibioticSurgeBrushDamage: CONFIG.antibioticSurgeBrushDamage,
    attackCost: CONFIG.attackCost,
    attackDamage: CONFIG.attackDamage,
    mycotoxinSwarmDamage: CONFIG.mycotoxinSwarmDamage,
    yeastLeechDiscount: CONFIG.yeastLeechDiscount,
    yeastSpreadCost: CONFIG.yeastSpreadCost,
    yeastSpreadTurns: CONFIG.yeastSpreadTurns,
    yeastMaxAlive: CONFIG.yeastMaxAlive,
    yeastLeechFactor: CONFIG.yeastLeechFactor,
    nestCount: CONFIG.nestCount,
    counterMapNestCount: CONFIG.counterMapNestCount,
    nestMaxHp: CONFIG.nestMaxHp,
    nestWakeRange: CONFIG.nestWakeRange,
    nestSpawnInterval: CONFIG.nestSpawnInterval,
    nestMaxSwarms: CONFIG.nestMaxSwarms,
    swarmMaxHp: CONFIG.swarmMaxHp,
    swarmDestroyReward: CONFIG.swarmDestroyReward,
    nestDestroyReward: CONFIG.nestDestroyReward,
    difficulty: serializedDifficulty,
  };
}

function getSortedHexTiles(hexes: Map<string, HexTile>): HexTile[] {
  return [...hexes.values()].sort((a, b) =>
    a.q !== b.q ? a.q - b.q : a.r - b.r
  );
}

function buildInitialMapSnapshot(state: GameState): InitialMapSnapshot {
  const sorted = getSortedHexTiles(state.hexes);
  const hexKeys = sorted.map((h) => h.key);
  const terrains = sorted.map((h) => h.terrain);
  const nests = [...state.nests]
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((n) => ({ key: n.key, hp: n.hp }));
  return { hexKeys, terrains, nests };
}

function encodeBoardOwners(
  hexes: Map<string, HexTile>,
  hexKeysOrder: readonly string[]
): string {
  const chars: string[] = new Array(hexKeysOrder.length);
  for (let i = 0; i < hexKeysOrder.length; i++) {
    const h = hexes.get(hexKeysOrder[i]);
    if (!h || h.owner === null) {
      chars[i] = '.';
    } else if (h.owner === 'player') {
      chars[i] = h.isCapital ? 'P' : 'p';
    } else {
      chars[i] = h.isCapital ? 'R' : 'r';
    }
  }
  return chars.join('');
}

function encodeBoardDistricts(
  hexes: Map<string, HexTile>,
  hexKeysOrder: readonly string[]
): Array<[string, DistrictType]> {
  const list: Array<[string, DistrictType]> = [];
  for (const key of hexKeysOrder) {
    const h = hexes.get(key);
    if (h && h.district) {
      list.push([key, h.district]);
    }
  }
  return list;
}

function encodeBoardYeast(
  state: GameState
): Array<[string, ColonyId, number]> {
  return state.yeastCells.map((cell) => [cell.key, cell.owner, cell.turnsLeft]);
}

function buildColonySnapshot(
  state: GameState,
  colony: ColonyId
): ColonyTurnSnapshot {
  const isPlayer = colony === 'player';
  const resources = isPlayer ? state.resources : state.rival.resources;
  const traits = isPlayer ? state.playerTraits : state.rival.traits;
  const mold = isPlayer ? state.playerMold : state.rival.mold;
  const enzymes = (isPlayer ? state.enzymes : state.rival.enzymes) ?? [];
  const mutations = getColonyMutations(state, colony);
  const enemyTraits = isPlayer ? state.rival.traits : state.playerTraits;
  const income = calculateTurnIncomeForColony(
    state.hexes,
    colony,
    traits,
    mold,
    state.yeastCells,
    enzymes,
    mutations,
    enemyTraits
  );

  return {
    hexes: countColonyHexes(state.hexes, colony),
    sugar: resources.sugar,
    moisture: resources.moisture,
    spores: resources.spores,
    income: {
      sugar: income.sugar,
      moisture: income.moisture,
      spores: income.spores,
    },
    districts: countOwnedDistrictsByType(state, colony),
    traits: [...traits],
    yeastAlive: countColonyYeastCells(state.yeastCells, colony),
    overextended: isColonyOverextended(state.hexes, colony),
    hexesConquered: isPlayer
      ? state.playerHexesConquered
      : state.rival.hexesConquered,
    hexesLostToConquest: isPlayer
      ? state.playerHexesLostToConquest
      : state.rival.hexesLostToConquest,
    hexesLostToBacteria: isPlayer
      ? state.playerHexesLostToBacteria
      : state.rival.hexesLostToBacteria,
  };
}

export function buildRivalActionLogEntries(
  turn: number,
  stateAfterRivalStart: GameState,
  rivalSteps: readonly GameState[],
  decisions: readonly RivalActionDecisionRecord[]
): { actions: GameLogAction[]; bacteria: TurnBacteriaEvents } {
  const actions: GameLogAction[] = [];
  const bacteria = createEmptyBacteriaEvents();

  for (let i = 0; i < rivalSteps.length; i++) {
    const prev = i === 0 ? stateAfterRivalStart : rivalSteps[i - 1];
    const next = rivalSteps[i];
    const dec = decisions[i];
    if (!dec) continue;

    const { kind, tieKey, sugarCost } = dec.chosen;
    let type: GameLogActionType = 'claim';
    let key: string | undefined;
    let detail: string | undefined;

    switch (kind) {
      case 'claim':
        type = 'claim';
        key = tieKey.startsWith('claim:') ? tieKey.slice('claim:'.length) : undefined;
        break;
      case 'conquer':
        type = 'conquer';
        key = tieKey.startsWith('conquer:')
          ? tieKey.slice('conquer:'.length)
          : undefined;
        break;
      case 'build': {
        type = 'district';
        const rest = tieKey.startsWith('build:')
          ? tieKey.slice('build:'.length)
          : tieKey;
        const sep = rest.indexOf(':');
        if (sep !== -1) {
          detail = rest.slice(0, sep);
          key = rest.slice(sep + 1);
        } else {
          detail = rest;
        }
        break;
      }
      case 'buy_trait':
        type = 'trait';
        detail = tieKey.startsWith('trait:')
          ? tieKey.slice('trait:'.length)
          : tieKey;
        break;
      case 'buy_enzyme':
        type = 'enzyme';
        detail = tieKey.startsWith('enzyme:')
          ? tieKey.slice('enzyme:'.length)
          : tieKey;
        break;
      case 'buy_mutation':
        type = 'mutation';
        detail = tieKey.startsWith('mutation:')
          ? tieKey.slice('mutation:'.length)
          : tieKey;
        break;
      case 'attack': {
        type = 'attack_bacteria';
        const rest = tieKey.startsWith('attack:')
          ? tieKey.slice('attack:'.length)
          : tieKey;
        const sep = rest.indexOf(':');
        if (sep !== -1) {
          detail = rest.slice(0, sep);
          key = rest.slice(sep + 1);
        } else {
          key = rest;
        }
        break;
      }
      case 'raise_yeast':
        type = 'yeast';
        key = tieKey.startsWith('spread_yeast:')
          ? tieKey.slice('spread_yeast:'.length)
          : undefined;
        break;
      case 'ferment':
        type = 'ferment';
        detail = `+${CONFIG.fermentSporeGain} Spores`;
        break;
    }

    const sporeCost =
      type === 'trait' || type === 'mutation' || type === 'enzyme'
        ? Math.max(0, prev.rival.resources.spores - next.rival.resources.spores)
        : 0;
    const moistureCost = Math.max(
      0,
      prev.rival.resources.moisture - next.rival.resources.moisture
    );

    actions.push({
      turn,
      side: 'rival',
      type,
      ...(key !== undefined ? { key } : {}),
      ...(detail !== undefined ? { detail } : {}),
      sugarCost,
      moistureCost,
      sporeCost,
      considered: dec.considered,
    });

    // Track bacteria kills from rival direct attacks
    if (type === 'attack_bacteria') {
      const nextSwarmIds = new Set(next.swarms.map((s) => s.id));
      for (const prevSwarm of prev.swarms) {
        if (!nextSwarmIds.has(prevSwarm.id)) {
          bacteria.swarmsKilled.push('rival');
        }
      }
      const nextNestIds = new Set(next.nests.map((n) => n.id));
      for (const prevNest of prev.nests) {
        if (!nextNestIds.has(prevNest.id)) {
          bacteria.nestsDestroyed.push(prevNest.key);
        }
      }
    }
  }

  actions.push({
    turn,
    side: 'rival',
    type: 'end_turn',
    sugarCost: 0,
    moistureCost: 0,
    sporeCost: 0,
  });

  return { actions, bacteria };
}

export function extractBacteriaPhaseEvents(
  beforePhase: GameState,
  afterPhase: GameState
): TurnBacteriaEvents {
  const events = createEmptyBacteriaEvents();
  if (afterPhase.lastTurnEffects.id === beforePhase.lastTurnEffects.id) {
    return events;
  }

  // 1. Hexes eaten
  for (const eatenKey of afterPhase.lastTurnEffects.eatenHexKeys) {
    const prevHex = beforePhase.hexes.get(eatenKey);
    if (prevHex && prevHex.owner !== null) {
      events.hexesEaten.push([eatenKey, prevHex.owner]);
    }
  }

  // 2. Nests destroyed & woken
  const prevNestById = new Map(beforePhase.nests.map((n) => [n.id, n]));
  const afterNestIds = new Set(afterPhase.nests.map((n) => n.id));
  for (const prevNest of beforePhase.nests) {
    if (!afterNestIds.has(prevNest.id)) {
      events.nestsDestroyed.push(prevNest.key);
    }
  }
  for (const afterNest of afterPhase.nests) {
    const prevNest = prevNestById.get(afterNest.id);
    if (prevNest && !prevNest.awake && afterNest.awake) {
      events.nestsWoken.push(afterNest.key);
    }
  }

  // 3. Swarms killed (attribute to passive Brush/Capital or Mycotoxin killer)
  const afterSwarmIds = new Set(afterPhase.swarms.map((s) => s.id));
  const simSwarms = beforePhase.swarms.map((s) => ({ ...s }));
  const passiveKiller = new Map<string, ColonyId>();

  for (const hex of beforePhase.hexes.values()) {
    if (hex.owner === null) continue;
    const isSource = hex.isCapital || hex.district === 'brush';
    if (!isSource) continue;
    const range = hasColonyTrait(beforePhase, hex.owner, 'antibiotic_halo')
      ? CONFIG.antibioticHaloRange
      : CONFIG.baseBrushRange;
    const damage = hasColonyTrait(beforePhase, hex.owner, 'antibiotic_surge')
      ? CONFIG.antibioticSurgeBrushDamage
      : CONFIG.brushDamage;

    for (const swarm of simSwarms) {
      if (swarm.hp > 0 && hexDistance(hex, swarm) <= range) {
        swarm.hp -= damage;
        if (swarm.hp <= 0 && !passiveKiller.has(swarm.id)) {
          passiveKiller.set(swarm.id, hex.owner);
        }
      }
    }
  }

  const moveBySwarmId = new Map(
    afterPhase.lastTurnEffects.swarmMoves.map((m) => [m.swarmId, m])
  );
  for (const prevSwarm of beforePhase.swarms) {
    if (afterSwarmIds.has(prevSwarm.id)) continue;
    const pKiller = passiveKiller.get(prevSwarm.id);
    if (pKiller) {
      events.swarmsKilled.push(pKiller);
      continue;
    }
    const move = moveBySwarmId.get(prevSwarm.id);
    const victimOwner = move ? beforePhase.hexes.get(move.toKey)?.owner : null;
    events.swarmsKilled.push(victimOwner ?? 'player');
  }

  return events;
}

export function startGameLogEntry(state: GameState): string {
  const now = new Date();
  const id = `game-${now.getTime()}-${Math.floor(Math.random() * 100000)
    .toString(36)
    .padStart(4, '0')}`;

  const entry: GameLogEntry = {
    id,
    startedAt: now.toISOString(),
    buildVersion: BUILD_VERSION_SHORT,
    map: state.mapType,
    playerMold: state.playerMold,
    rivalMold: state.rival.mold,
    difficulty: state.difficulty,
    seed: state.seed,
    balanceConfig: buildBalanceConfigSnapshot(state),
    initialMap: buildInitialMapSnapshot(state),
    turns: [],
    actions: [],
    finished: false,
  };

  const entries = loadGameLog();
  entries.push(entry);
  saveGameLog(entries);
  return id;
}

export function appendGameLogActions(
  gameId: string,
  newActions: readonly GameLogAction[]
): void {
  if (newActions.length === 0) return;
  const entries = loadGameLog();
  const idx = entries.findIndex((e) => e.id === gameId);
  if (idx === -1) return;

  const entry = entries[idx];
  if (!Array.isArray(entry.actions)) {
    entry.actions = [];
  }
  entry.actions.push(...newActions);
  entries[idx] = entry;
  saveGameLog(entries);
}

export function appendGameLogTurn(
  gameId: string,
  stateAfterTurn: GameState,
  completedTurn: number,
  playerTurnSeconds: number,
  playerActions: PlayerTurnActions,
  bacteriaEvents: TurnBacteriaEvents = createEmptyBacteriaEvents()
): void {
  const entries = loadGameLog();
  const idx = entries.findIndex((e) => e.id === gameId);
  if (idx === -1) return;

  const entry = entries[idx];
  const hexKeysOrder =
    entry.initialMap?.hexKeys ??
    getSortedHexTiles(stateAfterTurn.hexes).map((h) => h.key);
  const roundedSeconds = Math.max(0, Math.round(playerTurnSeconds * 10) / 10);

  const row: GameLogTurnRow = {
    turn: completedTurn,
    seconds: roundedSeconds,
    player: buildColonySnapshot(stateAfterTurn, 'player'),
    rival: buildColonySnapshot(stateAfterTurn, 'rival'),
    playerActions: { ...playerActions },
    owners: encodeBoardOwners(stateAfterTurn.hexes, hexKeysOrder),
    districts: encodeBoardDistricts(stateAfterTurn.hexes, hexKeysOrder),
    yeast: encodeBoardYeast(stateAfterTurn),
    bacteria: bacteriaEvents,
  };

  // Avoid duplicate rows for the same turn number if called twice
  const existingIdx = entry.turns.findIndex((r) => r.turn === completedTurn);
  if (existingIdx !== -1) {
    entry.turns[existingIdx] = row;
  } else {
    entry.turns.push(row);
  }

  entries[idx] = entry;
  saveGameLog(entries);
}

function computeTotalMinutes(startedAt: string, endedAt: string): number {
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.max(0, Math.round(((endMs - startMs) / 60000) * 100) / 100);
}

export function finalizeGameLogEntry(
  gameId: string,
  state: GameState
): GameLogEntry | null {
  if (!state.isGameOver) return null;
  const entries = loadGameLog();
  const idx = entries.findIndex((e) => e.id === gameId);
  if (idx === -1) return null;

  const entry = entries[idx];
  const endedAt = new Date().toISOString();
  entry.finished = true;
  entry.winner = state.winner ?? 'draw';
  entry.reason = state.gameOverReason ?? 'Match ended';
  entry.endTurn = state.turn;
  entry.endedAt = endedAt;
  entry.finalSpores = {
    player: state.resources.spores,
    rival: state.rival.resources.spores,
  };
  entry.finalHexes = {
    player: countColonyHexes(state.hexes, 'player'),
    rival: countColonyHexes(state.hexes, 'rival'),
  };
  entry.totalMinutes = computeTotalMinutes(entry.startedAt, endedAt);

  entries[idx] = entry;
  saveGameLog(entries);
  return entry;
}

export function abandonGameLogEntry(
  gameId: string,
  state: GameState
): GameLogEntry | null {
  const entries = loadGameLog();
  const idx = entries.findIndex((e) => e.id === gameId);
  if (idx === -1) return null;

  const entry = entries[idx];
  if (entry.finished) return null;

  const endedAt = new Date().toISOString();
  entry.finished = false;
  entry.reason = 'abandoned';
  entry.endTurn = state.turn;
  entry.endedAt = endedAt;
  entry.finalSpores = {
    player: state.resources.spores,
    rival: state.rival.resources.spores,
  };
  entry.finalHexes = {
    player: countColonyHexes(state.hexes, 'player'),
    rival: countColonyHexes(state.hexes, 'rival'),
  };
  entry.totalMinutes = computeTotalMinutes(entry.startedAt, endedAt);

  entries[idx] = entry;
  saveGameLog(entries);
  return entry;
}

export function mergeGameLogs(
  localEntries: readonly GameLogEntry[],
  cloudEntries: readonly GameLogEntry[]
): GameLogEntry[] {
  const byId = new Map<string, GameLogEntry>();
  for (const e of localEntries) {
    byId.set(e.id, e);
  }
  for (const c of cloudEntries) {
    const existing = byId.get(c.id);
    if (
      !existing ||
      (c.finished && !existing.finished) ||
      c.turns.length >= existing.turns.length
    ) {
      byId.set(c.id, c);
    }
  }
  return [...byId.values()].sort((a, b) =>
    a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0
  );
}

export function getGameLogJson(entriesOverride?: readonly GameLogEntry[]): string {
  const entries = entriesOverride ?? loadGameLog();
  return JSON.stringify(entries, null, 1);
}

export function downloadGameLogJson(
  entriesOverride?: readonly GameLogEntry[]
): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const json = getGameLogJson(entriesOverride);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'moldx_games.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 && VALID_DOC_ID_PATTERN.test(cleaned)
    ? cleaned
    : `game-${Date.now()}`;
}

function clampString(val: string, maxLen: number): string {
  return val.length > maxLen ? val.slice(0, maxLen) : val;
}

/**
 * Strips undefined values recursively and converts nested tuple arrays
 * into native Firestore Maps so Firestore never sees nested arrays or undefined.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

interface FirestoreTurnRow {
  turn: number;
  seconds: number;
  player: ColonyTurnSnapshot;
  rival: ColonyTurnSnapshot;
  playerActions: PlayerTurnActions;
  owners: string;
  districts: Array<{ key: string; type: DistrictType }>;
  yeast: Array<{ key: string; owner: ColonyId; turnsLeft: number }>;
  bacteria: {
    hexesEaten: Array<{ key: string; owner: ColonyId }>;
    swarmsKilled: ColonyId[];
    nestsDestroyed: string[];
    nestsWoken: string[];
  };
}

export function toFirestoreGameLogDoc(
  entry: GameLogEntry,
  ownerUid: string
): Record<string, unknown> {
  const safeId = sanitizeDocId(entry.id);
  const safeTurns: FirestoreTurnRow[] = entry.turns.slice(0, 200).map((t) => ({
    turn: t.turn,
    seconds: t.seconds,
    player: stripUndefinedDeep(t.player),
    rival: stripUndefinedDeep(t.rival),
    playerActions: stripUndefinedDeep(t.playerActions),
    owners: t.owners,
    districts: (t.districts ?? []).map(([key, type]) => ({ key, type })),
    yeast: (t.yeast ?? []).map(([key, owner, turnsLeft]) => ({
      key,
      owner,
      turnsLeft,
    })),
    bacteria: {
      hexesEaten: (t.bacteria?.hexesEaten ?? []).map(([key, owner]) => ({
        key,
        owner,
      })),
      swarmsKilled: [...(t.bacteria?.swarmsKilled ?? [])],
      nestsDestroyed: [...(t.bacteria?.nestsDestroyed ?? [])],
      nestsWoken: [...(t.bacteria?.nestsWoken ?? [])],
    },
  }));

  const safeActions = (entry.actions ?? [])
    .slice(0, 2500)
    .map((a) => stripUndefinedDeep(a));

  const docData: Record<string, unknown> = {
    id: safeId,
    ownerUid,
    startedAt: clampString(entry.startedAt || new Date().toISOString(), 40),
    buildVersion: clampString(entry.buildVersion || BUILD_VERSION_SHORT, 64),
    map: clampString(entry.map, 40),
    playerMold: clampString(entry.playerMold, 40),
    rivalMold: clampString(entry.rivalMold, 40),
    difficulty: entry.difficulty,
    seed: entry.seed,
    balanceConfig: stripUndefinedDeep(entry.balanceConfig),
    initialMap: stripUndefinedDeep(entry.initialMap),
    turns: safeTurns,
    actions: safeActions,
    finished: Boolean(entry.finished),
    uploadedAt: serverTimestamp(),
  };

  if (
    entry.winner === 'player' ||
    entry.winner === 'rival' ||
    entry.winner === 'draw'
  ) {
    docData.winner = entry.winner;
  }
  if (typeof entry.reason === 'string' && entry.reason.trim().length > 0) {
    docData.reason = clampString(entry.reason.trim(), 64);
  }
  if (typeof entry.endTurn === 'number' && Number.isFinite(entry.endTurn)) {
    docData.endTurn = entry.endTurn;
  }
  if (typeof entry.endedAt === 'string' && entry.endedAt.length >= 10) {
    docData.endedAt = clampString(entry.endedAt, 40);
  }
  if (
    entry.finalSpores &&
    typeof entry.finalSpores.player === 'number' &&
    typeof entry.finalSpores.rival === 'number'
  ) {
    docData.finalSpores = {
      player: entry.finalSpores.player,
      rival: entry.finalSpores.rival,
    };
  }
  if (
    entry.finalHexes &&
    typeof entry.finalHexes.player === 'number' &&
    typeof entry.finalHexes.rival === 'number'
  ) {
    docData.finalHexes = {
      player: entry.finalHexes.player,
      rival: entry.finalHexes.rival,
    };
  }
  if (
    typeof entry.totalMinutes === 'number' &&
    Number.isFinite(entry.totalMinutes)
  ) {
    docData.totalMinutes = entry.totalMinutes;
  }

  return docData;
}

export function fromFirestoreGameLogDoc(
  raw: Record<string, unknown>
): GameLogEntry {
  const rawTurns = Array.isArray(raw.turns)
    ? (raw.turns as FirestoreTurnRow[])
    : [];
  const turns: GameLogTurnRow[] = rawTurns.map((t) => ({
    turn: t.turn,
    seconds: t.seconds,
    player: t.player,
    rival: t.rival,
    playerActions: t.playerActions,
    owners: t.owners,
    districts: Array.isArray(t.districts)
      ? (t.districts as unknown[]).map((d) =>
          Array.isArray(d)
            ? (d as [string, DistrictType])
            : [(d as { key: string; type: DistrictType }).key, (d as { key: string; type: DistrictType }).type]
        )
      : [],
    yeast: Array.isArray(t.yeast)
      ? (t.yeast as unknown[]).map((y) =>
          Array.isArray(y)
            ? (y as [string, ColonyId, number])
            : [
                (y as { key: string; owner: ColonyId; turnsLeft: number }).key,
                (y as { key: string; owner: ColonyId; turnsLeft: number }).owner,
                (y as { key: string; owner: ColonyId; turnsLeft: number }).turnsLeft,
              ]
        )
      : [],
    bacteria: {
      hexesEaten: Array.isArray(t.bacteria?.hexesEaten)
        ? (t.bacteria.hexesEaten as unknown[]).map((e) =>
            Array.isArray(e)
              ? (e as [string, ColonyId])
              : [
                  (e as { key: string; owner: ColonyId }).key,
                  (e as { key: string; owner: ColonyId }).owner,
                ]
          )
        : [],
      swarmsKilled: Array.isArray(t.bacteria?.swarmsKilled)
        ? t.bacteria.swarmsKilled
        : [],
      nestsDestroyed: Array.isArray(t.bacteria?.nestsDestroyed)
        ? t.bacteria.nestsDestroyed
        : [],
      nestsWoken: Array.isArray(t.bacteria?.nestsWoken)
        ? t.bacteria.nestsWoken
        : [],
    },
  }));

  const entry: GameLogEntry = {
    id: String(raw.id ?? ''),
    startedAt: String(raw.startedAt ?? ''),
    buildVersion: String(raw.buildVersion ?? ''),
    map: raw.map as MapTypeId,
    playerMold: raw.playerMold as MoldId,
    rivalMold: raw.rivalMold as MoldId,
    difficulty: raw.difficulty as DifficultyId,
    seed: Number(raw.seed ?? 0),
    balanceConfig: raw.balanceConfig as GameBalanceConfigSnapshot,
    initialMap: raw.initialMap as InitialMapSnapshot,
    turns,
    actions: Array.isArray(raw.actions) ? (raw.actions as GameLogAction[]) : [],
    finished: Boolean(raw.finished),
  };

  if (
    raw.winner === 'player' ||
    raw.winner === 'rival' ||
    raw.winner === 'draw'
  ) {
    entry.winner = raw.winner;
  }
  if (typeof raw.reason === 'string') {
    entry.reason = raw.reason;
  }
  if (typeof raw.endTurn === 'number') {
    entry.endTurn = raw.endTurn;
  }
  if (typeof raw.endedAt === 'string') {
    entry.endedAt = raw.endedAt;
  }
  if (raw.finalSpores && typeof raw.finalSpores === 'object') {
    entry.finalSpores = raw.finalSpores as { player: number; rival: number };
  }
  if (raw.finalHexes && typeof raw.finalHexes === 'object') {
    entry.finalHexes = raw.finalHexes as { player: number; rival: number };
  }
  if (typeof raw.totalMinutes === 'number') {
    entry.totalMinutes = raw.totalMinutes;
  }

  return entry;
}

async function writeGameEntryToFirestore(
  entry: GameLogEntry,
  ownerUid: string
): Promise<boolean> {
  const safeId = sanitizeDocId(entry.id);
  const path = `gameLogs/${safeId}`;
  const docRef = doc(db, 'gameLogs', safeId);
  const payload = toFirestoreGameLogDoc(entry, ownerUid);

  try {
    await setDoc(docRef, payload);
    return true;
  } catch (error) {
    // If the document was already uploaded in a previous attempt (update is forbidden by rules), confirm existence
    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        return true;
      }
    } catch {
      // ignore secondary lookup error
    }
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      return false;
    }
  }
}

let activeQueueFlushPromise: Promise<{
  uploadedIds: Set<string>;
  failedCount: number;
}> | null = null;

async function drainUploadQueueInternal(): Promise<{
  uploadedIds: Set<string>;
  failedCount: number;
}> {
  const uploadedIds = new Set<string>();
  const user = auth.currentUser;
  if (!getCloudAutoUpload() || !user || !user.emailVerified) {
    return { uploadedIds, failedCount: 0 };
  }

  const queue = loadUploadQueue();
  if (queue.length === 0) {
    return { uploadedIds, failedCount: 0 };
  }

  let failedCount = 0;
  for (const item of queue) {
    const ok = await writeGameEntryToFirestore(item, user.uid);
    if (ok) {
      uploadedIds.add(item.id);
      const currentQueue = loadUploadQueue();
      saveUploadQueue(currentQueue.filter((q) => q.id !== item.id));
    } else {
      failedCount += 1;
    }
  }

  return { uploadedIds, failedCount };
}

async function drainUploadQueueSerialized(): Promise<{
  uploadedIds: Set<string>;
  failedCount: number;
}> {
  if (activeQueueFlushPromise) {
    await activeQueueFlushPromise;
  }
  const promise = drainUploadQueueInternal();
  activeQueueFlushPromise = promise;
  try {
    return await promise;
  } finally {
    if (activeQueueFlushPromise === promise) {
      activeQueueFlushPromise = null;
    }
  }
}

export async function uploadGameLogEntryWithQueue(
  entry: GameLogEntry
): Promise<'uploaded' | 'failed' | 'skipped'> {
  if (!getCloudAutoUpload()) {
    return 'skipped';
  }
  enqueueGameForUpload(entry);
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return 'skipped';
  }
  const { uploadedIds } = await drainUploadQueueSerialized();
  return uploadedIds.has(entry.id) ? 'uploaded' : 'failed';
}

export async function retryQueuedGameUploads(): Promise<{
  uploadedCount: number;
  failedCount: number;
}> {
  const user = auth.currentUser;
  if (!getCloudAutoUpload() || !user || !user.emailVerified) {
    return { uploadedCount: 0, failedCount: 0 };
  }
  if (loadUploadQueue().length === 0) {
    return { uploadedCount: 0, failedCount: 0 };
  }
  const { uploadedIds, failedCount } = await drainUploadQueueSerialized();
  return { uploadedCount: uploadedIds.size, failedCount };
}

export async function fetchCloudGameLogs(
  maxCount = 100
): Promise<GameLogEntry[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return [];
  }
  const path = 'gameLogs';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', user.uid),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    const entries: GameLogEntry[] = [];
    snap.forEach((docSnap) => {
      entries.push(
        fromFirestoreGameLogDoc(docSnap.data() as Record<string, unknown>)
      );
    });
    return entries.sort((a, b) =>
      a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface TestCloudSaveResult {
  ok: boolean;
  message: string;
}

export async function testCloudSave(): Promise<TestCloudSaveResult> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      message: 'Sign in with Google first to test cloud saving.',
    };
  }
  if (!user.emailVerified) {
    return {
      ok: false,
      message: 'Your Google account email must be verified to save to cloud.',
    };
  }

  const pingId = `ping-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const path = `cloudPings/${pingId}`;
  const docRef = doc(db, 'cloudPings', pingId);

  try {
    await setDoc(docRef, {
      ownerUid: user.uid,
      buildVersion: clampString(BUILD_VERSION_SHORT, 64),
      createdAt: serverTimestamp(),
    });
    const readBack = await getDoc(docRef);
    if (!readBack.exists()) {
      return {
        ok: false,
        message: 'Cloud write could not be verified.',
      };
    }
    try {
      await deleteDoc(docRef);
    } catch {
      // cleanup failure does not invalidate write test
    }
    return {
      ok: true,
      message: 'Cloud save works ✓',
    };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      // structured error logged; return user-friendly message
    }
    return {
      ok: false,
      message: `Cloud save failed: ${rawMsg}`,
    };
  }
}
