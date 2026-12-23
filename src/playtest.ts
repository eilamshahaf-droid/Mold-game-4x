import {
  CONFIG,
  ColonyId,
  ColonyMutations,
  DifficultyId,
  DistrictType,
  EnzymeId,
  GameState,
  HexTile,
  MUTATION_PATH_ORDER,
  MapTypeId,
  MoldId,
  MutationPath,
  TerrainType,
  TraitId,
  TraitPath,
  TraitTier,
  YeastStrain,
  calculateTurnIncomeForColony,
  countColonyHexes,
  countColonyYeastCells,
  countColonyYeastCellsByStrain,
  getAttackerPressure,
  getColonyEnzymes,
  getColonyMutations,
  getColonyPathsOwned,
  getColonyScoreBreakdown,
  getHexWornLevel,
  getMutationCost,
  getOppositeTier2Trait,
  getTraitCurrentCost,
  hexDistance,
  isColonyOverextended,
  isHexExemptFromWorn,
  isHexLeechedByEnemy,
  isTraitHalfPrice,
  isYeastBlocked,
} from './rules';
import type {
  RivalActionDecisionRecord,
  RivalCandidateDecisionSummary,
} from './ai';
import {
  collection,
  doc,
  getDocsFromServer,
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
const TUTORIAL_COMPLETED_KEY = 'mold_city_tutorial_completed_v1';
const ONBOARDING_CARDS_SEEN_KEY = 'mold_city_onboarding_cards_v1';
const END_TURN_NUDGE_DISABLED_KEY = 'mold_city_hide_end_turn_nudge_v1';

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
  enzymes?: EnzymeId[];
  mutations?: ColonyMutations;
  yeastAlive: number;
  yeastByStrain: {
    leech: number;
    dry: number;
    biofilm?: number;
  };
  yeastUpkeepPaid: number;
  yeastStarved: number;
  droughtTurn: boolean;
  score: number;
  overextended: boolean;
  hexesConquered: number;
  hexesLostToConquest: number;
  hexesLostToBacteria: number;
}

export interface PlaytestTurnSnapshot {
  turn: number;
  seconds: number;
  rivalSugarMult: number;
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
  | 'trait_bought'
  | 'trait_locked'
  | 'enzyme_bought'
  | 'mutation_bought'
  | 'ferment'
  | 'yeast'
  | 'yeast_placed'
  | 'yeast_attacked'
  | 'yeast_killed'
  | 'yeast_starved'
  | 'yeast_expired'
  | 'yeast_blocked'
  | 'biofilm_placed'
  | 'biofilm_broken'
  | 'conquest_blocked'
  | 'attack'
  | 'hex_lost'
  | 'etch'
  | 'nest_woke'
  | 'nest_destroyed'
  | 'swarm_killed'
  | 'swarm_spawned'
  | 'test_ended'
  | 'survey_completed';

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
  colony?: ColonyId;
  type: PlaytestEventType;
  key?: string;
  terrain?: TerrainType;
  detail?: string;
  trait?: TraitId;
  enzyme?: EnzymeId;
  path?: TraitPath | MutationPath;
  tier?: TraitTier;
  level?: number;
  costPaid?: number;
  halfPrice?: boolean;
  because?: TraitId;
  sugarSpent?: number;
  sporesGained?: number;
  strain?: YeastStrain;
  by?: 'player' | 'rival' | 'brush' | 'conquest';
  how?: 'attack' | 'brush' | 'starved' | 'conquest';
  damage?: number;
  hpLeft?: number;
  reason?: string;
  support?: number;
  needed?: number;
  settling?: boolean;
  worn?: number;
  pressureValue?: number;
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

export type SurveyKnewHowToWin = 'yes' | 'partly' | 'no';
export type SurveyTutorialLength = 'too_long' | 'about_right' | 'too_short';
export type SurveyClarityTopic =
  | 'claiming'
  | 'conquering'
  | 'buildings'
  | 'evolution'
  | 'enzymes'
  | 'yeast';

export interface PlaytestSurveyResponse {
  // v1 fields (kept so older records still parse)
  fun?: number;
  rivalDifficulty?: SurveyRivalDifficulty;
  confusing?: string;
  wouldChange?: string;
  playAgain?: boolean;
  // v2 (paid playtest) fields
  version?: 2;
  endedBy?: 'game_over' | 'end_test';
  enjoy?: number; // 1-7
  playAgainLikelihood?: number; // 1-7
  knewHowToWin?: SurveyKnewHowToWin;
  howToWinText?: string;
  clarity?: Partial<Record<SurveyClarityTopic, number | 'not_noticed'>>; // 1-5
  stuckMoment?: string;
  discovered?: string;
  rivalFair?: number; // 1-5
  unfairText?: string;
  tutorialLength?: SurveyTutorialLength;
  tutorialNotes?: string;
  bestMoment?: string;
  worstMoment?: string;
  looks?: number; // 1-5
  anythingElse?: string;
  answeredCount?: number;
  /** Only on a survey that was never finished: the question (from 1) the tester was on. */
  unfinishedAt?: number;
  skipped: boolean;
  submittedAt: string;
}

export interface PlaytestTutorialStepLog {
  stepId: string;
  startedAt: string;
  completedAt: string | null;
  seconds: number | null;
  wrongTaps: number;
  completed: boolean;
  autoHelped: boolean;
  skippedStep: boolean;
}

export interface PlaytestEndTurnNudgeLog {
  turn: number;
  claimableHexes: number;
  sugar: number;
  choice: 'keep' | 'end' | 'dont_remind';
}

export type PlaytestGameStatus = 'in_progress' | 'finished' | 'abandoned';

export interface PlaytestGameRecord {
  schema: typeof PLAYTEST_SCHEMA;
  gameId: string;
  testerCode: string;
  startedAt: string;
  lastActiveAt: string;
  status: PlaytestGameStatus;
  buildVersion: string;
  map: MapTypeId;
  playerMold: MoldId;
  rivalMold: MoldId;
  difficulty: DifficultyId;
  seed: number;
  tutorialEnabled: boolean;
  firstGame: boolean;
  tutorialSkipped: boolean;
  tutorialSteps: PlaytestTutorialStepLog[];
  endTurnNudges: PlaytestEndTurnNudgeLog[];
  raceBarTaps: number;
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
  scoreBreakdown?: {
    player: { spores: number; land: number; total: number };
    rival: { spores: number; land: number; total: number };
  };
  pathsOwned?: {
    player: Record<TraitPath, TraitId[]>;
    rival: Record<TraitPath, TraitId[]>;
  };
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
let memTutorialCompleted = false;
let memOnboardingCardsSeen = false;
let memEndTurnNudgeDisabled = false;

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
  const enzymes = getColonyEnzymes(state, colony);
  const mutations = getColonyMutations(state, colony);
  const mold = isPlayer ? state.playerMold : state.rival.mold;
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

