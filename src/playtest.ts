import {
  CONFIG,
  ColonyId,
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
  hexDistance,
  isColonyOverextended,
  isHexLeechedByEnemy,
} from './rules';
import type {
  RivalActionDecisionRecord,
  RivalCandidateDecisionSummary,
} from './ai';
import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { BUILD_VERSION_SHORT } from './testerTools';

export const PLAYTEST_SCHEMA = 'moldcity-playtest-v1' as const;
export const PLAYTEST_COLLECTION = 'games';
export const MAX_PLAYTEST_JSON_CHARS = 900_000;
export const LONG_PAUSE_THRESHOLD_MS = 120_000;

const CONSENT_STORAGE_KEY = 'mold_city_playtest_consent_v1';
const GAMES_STORAGE_KEY = 'mold_city_playtest_games_v1';
const GUIDE_STORAGE_KEY = 'mold_city_playtest_guide_v1';

const ALL_TERRAINS: readonly TerrainType[] = [
  'crumb',
  'seed_hills',
  'marsh',
  'butter_plains',
  'flour_dunes',
  'jam_sea',
  'salt_field',
  'burnt_lands',
  'crust',
  'counter',
  'morsel',
];

export interface PlaytestConsentState {
  accepted: boolean;
  testerCode: string;
  acceptedAt: string | null;
}

export interface PlaytestGuideMetrics {
  pagesViewed: number[];
  secondsPerPage: Record<number, number>;
  outcome: 'not_opened' | 'in_progress' | 'finished' | 'skipped';
  stoppedAtPage: number | null;
  reopenCount: number;
}

export interface PlaytestDeviceInfo {
  screenWidth: number;
  screenHeight: number;
  touch: boolean;
}

export interface TerrainProximityStat {
  nearestDist: number | null;
  within3: number;
  within6: number;
}

export interface PlaytestInitialMap {
  hexKeys: string[];
  terrains: TerrainType[];
  nests: Array<{ key: string; q: number; r: number; hp: number }>;
  terrainCounts: Record<TerrainType, number>;
  colonyProximity: {
    player: Record<TerrainType, TerrainProximityStat>;
    rival: Record<TerrainType, TerrainProximityStat>;
  };
}

export interface PlaytestColonyTurnSnapshot {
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

export interface PlaytestTurnSnapshot {
  turn: number;
  seconds: number;
  owners: string;
  districts: Array<[string, DistrictType]>;
  yeast: Array<[string, ColonyId, number]>;
  player: PlaytestColonyTurnSnapshot;
  rival: PlaytestColonyTurnSnapshot;
}

export type PlaytestEventType =
  | 'claim'
  | 'conquer'
  | 'district'
  | 'trait'
  | 'yeast'
  | 'attack'
  | 'hex_lost'
  | 'etch'
  | 'nest_woke'
  | 'nest_destroyed'
  | 'swarm_killed'
  | 'swarm_spawned';

export interface PlaytestAiReasoning {
  chosen: {
    kind: string;
    tieKey: string;
    score: number;
    sugarCost: number;
  };
  top5: RivalCandidateDecisionSummary[];
}

export interface PlaytestEvent {
  turn: number;
  side: ColonyId | 'bacteria';
  type: PlaytestEventType;
  key?: string;
  terrain?: TerrainType;
  detail?: string;
  resourcesSpent: {
    sugar: number;
    moisture: number;
    spores: number;
  };
  msSinceTurnStart?: number;
  marginReductions?: {
    yeast: boolean;
    overextension: boolean;
  };
  aiReasoning?: PlaytestAiReasoning;
}

export interface PlaytestFrictionMetrics {
  noticeCounts: Record<string, number>;
  fieldGuideOpensByTab: Record<string, number>;
  tutorialTips: Array<{
    tipId: number;
    shownAt: string;
    durationSec: number;
  }>;
  longPauses: Array<{
    turn: number;
    durationSec: number;
    endedAt: string;
  }>;
}

export type SurveyRivalDifficulty = 'too_easy' | 'about_right' | 'too_hard';

export interface PlaytestSurveyResponse {
  fun?: number;
  rivalDifficulty?: SurveyRivalDifficulty;
  confusing?: string;
  wouldChange?: string;
  playAgain?: boolean;
  skipped: boolean;
  submittedAt: string;
}

export interface PlaytestGameRecord {
  schema: typeof PLAYTEST_SCHEMA;
  gameId: string;
  testerCode: string;
  startedAt: string;
  buildVersion: string;
  map: MapTypeId;
  playerMold: MoldId;
  rivalMold: MoldId;
  difficulty: DifficultyId;
  seed: number;
  tutorialEnabled: boolean;
  configSnapshot: Record<string, unknown>;
  initialMap: PlaytestInitialMap;
  turns: PlaytestTurnSnapshot[];
  events: PlaytestEvent[];
  friction: PlaytestFrictionMetrics;
  finished: boolean;
  winner?: ColonyId | 'draw';
  reason?: string;
  endTurn?: number;
  endedAt?: string;
  finalHexes?: { player: number; rival: number };
  finalSpores?: { player: number; rival: number };
  totalMinutes?: number;
  survey?: PlaytestSurveyResponse;
}

interface StoredPlaytestGameWrapper {
  gameId: string;
  writeKey: string;
  localRevision: number;
  syncedRevision: number;
  lastSavedAt: string | null;
  record: PlaytestGameRecord;
}

// In-memory fallbacks when localStorage is blocked (e.g. strict iframe/private browsing)
let memConsent: PlaytestConsentState | null = null;
let memGames: StoredPlaytestGameWrapper[] | null = null;
let memGuideMetrics: PlaytestGuideMetrics | null = null;

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // storage blocked
  }
  return null;
}

function generateTesterCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = new Uint8Array(5);
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
  } catch {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  for (let i = 0; i < 5; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `T-${suffix}`;
}

function generateWriteKey(): string {
  const bytes = new Uint8Array(16);
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
  } catch {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function createEmptyGuideMetrics(): PlaytestGuideMetrics {
  return {
    pagesViewed: [],
    secondsPerPage: {},
    outcome: 'not_opened',
    stoppedAtPage: null,
    reopenCount: 0,
  };
}

function createEmptyFriction(): PlaytestFrictionMetrics {
  return {
    noticeCounts: {},
    fieldGuideOpensByTab: {},
    tutorialTips: [],
    longPauses: [],
  };
}

export function getPlaytestConsent(): PlaytestConsentState {
  if (memConsent) {
    return { ...memConsent };
  }
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(CONSENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlaytestConsentState>;
        if (
          typeof parsed.accepted === 'boolean' &&
          typeof parsed.testerCode === 'string' &&
          parsed.testerCode.length >= 2
        ) {
          memConsent = {
            accepted: parsed.accepted,
            testerCode: parsed.testerCode,
            acceptedAt:
              typeof parsed.acceptedAt === 'string' ? parsed.acceptedAt : null,
          };
          return { ...memConsent };
        }
      }
    } catch {
      // fall through
    }
  }
  return {
    accepted: false,
    testerCode: '',
    acceptedAt: null,
  };
}

export function hasPlaytestConsent(): boolean {
  return getPlaytestConsent().accepted;
}

export function grantPlaytestConsent(): PlaytestConsentState {
  const existing = getPlaytestConsent();
  const testerCode =
    existing.testerCode && /^[a-zA-Z0-9_-]{2,32}$/.test(existing.testerCode)
      ? existing.testerCode
      : generateTesterCode();
  const next: PlaytestConsentState = {
    accepted: true,
    testerCode,
    acceptedAt: new Date().toISOString(),
  };
  memConsent = next;
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // keep in-memory fallback
    }
  }
  return { ...next };
}

export function getPlaytestGuideMetrics(): PlaytestGuideMetrics {
  if (memGuideMetrics) {
    return {
      ...memGuideMetrics,
      pagesViewed: [...memGuideMetrics.pagesViewed],
      secondsPerPage: { ...memGuideMetrics.secondsPerPage },
    };
  }
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(GUIDE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlaytestGuideMetrics>;
        const loaded: PlaytestGuideMetrics = {
          pagesViewed: Array.isArray(parsed.pagesViewed)
            ? parsed.pagesViewed.filter((n) => typeof n === 'number')
            : [],
          secondsPerPage:
            parsed.secondsPerPage && typeof parsed.secondsPerPage === 'object'
              ? { ...(parsed.secondsPerPage as Record<number, number>) }
              : {},
          outcome:
            parsed.outcome === 'finished' ||
            parsed.outcome === 'skipped' ||
            parsed.outcome === 'in_progress'
              ? parsed.outcome
              : 'not_opened',
          stoppedAtPage:
            typeof parsed.stoppedAtPage === 'number'
              ? parsed.stoppedAtPage
              : null,
          reopenCount:
            typeof parsed.reopenCount === 'number' ? parsed.reopenCount : 0,
        };
        memGuideMetrics = loaded;
        return {
          ...loaded,
          pagesViewed: [...loaded.pagesViewed],
          secondsPerPage: { ...loaded.secondsPerPage },
        };
      }
    } catch {
      // ignore
    }
  }
  const empty = createEmptyGuideMetrics();
  memGuideMetrics = empty;
  return { ...empty, pagesViewed: [], secondsPerPage: {} };
}

function saveGuideMetrics(metrics: PlaytestGuideMetrics): void {
  if (!hasPlaytestConsent()) return;
  memGuideMetrics = {
    ...metrics,
    pagesViewed: [...metrics.pagesViewed],
    secondsPerPage: { ...metrics.secondsPerPage },
  };
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(GUIDE_STORAGE_KEY, JSON.stringify(memGuideMetrics));
    } catch {
      // ignore
    }
  }
}

export function recordGuideOpened(isReopen: boolean): void {
  if (!hasPlaytestConsent()) return;
  const m = getPlaytestGuideMetrics();
  if (isReopen) {
    m.reopenCount += 1;
  } else if (m.outcome === 'not_opened') {
    m.outcome = 'in_progress';
  }
  saveGuideMetrics(m);
}