  const yeastMetrics = isPlayer
    ? state.playerYeastTurnMetrics
    : state.rivalYeastTurnMetrics;
  const scoreBd = getColonyScoreBreakdown(state, colony);

  return {
    hexes: scoreBd.hexes,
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
    enzymes: [...enzymes],
    mutations: { ...mutations },
    yeastAlive: countColonyYeastCells(state.yeastCells, colony),
    yeastByStrain: countColonyYeastCellsByStrain(state.yeastCells, colony),
    yeastUpkeepPaid: yeastMetrics?.upkeepPaid ?? 0,
    yeastStarved: yeastMetrics?.starvedCount ?? 0,
    droughtTurn: isPlayer ? state.isDrought : state.rival.isDrought,
    score: scoreBd.total,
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
        const attackerTraits =
          attacker === 'player' ? before.playerTraits : before.rival.traits;
        const defenderTraits =
          defender === 'player' ? before.playerTraits : before.rival.traits;
        const pressureValue = getAttackerPressure(
          before.hexes,
          attacker,
          beforeHex,
          before.difficulty,
          attackerTraits,
          defenderTraits
        ).pressure;
        const worn = isHexExemptFromWorn(before, beforeHex)
          ? 0
          : getHexWornLevel(beforeHex, turn);
        events.push({
          turn,
          side: attacker,
          type: 'conquer',
          key,
          terrain: afterHex.terrain,
          detail: beforeHex.isCapital ? 'capital' : undefined,
          worn,
          pressureValue,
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
      } else if (
        beforeHex.owner !== null &&
        afterHex.owner === beforeHex.owner &&
        afterHex.damagedBy &&
        (beforeHex.damagedBy !== afterHex.damagedBy ||
          beforeHex.damagedTurn !== afterHex.damagedTurn)
      ) {
        const attacker = afterHex.damagedBy;
        const worn = isHexExemptFromWorn(before, beforeHex)
          ? 0
          : getHexWornLevel(beforeHex, turn);
        events.push({
          turn,
          side: attacker,
          type: 'conquer',
          key,
          terrain: afterHex.terrain,
          detail: 'damaged',
          worn,
          resourcesSpent: spentFor(attacker),
          ...(attacker === 'player' && msSinceTurnStart !== undefined
            ? { msSinceTurnStart }
            : {}),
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

  // 2. Traits bought (plus tier-2 mutual-exclusion lock events)
  const beforePlayerTraits = new Set(before.playerTraits);
  for (const t of after.playerTraits) {
    if (!beforePlayerTraits.has(t)) {
      const def = CONFIG.traits[t];
      const halfPrice = isTraitHalfPrice(before, 'player', t);
      const spent = spentFor('player');
      const costPaid =
        spent.spores > 0 ? spent.spores : getTraitCurrentCost(before, 'player', t);
      events.push({
        turn,
        side: 'player',
        type: 'trait_bought',
        trait: t,
        path: def.path,
        tier: def.tier,
        costPaid,
        halfPrice,
        detail: t,
        resourcesSpent: spent,
        ...(msSinceTurnStart !== undefined ? { msSinceTurnStart } : {}),
      });
      if (def.tier === 2) {
        const lockedTrait = getOppositeTier2Trait(t);
        if (lockedTrait) {
          events.push({
            turn,
            side: 'player',
            type: 'trait_locked',
            trait: lockedTrait,
            because: t,
            path: def.path,
            tier: 2,
            detail: `${lockedTrait} locked by ${t}`,
            resourcesSpent: zeroSpent,
          });
        }
      }
      primaryActionEmitted = true;
    }
  }
  const beforeRivalTraits = new Set(before.rival.traits);
  for (const t of after.rival.traits) {
    if (!beforeRivalTraits.has(t)) {
      const def = CONFIG.traits[t];
      const halfPrice = isTraitHalfPrice(before, 'rival', t);
      const spent = spentFor('rival');
      const costPaid =
        spent.spores > 0 ? spent.spores : getTraitCurrentCost(before, 'rival', t);
      events.push({
        turn,
        side: 'rival',
        type: 'trait_bought',
        trait: t,
        path: def.path,
        tier: def.tier,
        costPaid,
        halfPrice,
        detail: t,
        resourcesSpent: spent,
        aiReasoning: attachReasoningOnce(),
      });
      if (def.tier === 2) {
        const lockedTrait = getOppositeTier2Trait(t);
        if (lockedTrait) {
          events.push({
            turn,
            side: 'rival',
            type: 'trait_locked',
            trait: lockedTrait,
            because: t,
            path: def.path,
            tier: 2,
            detail: `${lockedTrait} locked by ${t}`,
            resourcesSpent: zeroSpent,
          });
        }
      }
      primaryActionEmitted = true;
    }
  }

  // 2a. Enzymes bought (Core)
  const beforePlayerEnzymes = new Set(getColonyEnzymes(before, 'player'));
  for (const enz of getColonyEnzymes(after, 'player')) {
    if (!beforePlayerEnzymes.has(enz)) {
      const spent = spentFor('player');
      events.push({
        turn,
        side: 'player',
        colony: 'player',
        type: 'enzyme_bought',
        enzyme: enz,
        detail: enz,
        costPaid: spent.spores > 0 ? spent.spores : CONFIG.enzymeCost,
        resourcesSpent: spent,
        ...(msSinceTurnStart !== undefined ? { msSinceTurnStart } : {}),
      });
      primaryActionEmitted = true;
    }
  }
  const beforeRivalEnzymes = new Set(getColonyEnzymes(before, 'rival'));
  for (const enz of getColonyEnzymes(after, 'rival')) {
    if (!beforeRivalEnzymes.has(enz)) {
      const spent = spentFor('rival');
      events.push({
        turn,
        side: 'rival',
        colony: 'rival',
        type: 'enzyme_bought',
        enzyme: enz,
        detail: enz,
        costPaid: spent.spores > 0 ? spent.spores : CONFIG.enzymeCost,
        resourcesSpent: spent,
        aiReasoning: attachReasoningOnce(),
      });
      primaryActionEmitted = true;
    }
  }

  // 2a2. Mutations bought (Tier 3 repeatable)
  const beforePlayerMutations = getColonyMutations(before, 'player');
  const afterPlayerMutations = getColonyMutations(after, 'player');
  for (const mPath of MUTATION_PATH_ORDER) {
    if (afterPlayerMutations[mPath] > beforePlayerMutations[mPath]) {
      const nextLevel = afterPlayerMutations[mPath];
      const spent = spentFor('player');
      events.push({
        turn,
        side: 'player',
        colony: 'player',
        type: 'mutation_bought',
        path: mPath,
        level: nextLevel,
        detail: `${mPath}:${nextLevel}`,
        costPaid:
          spent.spores > 0
            ? spent.spores
            : getMutationCost(beforePlayerMutations[mPath]),
        resourcesSpent: spent,
        ...(msSinceTurnStart !== undefined ? { msSinceTurnStart } : {}),
      });
      primaryActionEmitted = true;
    }
  }
  const beforeRivalMutations = getColonyMutations(before, 'rival');
  const afterRivalMutations = getColonyMutations(after, 'rival');
  for (const mPath of MUTATION_PATH_ORDER) {
    if (afterRivalMutations[mPath] > beforeRivalMutations[mPath]) {
      const nextLevel = afterRivalMutations[mPath];
      const spent = spentFor('rival');
      events.push({
        turn,
        side: 'rival',
        colony: 'rival',
        type: 'mutation_bought',
        path: mPath,
        level: nextLevel,
        detail: `${mPath}:${nextLevel}`,
        costPaid:
          spent.spores > 0
            ? spent.spores
            : getMutationCost(beforeRivalMutations[mPath]),
        resourcesSpent: spent,
        aiReasoning: attachReasoningOnce(),
      });
      primaryActionEmitted = true;
    }
  }

  // 2b. Ferment action
  if (!before.playerFermentedThisTurn && after.playerFermentedThisTurn) {
    events.push({
      turn,
      side: 'player',
      type: 'ferment',
      sugarSpent: CONFIG.fermentSugarCost,
      sporesGained: CONFIG.fermentSporeGain,
      detail: `${CONFIG.fermentSugarCost}S->${CONFIG.fermentSporeGain}Sp`,
      resourcesSpent: {
        sugar: CONFIG.fermentSugarCost,
        moisture: 0,
        spores: 0,
      },
      ...(msSinceTurnStart !== undefined ? { msSinceTurnStart } : {}),
    });
    primaryActionEmitted = true;
  }
  if (!before.rival.fermentedThisTurn && after.rival.fermentedThisTurn) {
    events.push({
      turn,
      side: 'rival',
      type: 'ferment',
      sugarSpent: CONFIG.fermentSugarCost,
      sporesGained: CONFIG.fermentSporeGain,
      detail: `${CONFIG.fermentSugarCost}S->${CONFIG.fermentSporeGain}Sp`,
      resourcesSpent: {
        sugar: CONFIG.fermentSugarCost,
        moisture: 0,
        spores: 0,
      },
      aiReasoning: attachReasoningOnce(),
    });
    primaryActionEmitted = true;
  }

  // 3. Yeast placed, blocked, expired, killed, or starved
  const beforeYeastById = new Map(before.yeastCells.map((y) => [y.id, y]));
  const afterYeastById = new Map(after.yeastCells.map((y) => [y.id, y]));
  let placedNewYeast = false;

  for (const y of after.yeastCells) {
    if (!beforeYeastById.has(y.id)) {
      placedNewYeast = true;
      const tile = after.hexes.get(y.key);
      const spent = spentFor(y.owner);
      const reasoning = y.owner === 'rival' ? attachReasoningOnce() : undefined;
      events.push({
        turn,
        side: y.owner,
        type: 'yeast_placed',
        key: y.key,
        strain: y.strain,
        detail: y.strain,
        terrain: tile?.terrain,
        resourcesSpent: spent,
        ...(y.owner === 'player' && msSinceTurnStart !== undefined
          ? { msSinceTurnStart }
          : {}),
        ...(reasoning ? { aiReasoning: reasoning } : {}),
      });
      if (y.strain === 'biofilm') {
        events.push({
          turn,
          side: y.owner,
          type: 'biofilm_placed',
          key: y.key,
          strain: 'biofilm',
          detail: 'biofilm',
          terrain: tile?.terrain,
          resourcesSpent: spent,
          ...(y.owner === 'player' && msSinceTurnStart !== undefined
            ? { msSinceTurnStart }
            : {}),
        });
      }
      primaryActionEmitted = true;
    }
  }

  // Emit yeast_blocked when start-of-turn ticked a blocked Leech or a new yeast immediately blocked one
  const emittedBlocked = new Set<string>();
  const blockedTickEntries =
    after.lastBlockedYeast !== before.lastBlockedYeast
      ? (after.lastBlockedYeast ?? [])
      : [];
  for (const entry of blockedTickEntries) {
    const dedup = `${entry.owner}:${entry.key}`;
    if (emittedBlocked.has(dedup)) continue;
    emittedBlocked.add(dedup);
    const tile = after.hexes.get(entry.key) ?? before.hexes.get(entry.key);
    events.push({
      turn,
      side: entry.owner,
      type: 'yeast_blocked',
      key: entry.key,
      strain: entry.strain,
      detail: 'blocked',
      terrain: tile?.terrain,
      resourcesSpent: zeroSpent,
    });
  }
  if (placedNewYeast) {
    for (const cell of after.yeastCells) {
      if (cell.strain !== 'leech') continue;
      if (!isYeastBlocked(after.yeastCells, cell)) continue;
      const prevCell = beforeYeastById.get(cell.id);
      if (prevCell && isYeastBlocked(before.yeastCells, prevCell)) continue;
      const dedup = `${cell.owner}:${cell.key}`;
      if (emittedBlocked.has(dedup)) continue;
      emittedBlocked.add(dedup);
      const tile = after.hexes.get(cell.key);
      events.push({
        turn,
        side: cell.owner,
        type: 'yeast_blocked',
        key: cell.key,
        strain: 'leech',
        detail: 'blocked',
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
    }
  }

  const expiredYeastEntries =
    after.lastExpiredYeast !== before.lastExpiredYeast
      ? (after.lastExpiredYeast ?? [])
      : [];
  const remainingExpired = [...expiredYeastEntries];

  const playerStarvedKeys =
    after.playerYeastTurnMetrics !== before.playerYeastTurnMetrics
      ? new Set(after.playerYeastTurnMetrics?.starvedKeys ?? [])
      : new Set<string>();
  const rivalStarvedKeys =
    after.rivalYeastTurnMetrics !== before.rivalYeastTurnMetrics
      ? new Set(after.rivalYeastTurnMetrics?.starvedKeys ?? [])
      : new Set<string>();
  const brushKilledKeys =
    after.lastBrushKilledYeast !== before.lastBrushKilledYeast
      ? new Set((after.lastBrushKilledYeast ?? []).map((item) => item.key))
      : new Set<string>();

  // Detect yeast damaged (but surviving) by direct attack or Brush
  for (const [id, by] of beforeYeastById.entries()) {
    const ay = afterYeastById.get(id);
    if (!ay) continue;
    if (ay.hp < by.hp) {
      const dmg = by.hp - ay.hp;
      const tile = after.hexes.get(by.key);
      if (actorSide === 'player' || actorSide === 'rival') {
        events.push({
          turn,
          side: actorSide,
          type: 'yeast_attacked',
          by: actorSide,
          key: by.key,
          damage: dmg,
          hpLeft: ay.hp,
          strain: by.strain,
          detail: `${by.strain} (${ay.hp}/${ay.maxHp} HP)`,
          terrain: tile?.terrain,
          resourcesSpent: spentFor(actorSide),
          ...(actorSide === 'player' && msSinceTurnStart !== undefined
            ? { msSinceTurnStart }
            : {}),
          ...(actorSide === 'rival' ? { aiReasoning: attachReasoningOnce() } : {}),
        });
        primaryActionEmitted = true;
      }
    }
  }

  for (const [id, by] of beforeYeastById.entries()) {
    if (afterYeastById.has(id)) continue;
    const tile = after.hexes.get(by.key);
    const beforeTile = before.hexes.get(by.key);

    // Check expiration FIRST so Biofilms expiring at end of turn aren't misclassified as rival attacks
    const expIdx = remainingExpired.findIndex(
      (e) => e.key === by.key && e.owner === by.owner && e.strain === by.strain
    );
    if (expIdx >= 0) {
      remainingExpired.splice(expIdx, 1);
      events.push({
        turn,
        side: by.owner,
        type: 'yeast_expired',
        key: by.key,
        strain: by.strain,
        detail: by.strain,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
      continue;
    }

    const wasStarved =
      (by.owner === 'player' && playerStarvedKeys.has(by.key)) ||
      (by.owner === 'rival' && rivalStarvedKeys.has(by.key));

    if (wasStarved) {
      events.push({
        turn,
        side: by.owner,
        type: 'yeast_killed',
        by: by.owner,
        key: by.key,
        how: 'starved',
        strain: by.strain,
        detail: by.strain,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
      events.push({
        turn,
        side: by.owner,
        type: 'yeast_starved',
        key: by.key,
        strain: by.strain,
        detail: by.strain,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
      if (by.strain === 'biofilm') {
        events.push({
          turn,
          side: by.owner,
          type: 'biofilm_broken',
          by: by.owner,
          how: 'starved',
          key: by.key,
          strain: 'biofilm',
          detail: 'starved',
          terrain: tile?.terrain,
          resourcesSpent: zeroSpent,
        });
      }
      continue;
    }

    if (brushKilledKeys.has(by.key)) {
      const killerSide: ColonyId = by.owner === 'player' ? 'rival' : 'player';
      events.push({
        turn,
        side: killerSide,
        type: 'yeast_killed',
        by: killerSide,
        key: by.key,
        how: 'brush',
        strain: by.strain,
        detail: by.strain,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
      if (by.strain === 'biofilm') {
        events.push({
          turn,
          side: killerSide,
          type: 'biofilm_broken',
          by: killerSide,
          how: 'brush',
          key: by.key,
          strain: 'biofilm',
          detail: 'brush',
          terrain: tile?.terrain,
          resourcesSpent: zeroSpent,
        });
      }
      continue;
    }

    const hexFlipped = beforeTile && tile && beforeTile.owner !== tile.owner;
    if (hexFlipped) {
      events.push({
        turn,
        side: tile.owner ?? (actorSide ?? 'bacteria'),
        type: 'yeast_killed',
        by: 'conquest',
        key: by.key,
        how: 'conquest',
        strain: by.strain,
        detail: by.strain,
        terrain: tile.terrain,
        resourcesSpent: zeroSpent,
      });
      if (by.strain === 'biofilm') {
        events.push({
          turn,
          side: tile.owner ?? (actorSide ?? 'bacteria'),
          type: 'biofilm_broken',
          by: 'conquest',
          how: 'conquest',
          key: by.key,
          strain: 'biofilm',
          detail: 'conquest',
          terrain: tile.terrain,
          resourcesSpent: zeroSpent,
        });
      }
      continue;
    }

    if (actorSide === 'player' || actorSide === 'rival') {
      const spent = spentFor(actorSide);
      const reasoning = actorSide === 'rival' ? attachReasoningOnce() : undefined;
      events.push({
        turn,
        side: actorSide,
        type: 'yeast_attacked',
        by: actorSide,
        key: by.key,
        damage: by.hp,
        hpLeft: 0,
        strain: by.strain,
        detail: `${by.strain} (0/${by.maxHp} HP)`,
        terrain: tile?.terrain,
        resourcesSpent: spent,
        ...(actorSide === 'player' && msSinceTurnStart !== undefined
          ? { msSinceTurnStart }
          : {}),
        ...(reasoning ? { aiReasoning: reasoning } : {}),
      });
      events.push({
        turn,
        side: actorSide,
        type: 'yeast_killed',
        by: actorSide,
        key: by.key,
        how: 'attack',
        strain: by.strain,
        detail: by.strain,
        terrain: tile?.terrain,
        resourcesSpent: zeroSpent,
      });
      if (by.strain === 'biofilm') {
        events.push({
          turn,
          side: actorSide,
          type: 'biofilm_broken',
          by: actorSide,
          how: 'attack',
          key: by.key,
          strain: 'biofilm',
          detail: 'attack',
          terrain: tile?.terrain,
          resourcesSpent: zeroSpent,
        });
      }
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

export function hasCompletedTutorialOnce(): boolean {
  if (memTutorialCompleted) return true;
  const storage = getStorage();
  if (!storage) return false;
  try {
    const val = storage.getItem(TUTORIAL_COMPLETED_KEY) === '1';
    if (val) memTutorialCompleted = true;
    return val;
  } catch {
    return false;
  }
}

export function markTutorialCompletedOnce(): void {
  memTutorialCompleted = true;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(TUTORIAL_COMPLETED_KEY, '1');
  } catch {
    // ignore
  }
}

export function hasSeenOnboardingCards(): boolean {
  if (memOnboardingCardsSeen) return true;
  const storage = getStorage();
  if (!storage) return false;
  try {
    const val = storage.getItem(ONBOARDING_CARDS_SEEN_KEY) === '1';
    if (val) memOnboardingCardsSeen = true;
    return val;
  } catch {
    return false;
  }
}

export function markOnboardingCardsSeen(): void {
  memOnboardingCardsSeen = true;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(ONBOARDING_CARDS_SEEN_KEY, '1');
  } catch {
    // ignore
  }
}

export function isEndTurnNudgeDisabled(): boolean {
  if (memEndTurnNudgeDisabled) return true;
  const storage = getStorage();
  if (!storage) return false;
  try {
    const val = storage.getItem(END_TURN_NUDGE_DISABLED_KEY) === '1';
    if (val) memEndTurnNudgeDisabled = true;
    return val;
  } catch {
    return false;
  }
}

export function setEndTurnNudgeDisabled(disabled: boolean): void {
  memEndTurnNudgeDisabled = disabled;
  const storage = getStorage();
  if (!storage) return;
  try {
    if (disabled) {
      storage.setItem(END_TURN_NUDGE_DISABLED_KEY, '1');
    } else {
      storage.removeItem(END_TURN_NUDGE_DISABLED_KEY);
    }
  } catch {
    // ignore
  }
}

export function startPlaytestGame(
  state: GameState,
  tutorialEnabled: boolean,
  firstGame = false
): string | null {
  const consent = getPlaytestConsent();
  if (!consent.accepted || !consent.testerCode) return null;

  const gameId = `g-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const writeKey = generateWriteKey();
  const nowIso = new Date().toISOString();

  const record: PlaytestGameRecord = {
    schema: PLAYTEST_SCHEMA,
    gameId,
    testerCode: consent.testerCode,
    startedAt: nowIso,
    lastActiveAt: nowIso,
    status: 'in_progress',
    buildVersion: BUILD_VERSION_SHORT,
    map: state.mapType,
    playerMold: state.playerMold,
    rivalMold: state.rival.mold,
    difficulty: state.difficulty,
    seed: state.seed,
    tutorialEnabled,
    firstGame,
    tutorialSkipped: false,
    tutorialSteps: [],
    endTurnNudges: [],
    raceBarTaps: 0,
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

/**
 * Resumes an existing unfinished playtest record matching a loaded autosave
 * (clearing any transient "abandoned" or "closed_tab" marker from a mobile tab switch),
 * or starts a fresh playtest record if no match exists.
 */
export function resumeOrStartPlaytestGame(
  state: GameState,
  tutorialEnabled: boolean,
  firstGame = false
): string | null {
  const consent = getPlaytestConsent();
  if (!consent.accepted || !consent.testerCode) return null;

  const games = loadStoredGames();
  for (let i = games.length - 1; i >= 0; i--) {
    const w = games[i];
    const r = w.record;
    if (
      !r.finished &&
      r.seed === state.seed &&
      r.playerMold === state.playerMold &&
      r.rivalMold === state.rival.mold &&
      r.map === state.mapType
    ) {
      if (r.reason === 'abandoned' || r.reason === 'closed_tab') {
        r.reason = undefined;
        r.endedAt = undefined;
      }
      r.status = 'in_progress';
      r.lastActiveAt = new Date().toISOString();
      if (!Array.isArray(r.tutorialSteps)) r.tutorialSteps = [];
      if (!Array.isArray(r.endTurnNudges)) r.endTurnNudges = [];
      if (typeof r.raceBarTaps !== 'number') r.raceBarTaps = 0;
      if (typeof r.tutorialSkipped !== 'boolean') r.tutorialSkipped = false;
      if (typeof r.firstGame !== 'boolean') r.firstGame = firstGame;
      w.localRevision += 1;
      persistStoredGames(games);
      return w.gameId;
    }
  }
  return startPlaytestGame(state, tutorialEnabled, firstGame);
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
      rivalSugarMult: stateAfterTurn.lastRivalSugarMult ?? 1,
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
    rec.lastActiveAt = new Date().toISOString();
    if (!rec.finished) {
      rec.status = 'in_progress';
      if (rec.reason === 'closed_tab') {
        rec.reason = undefined;
        rec.endedAt = undefined;
      }
    }
  });
}

export function startPlaytestTutorialStep(
  gameId: string | null,
  stepId: string
): void {
  mutateGame(gameId, (rec) => {
    if (!Array.isArray(rec.tutorialSteps)) rec.tutorialSteps = [];
    const existing = rec.tutorialSteps.find((s) => s.stepId === stepId);
    if (!existing) {
      const nowIso = new Date().toISOString();
      rec.tutorialSteps.push({
        stepId,
        startedAt: nowIso,
        completedAt: null,
        seconds: null,
        wrongTaps: 0,
        completed: false,
        autoHelped: false,
        skippedStep: false,
      });
      rec.lastActiveAt = nowIso;
    } else {
      if (typeof existing.autoHelped !== 'boolean') existing.autoHelped = false;
      if (typeof existing.skippedStep !== 'boolean') existing.skippedStep = false;
    }
  });
}

export function recordPlaytestTutorialWrongTap(
  gameId: string | null,
  stepId: string
): void {
  mutateGame(gameId, (rec) => {
    if (!Array.isArray(rec.tutorialSteps)) rec.tutorialSteps = [];
    const nowIso = new Date().toISOString();
    let entry = rec.tutorialSteps.find((s) => s.stepId === stepId);
    if (!entry) {
      entry = {
        stepId,
        startedAt: nowIso,
        completedAt: null,
        seconds: null,
        wrongTaps: 0,
        completed: false,
        autoHelped: false,
        skippedStep: false,
      };
      rec.tutorialSteps.push(entry);
    }
    if (typeof entry.autoHelped !== 'boolean') entry.autoHelped = false;
    if (typeof entry.skippedStep !== 'boolean') entry.skippedStep = false;
    entry.wrongTaps += 1;
    rec.lastActiveAt = nowIso;
  });
}

export function recordPlaytestTutorialAutoHelped(
  gameId: string | null,
  stepId: string
): void {
  mutateGame(gameId, (rec) => {
    if (!Array.isArray(rec.tutorialSteps)) rec.tutorialSteps = [];
    const nowIso = new Date().toISOString();
    let entry = rec.tutorialSteps.find((s) => s.stepId === stepId);
    if (!entry) {
      entry = {
        stepId,
        startedAt: nowIso,
        completedAt: null,
        seconds: null,
        wrongTaps: 0,
        completed: false,
        autoHelped: true,
        skippedStep: false,
      };
      rec.tutorialSteps.push(entry);
    } else {
      entry.autoHelped = true;
      if (typeof entry.skippedStep !== 'boolean') entry.skippedStep = false;
    }
    rec.lastActiveAt = nowIso;
  });
}

export function recordPlaytestTutorialStepSkipped(
  gameId: string | null,
  stepId: string
): void {
  mutateGame(gameId, (rec) => {
    if (!Array.isArray(rec.tutorialSteps)) rec.tutorialSteps = [];
    const nowIso = new Date().toISOString();
    let entry = rec.tutorialSteps.find((s) => s.stepId === stepId);
    if (!entry) {
      entry = {
        stepId,
        startedAt: nowIso,
        completedAt: nowIso,
        seconds: 0,
        wrongTaps: 0,
        completed: false,
        autoHelped: false,
        skippedStep: true,
      };
      rec.tutorialSteps.push(entry);
    } else {
      if (typeof entry.autoHelped !== 'boolean') entry.autoHelped = false;
      entry.skippedStep = true;
      if (!entry.completedAt) {
        entry.completedAt = nowIso;
        const startMs = Date.parse(entry.startedAt);
        const endMs = Date.parse(nowIso);
        entry.seconds =
          Number.isFinite(startMs) && Number.isFinite(endMs)
            ? Math.max(0, Math.round(((endMs - startMs) / 1000) * 10) / 10)
            : 0;
      }
    }
    rec.lastActiveAt = nowIso;
  });
}

export function completePlaytestTutorialStep(
  gameId: string | null,
  stepId: string
): void {
  mutateGame(gameId, (rec) => {
    if (!Array.isArray(rec.tutorialSteps)) rec.tutorialSteps = [];
    const nowIso = new Date().toISOString();
    let entry = rec.tutorialSteps.find((s) => s.stepId === stepId);
    if (!entry) {
      entry = {
        stepId,
        startedAt: nowIso,
        completedAt: nowIso,
        seconds: 0,
        wrongTaps: 0,
        completed: true,
        autoHelped: false,
        skippedStep: false,
      };
      rec.tutorialSteps.push(entry);
    } else if (!entry.completed) {
      entry.completedAt = nowIso;
      const startMs = Date.parse(entry.startedAt);
      const endMs = Date.parse(nowIso);
      entry.seconds =
        Number.isFinite(startMs) && Number.isFinite(endMs)
          ? Math.max(0, Math.round(((endMs - startMs) / 1000) * 10) / 10)
          : 0;
      entry.completed = true;
      if (typeof entry.autoHelped !== 'boolean') entry.autoHelped = false;
      if (typeof entry.skippedStep !== 'boolean') entry.skippedStep = false;
    }
    rec.lastActiveAt = nowIso;
  });
}

export function recordPlaytestTutorialSkipped(gameId: string | null): void {
  mutateGame(gameId, (rec) => {
    rec.tutorialSkipped = true;
    rec.lastActiveAt = new Date().toISOString();
  });
}

export function recordPlaytestEndTurnNudge(
  gameId: string | null,
  entry: PlaytestEndTurnNudgeLog
): void {
  mutateGame(gameId, (rec) => {
    if (!Array.isArray(rec.endTurnNudges)) rec.endTurnNudges = [];
    rec.endTurnNudges.push(entry);
    rec.lastActiveAt = new Date().toISOString();
  });
}

export function recordPlaytestRaceBarTap(gameId: string | null): void {
  mutateGame(gameId, (rec) => {
    rec.raceBarTaps = (rec.raceBarTaps ?? 0) + 1;
    rec.lastActiveAt = new Date().toISOString();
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

export function recordPlaytestConquestBlocked(
  gameId: string | null,
  info: {
    turn: number;
    key: string;
    reason: string;
    support: number;
    needed: number;
    settling?: boolean;
    msSinceTurnStart?: number;
  }
): void {
  mutateGame(gameId, (rec) => {
    rec.events.push({
      turn: info.turn,
      side: 'player',
      type: 'conquest_blocked',
      key: info.key,
      reason: info.reason,
      support: info.support,
      needed: info.needed,
      ...(info.settling ? { settling: true } : {}),
      resourcesSpent: { sugar: 0, moisture: 0, spores: 0 },
      ...(info.msSinceTurnStart !== undefined
        ? { msSinceTurnStart: info.msSinceTurnStart }
        : {}),
    });
    rec.lastActiveAt = new Date().toISOString();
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
    const playerScore = getColonyScoreBreakdown(state, 'player');
    const rivalScore = getColonyScoreBreakdown(state, 'rival');
    rec.finished = true;
    rec.status = 'finished';
    rec.lastActiveAt = endedAt;
    rec.winner = state.winner ?? 'draw';
    rec.reason = state.gameOverReason ?? 'ended';
    rec.endTurn = state.turn;
    rec.endedAt = endedAt;
    rec.finalHexes = {
      player: playerScore.hexes,
      rival: rivalScore.hexes,
    };
    rec.finalSpores = {
      player: playerScore.spores,
      rival: rivalScore.spores,
    };
    rec.scoreBreakdown = {
      player: {
        spores: playerScore.spores,
        land: playerScore.land,
        total: playerScore.total,
      },
      rival: {
        spores: rivalScore.spores,
        land: rivalScore.land,
        total: rivalScore.total,
      },
    };
    rec.pathsOwned = {
      player: getColonyPathsOwned(state.playerTraits),
      rival: getColonyPathsOwned(state.rival.traits),
    };
    rec.totalMinutes = computeTotalMinutes(rec.startedAt, endedAt);
  });
  return wrapper !== null;
}

export function abandonPlaytestGame(
  gameId: string | null,
  state: GameState,
  reason: 'abandoned' | 'closed_tab' = 'abandoned'
): boolean {
  const wrapper = mutateGame(gameId, (rec) => {
    if (rec.finished) return;
    const endedAt = new Date().toISOString();
    const playerScore = getColonyScoreBreakdown(state, 'player');
    const rivalScore = getColonyScoreBreakdown(state, 'rival');
    rec.finished = false;
    rec.status = reason === 'closed_tab' ? 'in_progress' : 'abandoned';
    rec.lastActiveAt = endedAt;
    rec.reason = reason;
    rec.endTurn = state.turn;
    rec.endedAt = endedAt;
    rec.finalHexes = {
      player: playerScore.hexes,
      rival: rivalScore.hexes,
    };
    rec.finalSpores = {
      player: playerScore.spores,
      rival: rivalScore.spores,
    };
    rec.scoreBreakdown = {
      player: {
        spores: playerScore.spores,
        land: playerScore.land,
        total: playerScore.total,
      },
      rival: {
        spores: rivalScore.spores,
        land: rivalScore.land,
        total: rivalScore.total,
      },
    };
    rec.pathsOwned = {
      player: getColonyPathsOwned(state.playerTraits),
      rival: getColonyPathsOwned(state.rival.traits),
    };
    rec.totalMinutes = computeTotalMinutes(rec.startedAt, endedAt);
  });
  return wrapper !== null;
}

const SURVEY_DONE_KEY = 'moldx_playtest_survey_done_v2';
let memSurveyDone = false;

/** True once this tester has answered (not skipped) the post-game survey on this device. */
export function hasCompletedPlaytestSurvey(): boolean {
  if (memSurveyDone) return true;
  try {
    return getStorage()?.getItem(SURVEY_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markPlaytestSurveyCompleted(): void {
  memSurveyDone = true;
  try {
    getStorage()?.setItem(SURVEY_DONE_KEY, '1');
  } catch {
    // storage blocked: the in-memory flag covers this session
  }
}

/** Logs that the tester ended the test (game over, or the "End test" button mid-game). */
export function recordPlaytestTestEnded(
  gameId: string | null,
  turn: number,
  by: 'game_over' | 'end_test'
): void {
  mutateGame(gameId, (rec) => {
    rec.events.push({
      turn,
      side: 'player',
      type: 'test_ended',
      detail: by,
      resourcesSpent: { sugar: 0, moisture: 0, spores: 0 },
    });
  });
}

export function savePlaytestSurveyResponse(
  gameId: string | null,
  survey: PlaytestSurveyResponse
): boolean {
  const wrapper = mutateGame(gameId, (rec) => {
    rec.survey = survey;
    rec.events.push({
      turn: rec.endTurn ?? rec.turns.length,
      side: 'player',
      type: 'survey_completed',
      detail: `answered=${survey.answeredCount ?? 0};skipped=${survey.skipped}`,
      resourcesSpent: { sugar: 0, moisture: 0, spores: 0 },
    });
  });
  return wrapper !== null;
}

/** Keeps the answers given so far, so closing the tab before the last question does not lose them. */
export function savePlaytestSurveyDraft(
  gameId: string | null,
  draft: PlaytestSurveyResponse
): void {
  mutateGame(gameId, (rec) => {
    rec.survey = draft;
  });
}

/** The survey this tester was asked and never finished, for example because the phone reloaded the tab. */
export function findUnfinishedPlaytestSurvey(): {
  gameId: string;
  endedBy: 'game_over' | 'end_test';
  draft: PlaytestSurveyResponse | null;
} | null {
  if (!hasPlaytestConsent() || hasCompletedPlaytestSurvey()) return null;
  const games = loadStoredGames();
  for (let i = games.length - 1; i >= 0; i--) {
    const { gameId, record } = games[i];
    const asked = record.events.filter((e) => e.type === 'test_ended').pop();
    if (!asked) continue;
    if (record.survey && record.survey.unfinishedAt === undefined) return null;
    return {
      gameId,
      endedBy: asked.detail === 'end_test' ? 'end_test' : 'game_over',
      draft: record.survey ?? null,
    };
  }
  return null;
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
const queuedSyncPromises = new Map<string, Promise<boolean>>();
let lastPlaytestSyncError: string | null = null;

export function getLastPlaytestSyncError(): string | null {
  return lastPlaytestSyncError;
}

/**
 * Resolves true once the game as it is now has reached the database, false if it was refused.
 * With no connection it stays pending: Firestore sends the write when the phone is back online.
 */
export function syncPlaytestGameToFirestore(
  gameId: string | null
): Promise<boolean> {
  if (!gameId || !hasPlaytestConsent()) return Promise.resolve(false);

  const active = activeSyncPromises.get(gameId);
  if (!active) return uploadPlaytestGame(gameId);
  // Each upload carries the whole record, so one more after this one covers every change made meanwhile
  let queued = queuedSyncPromises.get(gameId);
  if (!queued) {
    const next = () => {
      queuedSyncPromises.delete(gameId);
      return uploadPlaytestGame(gameId);
    };
    queued = active.then(next, next);
    queuedSyncPromises.set(gameId, queued);
  }
  return queued;
}

function uploadPlaytestGame(gameId: string): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    const games = loadStoredGames();
    const wrapper = games.find((g) => g.gameId === gameId);
    if (!wrapper) return false;
    if (wrapper.syncedRevision >= wrapper.localRevision) return true;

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
      lastPlaytestSyncError = null;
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
      const code =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof (error as { code?: unknown }).code === 'string'
          ? (error as { code: string }).code
          : null;
      const rawMsg = error instanceof Error ? error.message : String(error);
      lastPlaytestSyncError = (code ? `${code}: ${rawMsg}` : rawMsg).slice(
        0,
        140
      );
      try {
        handleFirestoreError(error, OperationType.WRITE, path);
      } catch {
        // structured log emitted; keep pending for retry
      }
      return false;
    }
  };

  const promise = run().finally(() => activeSyncPromises.delete(gameId));
  activeSyncPromises.set(gameId, promise);
  return promise;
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
  a.download = `moldx-tester-${consent.testerCode || 'backup'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function deleteLocalPlaytestData(): void {
  memConsent = { accepted: false, testerCode: '', acceptedAt: null };
  memGames = [];
  memGuideMetrics = createEmptyGuideMetrics();
  memSurveyDone = false;
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(CONSENT_STORAGE_KEY);
      storage.removeItem(GAMES_STORAGE_KEY);
      storage.removeItem(GUIDE_STORAGE_KEY);
      storage.removeItem(SURVEY_DONE_KEY);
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
    // Not getDocs: with no connection that answers "0 games" from an empty cache
    const snap = await getDocsFromServer(collection(db, path));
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
  a.download = `moldx-playtest-export-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const SURVEY_CSV_COLUMNS = [
  'testerCode',
  'record',
  'survey',
  'gameId',
  'buildVersion',
  'playerMold',
  'rivalMold',
  'difficulty',
  'map',
  'status',
  'result',
  'reason',
  'endTurn',
  'totalMinutes',
  'hexesPlayer',
  'hexesRival',
  'lastTutorialStep',
  'startedAt',
  'lastActiveAt',
  'endedBy',
  'answeredCount',
  'enjoy_1to7',
  'playAgain_1to7',
  'knewHowToWin',
  'howToWinText',
  'clear_claiming',
  'clear_conquering',
  'clear_buildings',
  'clear_evolution',
  'clear_enzymes',
  'clear_yeast',
  'stuckMoment',
  'discovered',
  'difficultyFelt',
  'rivalFair_1to5',
  'unfairText',
  'tutorialLength',
  'tutorialNotes',
  'bestMoment',
  'worstMoment',
  'looks_1to5',
  'anythingElse',
  'submittedAt',
] as const;

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return '';
  let text = String(value);
  // Neutralise spreadsheet formulas typed into free-text answers
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function describeSurvey(sv: PlaytestSurveyResponse | undefined): string {
  if (!sv) return 'none';
  if (sv.unfinishedAt !== undefined) return `stopped at question ${sv.unfinishedAt}`;
  return sv.skipped ? 'skipped' : 'done';
}

/** One CSV row per record, with or without a survey (v2 answers; v1 answers map where they can). */
export function buildSurveyCsv(docs: readonly AdminExportDocument[]): string {
  const rows: string[] = [SURVEY_CSV_COLUMNS.join(',')];
  for (const doc of docs) {
    const rec = (doc.data ?? {}) as Partial<PlaytestGameRecord>;
    const sv: Partial<PlaytestSurveyResponse> = rec.survey ?? {};
    const result =
      rec.winner === 'player'
        ? 'win'
        : rec.winner === 'rival'
          ? 'loss'
          : rec.winner === 'draw'
            ? 'draw'
            : '';
    // A tab that was killed leaves no closing facts: read them off the last recorded turn
    const lastTurn = rec.turns?.[rec.turns.length - 1];
    const clarity = sv.clarity ?? {};
    const cells: unknown[] = [
      doc.testerCode,
      rec.tutorialEnabled ? 'tutorial' : 'game',
      describeSurvey(rec.survey),
      doc.gameId,
      rec.buildVersion,
      rec.playerMold,
      rec.rivalMold,
      rec.difficulty,
      rec.map,
      rec.status,
      result,
      rec.reason,
      Math.max(rec.endTurn ?? 0, lastTurn?.turn ?? 0),
      rec.finished
        ? rec.totalMinutes
        : computeTotalMinutes(rec.startedAt ?? '', rec.lastActiveAt ?? ''),
      rec.finalHexes?.player ?? lastTurn?.player.hexes,
      rec.finalHexes?.rival ?? lastTurn?.rival.hexes,
      rec.tutorialSteps?.[rec.tutorialSteps.length - 1]?.stepId,
      rec.startedAt,
      rec.lastActiveAt,
      sv.endedBy,
      sv.answeredCount,
      sv.enjoy,
      sv.playAgainLikelihood,
      sv.knewHowToWin,
      sv.howToWinText,
      clarity.claiming,
      clarity.conquering,
      clarity.buildings,
      clarity.evolution,
      clarity.enzymes,
      clarity.yeast,
      sv.stuckMoment ?? sv.confusing,
      sv.discovered,
      sv.rivalDifficulty,
      sv.rivalFair,
      sv.unfairText,
      sv.tutorialLength,
      sv.tutorialNotes,
      sv.bestMoment,
      sv.worstMoment,
      sv.looks,
      sv.anythingElse ?? sv.wouldChange,
      sv.submittedAt,
    ];
    rows.push(cells.map(csvCell).join(','));
  }
  return rows.join('\r\n');
}

export function triggerAdminSurveyCsvDownload(
  docs: readonly AdminExportDocument[]
): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const csv = buildSurveyCsv(docs);
  const dateStr = new Date().toISOString().slice(0, 10);
  // BOM so Excel and Google Sheets read UTF-8 answers correctly
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `moldx-playtest-survey-${dateStr}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