export function recordGuidePageTime(pageNumber: number, deltaSec: number): void {
  if (!hasPlaytestConsent()) return;
  const m = getPlaytestGuideMetrics();
  if (!m.pagesViewed.includes(pageNumber)) {
    m.pagesViewed.push(pageNumber);
    m.pagesViewed.sort((a, b) => a - b);
  }
  const prev = m.secondsPerPage[pageNumber] ?? 0;
  m.secondsPerPage[pageNumber] =
    Math.round((prev + Math.max(0, deltaSec)) * 10) / 10;
  saveGuideMetrics(m);
}

export function recordGuideCompleted(
  outcome: 'finished' | 'skipped',
  pageNumber: number
): void {
  if (!hasPlaytestConsent()) return;
  const m = getPlaytestGuideMetrics();
  if (!m.pagesViewed.includes(pageNumber)) {
    m.pagesViewed.push(pageNumber);
    m.pagesViewed.sort((a, b) => a - b);
  }
  // Never downgrade 'finished' to 'skipped' on a later reopen
  if (m.outcome !== 'finished') {
    m.outcome = outcome;
    m.stoppedAtPage = pageNumber;
  }
  saveGuideMetrics(m);
}

function loadStoredGames(): StoredPlaytestGameWrapper[] {
  if (memGames) {
    return memGames;
  }
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(GAMES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          memGames = parsed as StoredPlaytestGameWrapper[];
          return memGames;
        }
      }
    } catch {
      // ignore
    }
  }
  memGames = [];
  return memGames;
}

function persistStoredGames(games: StoredPlaytestGameWrapper[]): void {
  // Keep at most 40 games locally to stay well under localStorage quota
  const trimmed = games.length > 40 ? games.slice(games.length - 40) : games;
  memGames = trimmed;
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(GAMES_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // If quota exceeded, keep only the newest 10 games in localStorage while preserving in-memory list
      try {
        storage.setItem(GAMES_STORAGE_KEY, JSON.stringify(trimmed.slice(-10)));
      } catch {
        // storage unavailable
      }
    }
  }
}

export function getPlaytestDeviceInfo(): PlaytestDeviceInfo {
  if (typeof window === 'undefined') {
    return { screenWidth: 0, screenHeight: 0, touch: false };
  }
  const touch =
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  return {
    screenWidth: window.screen?.width || window.innerWidth || 0,
    screenHeight: window.screen?.height || window.innerHeight || 0,
    touch,
  };
}

/**
 * Snapshot of CONFIG dropping strings longer than 60 characters and converting Infinity.
 */
export function buildPlaytestConfigSnapshot(): Record<string, unknown> {
  const sanitize = (val: unknown): unknown => {
    if (typeof val === 'string') {
      return val.length > 60 ? undefined : val;
    }
    if (typeof val === 'number') {
      return Number.isFinite(val) ? val : 'Infinity';
    }
    if (typeof val === 'boolean' || val === null) {
      return val;
    }
    if (Array.isArray(val)) {
      return val
        .map((item) => sanitize(item))
        .filter((item) => item !== undefined);
    }
    if (typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        const cleaned = sanitize(v);
        if (cleaned !== undefined) {
          out[k] = cleaned;
        }
      }
      return out;
    }
    return undefined;
  };
  return (sanitize(CONFIG) as Record<string, unknown>) ?? {};
}

function getSortedHexTiles(hexes: Map<string, HexTile>): HexTile[] {
  return [...hexes.values()].sort((a, b) =>
    a.q !== b.q ? a.q - b.q : a.r - b.r
  );
}

function buildColonyProximity(
  tiles: readonly HexTile[],
  capital: { q: number; r: number }
): Record<TerrainType, TerrainProximityStat> {
  const stats = {} as Record<TerrainType, TerrainProximityStat>;
  for (const t of ALL_TERRAINS) {
    stats[t] = { nearestDist: null, within3: 0, within6: 0 };
  }
  for (const tile of tiles) {
    const d = hexDistance(capital, tile);
    const entry = stats[tile.terrain];
    if (!entry) continue;
    if (entry.nearestDist === null || d < entry.nearestDist) {
      entry.nearestDist = d;
    }
    if (d <= 3) entry.within3 += 1;
    if (d <= 6) entry.within6 += 1;
  }
  return stats;
}

function buildPlaytestInitialMap(state: GameState): PlaytestInitialMap {
  const sorted = getSortedHexTiles(state.hexes);
  const hexKeys = sorted.map((h) => h.key);
  const terrains = sorted.map((h) => h.terrain);
  const terrainCounts = {} as Record<TerrainType, number>;
  for (const t of ALL_TERRAINS) {
    terrainCounts[t] = 0;
  }
  for (const h of sorted) {
    terrainCounts[h.terrain] = (terrainCounts[h.terrain] ?? 0) + 1;
  }
  const nests = [...state.nests]
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((n) => ({ key: n.key, q: n.q, r: n.r, hp: n.hp }));

  return {
    hexKeys,
    terrains,
    nests,
    terrainCounts,
    colonyProximity: {
      player: buildColonyProximity(sorted, state.playerCapitalCoord),
      rival: buildColonyProximity(sorted, state.rival.capitalCoord),
    },
  };
}

function encodeOwnersString(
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

function countDistrictsByType(
  state: GameState,
  colony: ColonyId
): Record<DistrictType, number> {
  const counts: Record<DistrictType, number> = {
    pin_forest: 0,
    dew_tap: 0,
    spore_head: 0,
    brush: 0,
  };
  for (const h of state.hexes.values()) {
    if (h.owner === colony && h.district) {
      counts[h.district] += 1;
    }
  }
  return counts;
}

function buildColonySnapshot(
  state: GameState,
  colony: ColonyId
): PlaytestColonyTurnSnapshot {
  const isPlayer = colony === 'player';
  const resources = isPlayer ? state.resources : state.rival.resources;
  const traits = isPlayer ? state.playerTraits : state.rival.traits;
  const mold = isPlayer ? state.playerMold : state.rival.mold;
  const income = calculateTurnIncomeForColony(
    state.hexes,
    colony,
    traits,
    mold,
    state.yeastCells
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
    districts: countDistrictsByType(state, colony),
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

/**
 * Diff two consecutive GameState snapshots to emit structured playtest events
 * for both player actions, rival animation steps, drought, and the bacteria phase.
 */
export function diffGameStatesForEvents(
  before: GameState,
  after: GameState,
  options: {
    turn: number;
    actorSide?: ColonyId | 'bacteria';
    msSinceTurnStart?: number;
    decision?: RivalActionDecisionRecord;
  }
): PlaytestEvent[] {
  if (before === after) return [];
  const events: PlaytestEvent[] = [];
  const { turn, actorSide, msSinceTurnStart, decision } = options;

  const spentFor = (side: ColonyId): { sugar: number; moisture: number; spores: number } => {
    const bRes = side === 'player' ? before.resources : before.rival.resources;
    const aRes = side === 'player' ? after.resources : after.rival.resources;
    return {
      sugar: Math.max(0, bRes.sugar - aRes.sugar),
      moisture: Math.max(0, bRes.moisture - aRes.moisture),
      spores: Math.max(0, bRes.spores - aRes.spores),
    };
  };
  const zeroSpent = { sugar: 0, moisture: 0, spores: 0 };

  const aiReasoning: PlaytestAiReasoning | undefined = decision
    ? {
        chosen: {
          kind: decision.chosen.kind,
          tieKey: decision.chosen.tieKey,
          score: decision.chosen.score,
          sugarCost: decision.chosen.sugarCost,
        },
        top5: decision.considered.slice(0, 5),
      }
    : undefined;

  let attachedReasoning = false;
  const attachReasoningOnce = (): PlaytestAiReasoning | undefined => {
    if (aiReasoning && !attachedReasoning) {
      attachedReasoning = true;
      return aiReasoning;
    }
    return undefined;
  };

  let primaryActionEmitted = false;
  const eatenSet = new Set(after.lastTurnEffects?.eatenHexKeys ?? []);

  // 1. Hex ownership, etching, and district changes
  for (const [key, afterHex] of after.hexes.entries()) {
    const beforeHex = before.hexes.get(key);
    if (!beforeHex) continue;

    if (beforeHex.owner !== afterHex.owner) {
      if (beforeHex.owner === null && afterHex.owner !== null) {
        const side = afterHex.owner;
        const wasEtched =
          (beforeHex.terrain === 'crust' && afterHex.terrain === 'crumb') ||
          Boolean(afterHex.etchedFromCrust && !beforeHex.etchedFromCrust);
        events.push({
          turn,
          side,
          type: wasEtched ? 'etch' : 'claim',
          key,
          terrain: beforeHex.terrain,
          detail: wasEtched ? 'crust->crumb' : undefined,
          resourcesSpent: spentFor(side),
          ...(side === 'player' && msSinceTurnStart !== undefined
            ? { msSinceTurnStart }
            : {}),
          ...(side === 'rival' ? { aiReasoning: attachReasoningOnce() } : {}),
        });
        primaryActionEmitted = true;
      } else if (beforeHex.owner !== null && afterHex.owner !== null) {
        const attacker = afterHex.owner;
        const defender = beforeHex.owner;
        const yeastHelped = isHexLeechedByEnemy(
          before.yeastCells,
          defender,
          beforeHex
        );
        const overextensionHelped = isColonyOverextended(
          before.hexes,
          defender
        );
        events.push({
          turn,
          side: attacker,
          type: 'conquer',
          key,
          terrain: afterHex.terrain,
          detail: beforeHex.isCapital ? 'capital' : undefined,
          resourcesSpent: spentFor(attacker),
          ...(attacker === 'player' && msSinceTurnStart !== undefined
            ? { msSinceTurnStart }
            : {}),
          marginReductions: {
            yeast: yeastHelped,
            overextension: overextensionHelped,
          },
          ...(attacker === 'rival'
            ? { aiReasoning: attachReasoningOnce() }
            : {}),
        });
        primaryActionEmitted = true;
      } else if (beforeHex.owner !== null && afterHex.owner === null) {
        const lostSide = beforeHex.owner;
        const isDroughtLoss =
          (lostSide === 'player' &&
            after.lastDroughtLostKey === key &&
            after.lastDroughtLostKey !== before.lastDroughtLostKey) ||
          (lostSide === 'rival' &&
            after.rival.lastDroughtLostKey === key &&
            after.rival.lastDroughtLostKey !== before.rival.lastDroughtLostKey);
        const lostByBacteria =
          !isDroughtLoss &&
          (eatenSet.has(key) ||
            (lostSide === 'player' &&
              after.playerHexesLostToBacteria >
                before.playerHexesLostToBacteria) ||
            (lostSide === 'rival' &&
              after.rival.hexesLostToBacteria >
                before.rival.hexesLostToBacteria));
        events.push({
          turn,
          side: lostSide,
          type: 'hex_lost',
          key,
          terrain: beforeHex.terrain,
          detail: lostByBacteria ? 'bacteria' : 'drought',
          resourcesSpent: zeroSpent,
        });
      }
    }

    if (
      beforeHex.district !== afterHex.district &&
      afterHex.district !== null &&
      afterHex.owner !== null
    ) {
      const side = afterHex.owner;
      events.push({
        turn,
        side,
        type: 'district',
        key,
        terrain: afterHex.terrain,
        detail: afterHex.district,
        resourcesSpent: spentFor(side),
        ...(side === 'player' && msSinceTurnStart !== undefined
          ? { msSinceTurnStart }
          : {}),
        ...(side === 'rival' ? { aiReasoning: attachReasoningOnce() } : {}),
      });
      primaryActionEmitted = true;
    }
  }

  // 2. Traits bought
  const beforePlayerTraits = new Set(before.playerTraits);
  for (const t of after.playerTraits) {
    if (!beforePlayerTraits.has(t)) {
      events.push({
        turn,
        side: 'player',
        type: 'trait',
        detail: t,
        resourcesSpent: spentFor('player'),
        ...(msSinceTurnStart !== undefined ? { msSinceTurnStart } : {}),
      });
      primaryActionEmitted = true;
    }
  }
  const beforeRivalTraits = new Set(before.rival.traits);
  for (const t of after.rival.traits) {
    if (!beforeRivalTraits.has(t)) {
      events.push({
        turn,
        side: 'rival',
        type: 'trait',
        detail: t,
        resourcesSpent: spentFor('rival'),
        aiReasoning: attachReasoningOnce(),
      });
      primaryActionEmitted = true;
    }
  }

  // 3. Yeast spread
  const beforeYeastIds = new Set(before.yeastCells.map((y) => y.id));
  for (const y of after.yeastCells) {
    if (!beforeYeastIds.has(y.id)) {
      const tile = after.hexes.get(y.key);
      events.push({
        turn,
        side: y.owner,
        type: 'yeast',
        key: y.key,
        terrain: tile?.terrain,
        resourcesSpent: spentFor(y.owner),
        ...(y.owner === 'player' && msSinceTurnStart !== undefined
          ? { msSinceTurnStart }
          : {}),
        ...(y.owner === 'rival' ? { aiReasoning: attachReasoningOnce() } : {}),
      });
      primaryActionEmitted = true;
    }
  }

  // 4. Bacteria attacks, kills, wakes, destroys, spawns
  const beforeSwarmsById = new Map(before.swarms.map((s) => [s.id, s]));
  const afterSwarmsById = new Map(after.swarms.map((s) => [s.id, s]));
  const beforeNestsById = new Map(before.nests.map((n) => [n.id, n]));
  const afterNestsById = new Map(after.nests.map((n) => [n.id, n]));

  let attackTargetKey: string | undefined;
  let attackDetail: string | undefined;

  for (const [id, bs] of beforeSwarmsById.entries()) {
    const as = afterSwarmsById.get(id);
    if (!as || as.hp < bs.hp) {
      attackTargetKey = bs.key;
      attackDetail = 'swarm';
      break;
    }
  }
  if (!attackTargetKey) {
    for (const [id, bn] of beforeNestsById.entries()) {
      const an = afterNestsById.get(id);
      if (!an || an.hp < bn.hp) {
        attackTargetKey = bn.key;
        attackDetail = 'nest';
        break;
      }
    }
  }

  // Active direct attack by player or rival
  if (
    !primaryActionEmitted &&
    (actorSide === 'player' || actorSide === 'rival') &&
    (attackTargetKey || decision?.chosen.kind === 'attack')
  ) {
    const targetKey =
      attackTargetKey ??
      (decision?.chosen.tieKey.startsWith('attack:')
        ? decision.chosen.tieKey.slice('attack:'.length)
        : undefined);
    const tile = targetKey ? after.hexes.get(targetKey) : undefined;
    events.push({
      turn,
      side: actorSide,
      type: 'attack',
      key: targetKey,
      terrain: tile?.terrain,
      detail: attackDetail,
      resourcesSpent: spentFor(actorSide),
      ...(actorSide === 'player' && msSinceTurnStart !== undefined
        ? { msSinceTurnStart }
        : {}),
      ...(actorSide === 'rival' ? { aiReasoning: attachReasoningOnce() } : {}),
    });
  }

  // Swarms killed
  for (const [id, bs] of beforeSwarmsById.entries()) {
    if (!afterSwarmsById.has(id)) {
      const tile = after.hexes.get(bs.key);
      events.push({
        turn,
        side: actorSide ?? 'bacteria',
        type: 'swarm_killed',
        key: bs.key,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
    }
  }

  // Swarms spawned
  for (const [id, as] of afterSwarmsById.entries()) {
    if (!beforeSwarmsById.has(id)) {
      const tile = after.hexes.get(as.key);
      events.push({
        turn,
        side: 'bacteria',
        type: 'swarm_spawned',
        key: as.key,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
    }
  }

  // Nests woken
  for (const [id, an] of afterNestsById.entries()) {
    const bn = beforeNestsById.get(id);
    if (bn && !bn.awake && an.awake) {
      const tile = after.hexes.get(an.key);
      events.push({
        turn,
        side: 'bacteria',
        type: 'nest_woke',
        key: an.key,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
    }
  }

  // Nests destroyed
  for (const [id, bn] of beforeNestsById.entries()) {
    if (!afterNestsById.has(id)) {
      const tile = after.hexes.get(bn.key);
      events.push({
        turn,
        side: actorSide ?? 'bacteria',
        type: 'nest_destroyed',
        key: bn.key,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
    }
  }

  return events;
}

export function startPlaytestGame(
  state: GameState,
  tutorialEnabled: boolean
): string | null {
  const consent = getPlaytestConsent();
  if (!consent.accepted || !consent.testerCode) return null;

  const gameId = `g-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const writeKey = generateWriteKey();

  const record: PlaytestGameRecord = {
    schema: PLAYTEST_SCHEMA,
    gameId,
    testerCode: consent.testerCode,
    startedAt: new Date().toISOString(),
    buildVersion: BUILD_VERSION_SHORT,
    map: state.mapType,
    playerMold: state.playerMold,
    rivalMold: state.rival.mold,
    difficulty: state.difficulty,
    seed: state.seed,
    tutorialEnabled,
    configSnapshot: buildPlaytestConfigSnapshot(),
    initialMap: buildPlaytestInitialMap(state),
    turns: [],
    events: [],
    friction: createEmptyFriction(),
    finished: false,
  };

  const games = loadStoredGames();
  games.push({
    gameId,
    writeKey,
    localRevision: 1,
    syncedRevision: 0,
    lastSavedAt: null,
    record,
  });
  persistStoredGames(games);
  return gameId;
}

function mutateGame(
  gameId: string | null,
  mutator: (record: PlaytestGameRecord) => void
): StoredPlaytestGameWrapper | null {
  if (!gameId || !hasPlaytestConsent()) return null;
  const games = loadStoredGames();
  const wrapper = games.find((g) => g.gameId === gameId);
  if (!wrapper) return null;
  mutator(wrapper.record);
  wrapper.localRevision += 1;
  persistStoredGames(games);
  return wrapper;
}

export function appendPlaytestEvents(
  gameId: string | null,
  events: readonly PlaytestEvent[]
): void {
  if (!events.length) return;
  mutateGame(gameId, (rec) => {
    rec.events.push(...events);
  });
}

export function recordPlaytestTurn(
  gameId: string | null,
  stateAfterTurn: GameState,
  completedTurn: number,
  playerTurnSeconds: number
): void {
  mutateGame(gameId, (rec) => {
    const hexKeysOrder = rec.initialMap.hexKeys;
    const districts: Array<[string, DistrictType]> = [];
    for (const key of hexKeysOrder) {
      const h = stateAfterTurn.hexes.get(key);
      if (h && h.district) {
        districts.push([key, h.district]);
      }
    }
    const yeast: Array<[string, ColonyId, number]> =
      stateAfterTurn.yeastCells.map((c) => [c.key, c.owner, c.turnsLeft]);

    const snapshot: PlaytestTurnSnapshot = {
      turn: completedTurn,
      seconds: Math.max(0, Math.round(playerTurnSeconds * 10) / 10),
      owners: encodeOwnersString(stateAfterTurn.hexes, hexKeysOrder),
      districts,
      yeast,
      player: buildColonySnapshot(stateAfterTurn, 'player'),
      rival: buildColonySnapshot(stateAfterTurn, 'rival'),
    };

    const existingIdx = rec.turns.findIndex((t) => t.turn === completedTurn);
    if (existingIdx !== -1) {
      rec.turns[existingIdx] = snapshot;
    } else {
      rec.turns.push(snapshot);
    }
  });
}

export function recordPlaytestNotice(
  gameId: string | null,
  message: string
): void {
  const key = message.trim().slice(0, 80);
  if (!key) return;
  mutateGame(gameId, (rec) => {
    rec.friction.noticeCounts[key] = (rec.friction.noticeCounts[key] ?? 0) + 1;
  });
}

export function recordPlaytestFieldGuideTab(
  gameId: string | null,
  tabId: string
): void {
  mutateGame(gameId, (rec) => {
    rec.friction.fieldGuideOpensByTab[tabId] =
      (rec.friction.fieldGuideOpensByTab[tabId] ?? 0) + 1;
  });
}

export function recordPlaytestTutorialTip(
  gameId: string | null,
  tipId: number,
  shownAtIso: string,
  durationSec: number
): void {
  mutateGame(gameId, (rec) => {
    rec.friction.tutorialTips.push({
      tipId,
      shownAt: shownAtIso,
      durationSec: Math.max(0, Math.round(durationSec * 10) / 10),
    });
  });
}

export function recordPlaytestLongPause(
  gameId: string | null,
  turn: number,
  durationSec: number
): void {
  mutateGame(gameId, (rec) => {
    rec.friction.longPauses.push({
      turn,
      durationSec: Math.round(durationSec * 10) / 10,
      endedAt: new Date().toISOString(),
    });
  });
}

function computeTotalMinutes(startedAt: string, endedAt: string): number {
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.max(0, Math.round(((endMs - startMs) / 60000) * 100) / 100);
}

export function finalizePlaytestGame(
  gameId: string | null,
  state: GameState
): boolean {
  if (!state.isGameOver) return false;
  const wrapper = mutateGame(gameId, (rec) => {
    const endedAt = new Date().toISOString();
    rec.finished = true;
    rec.winner = state.winner ?? 'draw';
    rec.reason = state.gameOverReason ?? 'ended';
    rec.endTurn = state.turn;
    rec.endedAt = endedAt;
    rec.finalHexes = {
      player: countColonyHexes(state.hexes, 'player'),
      rival: countColonyHexes(state.hexes, 'rival'),
    };
    rec.finalSpores = {
      player: state.resources.spores,
      rival: state.rival.resources.spores,
    };
    rec.totalMinutes = computeTotalMinutes(rec.startedAt, endedAt);
  });
  return wrapper !== null;
}

export function abandonPlaytestGame(
  gameId: string | null,
  state: GameState
): boolean {
  const wrapper = mutateGame(gameId, (rec) => {
    if (rec.finished) return;
    const endedAt = new Date().toISOString();
    rec.finished = false;
    rec.reason = 'abandoned';
    rec.endTurn = state.turn;
    rec.endedAt = endedAt;
    rec.finalHexes = {
      player: countColonyHexes(state.hexes, 'player'),
      rival: countColonyHexes(state.hexes, 'rival'),
    };
    rec.finalSpores = {
      player: state.resources.spores,
      rival: state.rival.resources.spores,
    };
    rec.totalMinutes = computeTotalMinutes(rec.startedAt, endedAt);
  });
  return wrapper !== null;
}

export function savePlaytestSurveyResponse(
  gameId: string | null,
  survey: PlaytestSurveyResponse
): boolean {
  const wrapper = mutateGame(gameId, (rec) => {
    rec.survey = survey;
  });
  return wrapper !== null;
}

/**
 * Serializes a playtest game record + tutorial guide + device + configSnapshot
 * into a JSON string strictly under MAX_PLAYTEST_JSON_CHARS (900,000 chars).
 * Drops AI reasoning first if over the limit.
 */
export function serializePlaytestPayloadJson(
  record: PlaytestGameRecord
): string {
  const envelope = {
    ...record,
    tutorialGuide: getPlaytestGuideMetrics(),
    device: getPlaytestDeviceInfo(),
    configSnapshot: record.configSnapshot,
  };

  let json = JSON.stringify(envelope);
  if (json.length <= MAX_PLAYTEST_JSON_CHARS) {
    return json;
  }

  // First trim: drop AI reasoning from events
  const withoutAi = {
    ...envelope,
    events: envelope.events.map(({ aiReasoning: _drop, ...rest }) => rest),
    _trimmed: ['aiReasoning'],
  };
  json = JSON.stringify(withoutAi);
  if (json.length <= MAX_PLAYTEST_JSON_CHARS) {
    return json;
  }

  // Safety fallback if a very long match still exceeds 900k chars
  const compact = {
    ...withoutAi,
    events: withoutAi.events.slice(-1500),
    _trimmed: ['aiReasoning', 'oldestEvents'],
  };
  json = JSON.stringify(compact);
  return json.slice(0, MAX_PLAYTEST_JSON_CHARS);
}

const activeSyncPromises = new Map<string, Promise<boolean>>();

export async function syncPlaytestGameToFirestore(
  gameId: string | null
): Promise<boolean> {
  if (!gameId || !hasPlaytestConsent()) return false;

  const existing = activeSyncPromises.get(gameId);
  if (existing) {
    await existing;
  }

  const run = async (): Promise<boolean> => {
    const games = loadStoredGames();
    const wrapper = games.find((g) => g.gameId === gameId);
    if (!wrapper) return false;

    const targetRevision = wrapper.localRevision;
    const { record, writeKey } = wrapper;
    const safeTester = record.testerCode.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    const safeGameId = record.gameId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const docId = `${safeTester}_${safeGameId}`;
    const path = `${PLAYTEST_COLLECTION}/${docId}`;
    const docRef = doc(db, PLAYTEST_COLLECTION, docId);

    const payloadJson = serializePlaytestPayloadJson(record);
    const isEnded = Boolean(record.finished || record.reason === 'abandoned');

    const docPayload = {
      schema: PLAYTEST_SCHEMA,
      testerCode: safeTester,
      gameId: safeGameId,
      writeKey,
      updatedAt: serverTimestamp(),
      finished: isEnded,
      version: (record.buildVersion || BUILD_VERSION_SHORT).slice(0, 64),
      json: payloadJson,
    };

    try {
      await setDoc(docRef, docPayload);
      const latestGames = loadStoredGames();
      const latestWrapper = latestGames.find((g) => g.gameId === gameId);
      if (latestWrapper) {
        latestWrapper.syncedRevision = Math.max(
          latestWrapper.syncedRevision,
          targetRevision
        );
        latestWrapper.lastSavedAt = new Date().toISOString();
        persistStoredGames(latestGames);
      }
      return true;
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, path);
      } catch {
        // structured log emitted; keep pending for retry
      }
      return false;
    }
  };

  const promise = run();
  activeSyncPromises.set(gameId, promise);
  try {
    return await promise;
  } finally {
    if (activeSyncPromises.get(gameId) === promise) {
      activeSyncPromises.delete(gameId);
    }
  }
}

export async function retryPendingPlaytestSaves(): Promise<{
  savedCount: number;
  failedCount: number;
}> {
  if (!hasPlaytestConsent()) {
    return { savedCount: 0, failedCount: 0 };
  }
  const games = loadStoredGames();
  const pending = games.filter((g) => g.syncedRevision < g.localRevision);
  let savedCount = 0;
  let failedCount = 0;
  for (const item of pending) {
    const ok = await syncPlaytestGameToFirestore(item.gameId);
    if (ok) savedCount += 1;
    else failedCount += 1;
  }
  return { savedCount, failedCount };
}

export function getPlaytestSaveStatus(): {
  savedCount: number;
  totalCount: number;
  pendingCount: number;
} {
  const games = loadStoredGames();
  const totalCount = games.length;
  const savedCount = games.filter(
    (g) => g.syncedRevision > 0 && g.syncedRevision >= g.localRevision
  ).length;
  const pendingCount = games.filter(
    (g) => g.syncedRevision < g.localRevision
  ).length;
  return { savedCount, totalCount, pendingCount };
}

export function downloadTesterBackupJson(): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const consent = getPlaytestConsent();
  const games = loadStoredGames().map((w) => ({
    ...w.record,
    synced: w.syncedRevision >= w.localRevision,
    lastSavedAt: w.lastSavedAt,
  }));
  const backup = {
    schema: PLAYTEST_SCHEMA,
    exportedAt: new Date().toISOString(),
    testerCode: consent.testerCode,
    device: getPlaytestDeviceInfo(),
    tutorialGuide: getPlaytestGuideMetrics(),
    games,
  };
  const blob = new Blob([JSON.stringify(backup, null, 1)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `moldcity-tester-${consent.testerCode || 'backup'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function deleteLocalPlaytestData(): void {
  memConsent = { accepted: false, testerCode: '', acceptedAt: null };
  memGames = [];
  memGuideMetrics = createEmptyGuideMetrics();
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(CONSENT_STORAGE_KEY);
      storage.removeItem(GAMES_STORAGE_KEY);
      storage.removeItem(GUIDE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export interface AdminExportDocument {
  docId: string;
  schema: string;
  testerCode: string;
  gameId: string;
  finished: boolean;
  version: string;
  updatedAt: string | null;
  data: unknown;
}

export async function fetchAllPlaytestGamesForAdmin(): Promise<
  AdminExportDocument[]
> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first.');
  }
  const path = PLAYTEST_COLLECTION;
  try {
    const snap = await getDocs(collection(db, path));
    const results: AdminExportDocument[] = [];
    snap.forEach((docSnap) => {
      const raw = docSnap.data() as Record<string, unknown>;
      let parsedData: unknown = null;
      if (typeof raw.json === 'string') {
        try {
          parsedData = JSON.parse(raw.json);
        } catch {
          parsedData = { _rawJsonParseError: true, raw: raw.json };
        }
      }
      const ts = raw.updatedAt as { toDate?: () => Date } | undefined;
      results.push({
        docId: docSnap.id,
        schema: String(raw.schema ?? ''),
        testerCode: String(raw.testerCode ?? ''),
        gameId: String(raw.gameId ?? ''),
        finished: Boolean(raw.finished),
        version: String(raw.version ?? ''),
        updatedAt:
          ts && typeof ts.toDate === 'function' ? ts.toDate().toISOString() : null,
        data: parsedData,
      });
    });
    results.sort((a, b) =>
      (a.updatedAt ?? '') < (b.updatedAt ?? '') ? 1 : -1
    );
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function triggerAdminExportDownload(
  docs: readonly AdminExportDocument[]
): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const dateStr = new Date().toISOString().slice(0, 10);
  const payload = {
    schema: PLAYTEST_SCHEMA,
    exportedAt: new Date().toISOString(),
    gameCount: docs.length,
    games: docs.map((d) => d.data),
    documents: docs,
  };
  const blob = new Blob([JSON.stringify(payload, null, 1)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `moldcity-playtest-export-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
