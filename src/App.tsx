import React, {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertPulseTarget,
  CameraFocusTarget,
  ConquestBadgeInfo,
  HexCanvas,
} from './HexCanvas';
import type { GuideTabId } from './FieldGuide';
import { EvolutionModal } from './EvolutionModal';
import { RivalChoice, StartScreen } from './StartScreen';
import type {
  CoordProjector,
  TutorialAnchorSpec,
  TutorialTipId,
} from './Tutorial';
import {
  copyTextToClipboard,
  getInitialDevMode,
  getInitialReduceEffects,
  hasSeenWelcome,
  markWelcomeSeen,
  persistDevMode,
  persistReduceEffects,
} from './testerTools';
import {
  GameLogAction,
  GameLogEntry,
  PlayerTurnActions,
  TurnBacteriaEvents,
  abandonGameLogEntry,
  appendGameLogActions,
  appendGameLogTurn,
  buildRivalActionLogEntries,
  createEmptyBacteriaEvents,
  createEmptyPlayerTurnActions,
  downloadGameLogJson,
  enqueueGameForUpload,
  extractBacteriaPhaseEvents,
  fetchCloudGameLogs,
  finalizeGameLogEntry,
  getCloudAutoUpload,
  getGameLogJson,
  loadGameLog,
  mergeBacteriaEvents,
  mergeGameLogs,
  retryQueuedGameUploads,
  startGameLogEntry,
  uploadGameLogEntryWithQueue,
} from './gameLog';
import { signInWithGoogle, subscribeToFirebaseAuth } from './firebase';
import type { CloudUserInfo } from './SaveModal';
import {
  LONG_PAUSE_THRESHOLD_MS,
  PlaytestSurveyResponse,
  abandonPlaytestGame,
  appendPlaytestEvents,
  completePlaytestTutorialStep,
  diffGameStatesForEvents,
  finalizePlaytestGame,
  findUnfinishedPlaytestSurvey,
  grantPlaytestConsent,
  hasCompletedPlaytestSurvey,
  hasCompletedTutorialOnce,
  hasPlaytestConsent,
  hasSeenOnboardingCards,
  isEndTurnNudgeDisabled,
  markOnboardingCardsSeen,
  markPlaytestSurveyCompleted,
  markTutorialCompletedOnce,
  recordPlaytestConquestBlocked,
  recordPlaytestEndTurnNudge,
  recordPlaytestFieldGuideTab,
  recordPlaytestLongPause,
  recordPlaytestNotice,
  recordPlaytestRaceBarTap,
  recordPlaytestTestEnded,
  recordPlaytestTurn,
  recordPlaytestTutorialAutoHelped,
  recordPlaytestTutorialSkipped,
  recordPlaytestTutorialStepSkipped,
  recordPlaytestTutorialTip,
  recordPlaytestTutorialWrongTap,
  resumeOrStartPlaytestGame,
  retryPendingPlaytestSaves,
  savePlaytestSurveyDraft,
  savePlaytestSurveyResponse,
  setEndTurnNudgeDisabled,
  startPlaytestGame,
  startPlaytestTutorialStep,
  syncPlaytestGameToFirestore,
} from './playtest';
import { TesterConsentModal } from './TesterConsentModal';
import { HowToPlayGuide } from './HowToPlayGuide';
import { PlaytestPanel } from './PlaytestPanel';
import { PostGameSurveyModal } from './PostGameSurveyModal';
import { PlaytestSurveyV2Modal } from './PlaytestSurveyV2Modal';
import { AdminExportPage } from './AdminExportPage';
import { OnboardingCardsModal } from './OnboardingCardsModal';
import {
  DISH_EVOLUTION,
  FIRST_DISH_STEPS,
  createFirstDishState,
  planFirstDishRivalTurn,
  tendFirstDish,
  type DishAction,
} from './firstDish';
import { FirstDishEndCard, FirstDishOverlay } from './FirstDishOverlay';
import { EndTurnNudgeModal, WinConditionsModal } from './EndTurnNudgeModal';
import { TopBar, RaceBar, StretchedChip } from './TopBar';
import { HexCard } from './HexCard';
import { ActionBar, YeastHint } from './ActionBar';
import { EndScreen, HistoryPoint } from './EndScreen';
import { BoardMarks, FirstBuildingHint, NoticeBanner, ReportStrip } from './TurnEvents';
import { markTold, wasTold } from './firstTimes';
import {
  BoardMark,
  TurnNotice,
  TurnReport,
  buildTurnReport,
  makeRivalNearGoalNotice,
} from './turnReport';
import {
  EvolutionItem,
  countNotLand,
  hasUsefulMoves,
  readConquest,
  readEvolveReadiness,
  readMoisture,
  readPlayerNet,
  readYeastRefusal,
  yeastStrainForHex,
} from './readouts';
import { getColonyPulse, getSetupPulse } from './music';
import {
  isMusicEnabled,
  isSoundEnabled,
  playSound,
  setMusicEnabled,
  setMusicPulse,
  setSoundEnabled,
} from './sound';
import { Amount } from './icons';
import { GeneratedMap, generateMap, generateRandomSeed } from './mapgen';

const LazyFieldGuide = React.lazy(() =>
  import('./FieldGuide').then((m) => ({ default: m.FieldGuide }))
);
const LazyTutorialTipCard = React.lazy(() =>
  import('./Tutorial').then((m) => ({ default: m.TutorialTipCard }))
);
const LazySaveModal = React.lazy(() =>
  import('./SaveModal').then((m) => ({ default: m.SaveModal }))
);
const LazyFeedbackModal = React.lazy(() =>
  import('./FeedbackModal').then((m) => ({ default: m.FeedbackModal }))
);
const LazyWelcomeModal = React.lazy(() =>
  import('./WelcomeModal').then((m) => ({ default: m.WelcomeModal }))
);
import {
  RivalActionDecisionRecord,
  advanceTurnsInstant,
  planRivalTurnActions,
} from './ai';
import {
  deserializeGameState,
  getAutosaveRecord,
  hasAnySavedGames,
  saveToSlot,
} from './saves';
import {
  AxialCoord,
  BacteriaSwarm,
  CONFIG,
  ColonyId,
  DIFFICULTY_ORDER,
  DISTRICT_ORDER,
  getEnzymeCost,
  DifficultyId,
  DistrictType,
  EnzymeId,
  GameState,
  HEX_DIRECTIONS,
  MAP_TYPE_ORDER,
  MOLD_ORDER,
  MUTATION_PATH_ORDER,
  MapTypeId,
  MoldDefinition,
  MoldId,
  MutationPath,
  TraitId,
  YeastStrain,
  addDebugSugar,
  applyRivalStartOfTurn,
  attackBacteria,
  buildDistrict,
  buyEnzyme,
  buyMutation,
  buyTrait,
  calculateTurnIncome,
  canAttackHex,
  canBuildDistrictOnHex,
  canBuildSpecificDistrictForColony,
  canClaimHex,
  canFerment,
  claimHex,
  conquerHex,
  ferment,
  countColonyHexes,
  countColonyYeastCells,
  countNeighborOwners,
  countOwnedHexes,
  createInitialGameState,
  debugSpawnAllSwarms,
  finishTurnAfterRival,
  getAttackerPressure,
  getBacteriaAttackCostForColony,
  getClaimCostForHex,
  getClaimableHexKeys,
  getColonyEnzymes,
  getColonyMutations,
  getColonyScoreBreakdown,
  getConquerableHexKeysForColony,
  getConquestBreakdown,
  getDifficultyDefinition,
  getDistrictDefinition,
  getEnzymeDefinition,
  getHabitableControlSummary,
  getHexWornLevel,
  getDominationFraction,
  getMapTypeDefinition,
  getMaxYeastAlive,
  getMoldDefinition,
  getMutationDefinition,
  getNextUpkeep,
  getPressureTargetKeysFromHex,
  getRequiredConquestMarginForHex,
  getRequiredEnzymeForTerrain,
  getSpreadableYeastHexKeys,
  getTerrainDefinition,
  getTraitDefinition,
  hasAnyAffordableTrait,
  hasColonyTrait,
  hexDistance,
  hexKey,
  isAdjacentToColony,
  isColonyOverextended,
  isColonyWithinDistance,
  isHabitableForColony,
  isHexDamagedBy,
  isHexSettlingAgainst,
  resolveRivalMold,
  spreadYeast,
} from './rules';

interface SavedStartChoices {
  playerMold: MoldId;
  rivalChoice: RivalChoice;
  difficulty: DifficultyId;
  mapType: MapTypeId;
  tutorialEnabled: boolean;
}

interface RivalAlertItem {
  id: number;
  text: string;
  coord: AxialCoord | null;
  key: string | null;
}

interface EventLogEntry {
  id: number;
  turn: number;
  text: string;
  isRivalAlert: boolean;
  coord?: AxialCoord | null;
  key?: string | null;
}

const NOTICE_MS = 3000;
const LOSS_NOTICE_MS = 5500;
/** A line that explains something once is longer than the rest. */
const TELLING_NOTICE_MS = 11000;
const MAX_NOTICES = 3;
const NO_MARKS: readonly BoardMark[] = [];
const FLASH_MS = 2600;
const EMPTY_KEY_SET = new Set<string>();

/** Taps this soon after a claim or conquest are the same thumb still landing, not a new choice. */
const DOUBLE_TAP_GUARD_MS = 650;
/** Nobody reacts this fast to END TURN lighting up again: a tap this early was meant for something else. */
const BLIND_TAP_MS = 300;

/** When the finger landed, not when a busy phone got round to it: a slow frame must not outlive the guard. */
function tapTime(): number {
  return window.event?.timeStamp || performance.now();
}

let nextAlertSeq = 1;
let nextLogSeq = 1;

function isRivalCloseToDomination(state: GameState): boolean {
  const hab = getHabitableControlSummary(state.hexes, state.mapType);
  if (hab.totalHabitable <= 0) return false;
  const targetFrac = getDominationFraction(state.mapType, hab.totalHabitable);
  return hab.rivalHabitable / hab.totalHabitable >= targetFrac * 0.8;
}

function extractRivalAlertsFromSteps(
  beforeRival: GameState,
  afterRivalStart: GameState,
  rivalSteps: readonly GameState[],
  alreadyAlertedCloseToDom: boolean
): { alerts: RivalAlertItem[]; triggeredCloseToDom: boolean } {
  const rivalName = CONFIG.molds[beforeRival.rival.mold].name;
  const alerts: RivalAlertItem[] = [];
  const states: GameState[] = [beforeRival, afterRivalStart, ...rivalSteps];

  for (let i = 1; i < states.length; i += 1) {
    const prev = states[i - 1];
    const next = states[i];

    // 1. Evolved any trait
    for (const traitId of next.rival.traits) {
      if (!prev.rival.traits.includes(traitId)) {
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} evolved ${getTraitDefinition(traitId).name}`,
          coord: null,
          key: null,
        });
      }
    }

    // 1b. Released any enzyme
    const prevEnzymes = getColonyEnzymes(prev, 'rival');
    const nextEnzymes = getColonyEnzymes(next, 'rival');
    for (const enzymeId of nextEnzymes) {
      if (!prevEnzymes.includes(enzymeId)) {
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} released ${getEnzymeDefinition(enzymeId).name}`,
          coord: null,
          key: null,
        });
      }
    }

    // 1c. Mutated (Tier 3)
    const prevMutations = getColonyMutations(prev, 'rival');
    const nextMutations = getColonyMutations(next, 'rival');
    for (const mPath of MUTATION_PATH_ORDER) {
      if (nextMutations[mPath] > prevMutations[mPath]) {
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} mutated: ${getMutationDefinition(mPath).name} ${nextMutations[mPath]}`,
          coord: null,
          key: null,
        });
      }
    }

    // 2. Built Brush near you / Conquered one of your hexes
    for (const [k, nextHex] of next.hexes.entries()) {
      const prevHex = prev.hexes.get(k);
      if (!prevHex) continue;

      if (prevHex.owner === 'player' && nextHex.owner === 'rival') {
        alerts.push({
          id: nextAlertSeq++,
          text:
            prevHex.district !== null
              ? `${rivalName} took your ${getDistrictDefinition(prevHex.district).name}`
              : `${rivalName} conquered one of your hexes`,
          coord: { q: nextHex.q, r: nextHex.r },
          key: nextHex.key,
        });
      }

      if (
        nextHex.owner === 'rival' &&
        prevHex.district !== 'brush' &&
        nextHex.district === 'brush' &&
        isColonyWithinDistance(next.hexes, nextHex, 'player', 3)
      ) {
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} built a Brush near you`,
          coord: { q: nextHex.q, r: nextHex.r },
          key: nextHex.key,
        });
      }
    }

    // 3. Placed Yeast (Leech or Biofilm)
    const prevYeastIds = new Set(prev.yeastCells.map((c) => c.id));
    for (const cell of next.yeastCells) {
      if (cell.owner === 'rival' && !prevYeastIds.has(cell.id)) {
        const label =
          cell.strain === 'biofilm' ? 'Biofilm' : 'Leech Yeast';
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} placed ${label}`,
          coord: { q: cell.q, r: cell.r },
          key: cell.key,
        });
      }
    }

    // 4. Destroyed a nest
    const nextNestIds = new Set(next.nests.map((n) => n.id));
    for (const nest of prev.nests) {
      if (!nextNestIds.has(nest.id)) {
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} destroyed a nest`,
          coord: { q: nest.q, r: nest.r },
          key: nest.key,
        });
      }
    }
  }

  const initialState = states[0];
  const finalState = states[states.length - 1];

  // 5. Threatens player's Capital
  if (!finalState.isGameOver) {
    const capThreatLevel = (s: GameState): 0 | 1 | 2 => {
      const cap = s.hexes.get(s.playerCapitalKey);
      if (!cap || cap.owner !== 'player') return 0;
      const counts = countNeighborOwners(s.hexes, cap);
      if (counts.rival === 0) return 0;
      const req = getRequiredConquestMarginForHex(s, 'rival', 'player', cap);
      const diff = counts.rival - counts.player;
      if (diff >= req) return 2;
      if (diff >= req - 1) return 1;
      return 0;
    };
    const prevThreat = capThreatLevel(initialState);
    const nextThreat = capThreatLevel(finalState);
    if (nextThreat === 2 || (nextThreat === 1 && prevThreat === 0)) {
      alerts.push({
        id: nextAlertSeq++,
        text: `${rivalName} threatens your Capital`,
        coord: { ...finalState.playerCapitalCoord },
        key: finalState.playerCapitalKey,
      });
    }
  }

  let triggeredCloseToDom = false;
  if (
    !alreadyAlertedCloseToDom &&
    !finalState.isGameOver &&
    isRivalCloseToDomination(finalState)
  ) {
    triggeredCloseToDom = true;
    alerts.push({
      id: nextAlertSeq++,
      text: `${rivalName} is close to domination`,
      coord: null,
      key: null,
    });
  }

  return { alerts, triggeredCloseToDom };
}

interface TutorialMatchState {
  skipped: boolean;
  activeTip: TutorialTipId | null;
  shownTips: TutorialTipId[];
  queue: TutorialTipId[];
  hasClaimed: boolean;
  hasBuilt: boolean;
  tip4ShownTurn: number | null;
  tip9ShownTurn: number | null;
  swarmId: string | null;
  swarmCoord: AxialCoord | null;
  frontlineCoord: AxialCoord | null;
}

function createInitialTutorialState(): TutorialMatchState {
  return {
    skipped: false,
    activeTip: null,
    shownTips: [],
    queue: [],
    hasClaimed: false,
    hasBuilt: false,
    tip4ShownTurn: null,
    tip9ShownTurn: null,
    swarmId: null,
    swarmCoord: null,
    frontlineCoord: null,
  };
}

function activateFromQueue(
  prev: TutorialMatchState,
  turn: number
): TutorialMatchState {
  if (prev.queue.length === 0) {
    return { ...prev, activeTip: null };
  }
  const [nextTip, ...rest] = prev.queue;
  const shownTips = prev.shownTips.includes(nextTip)
    ? prev.shownTips
    : [...prev.shownTips, nextTip];
  return {
    ...prev,
    activeTip: nextTip,
    shownTips,
    queue: rest,
    tip4ShownTurn: nextTip === 4 ? turn : prev.tip4ShownTurn,
    tip9ShownTurn: nextTip === 9 ? turn : prev.tip9ShownTurn,
  };
}

function findClosestSwarmWithinRange(
  state: GameState,
  maxDist: number
): BacteriaSwarm | null {
  if (state.swarms.length === 0) return null;
  const playerHexes: AxialCoord[] = [];
  for (const hex of state.hexes.values()) {
    if (hex.owner === 'player') {
      playerHexes.push({ q: hex.q, r: hex.r });
    }
  }
  if (playerHexes.length === 0) return null;

  let best: BacteriaSwarm | null = null;
  let bestDist = Infinity;
  for (const swarm of state.swarms) {
    let minD = Infinity;
    for (const pHex of playerHexes) {
      const d = hexDistance(swarm, pHex);
      if (d < minD) minD = d;
    }
    if (minD <= maxDist && minD < bestDist) {
      bestDist = minD;
      best = swarm;
    }
  }
  return best;
}

function findFrontlineRivalCoord(state: GameState): AxialCoord | null {
  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'player') continue;
    for (const dir of HEX_DIRECTIONS) {
      const nb = state.hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (nb && nb.owner === 'rival') {
        return { q: nb.q, r: nb.r };
      }
    }
  }
  return null;
}

function findBestClaimableCoord(
  state: GameState,
  claimableKeys: Set<string>
): AxialCoord | null {
  let best: AxialCoord | null = null;
  let bestDist = Infinity;
  for (const key of claimableKeys) {
    const hex = state.hexes.get(key);
    if (!hex) continue;
    const d = hexDistance(hex, state.playerCapitalCoord);
    if (d < bestDist) {
      bestDist = d;
      best = { q: hex.q, r: hex.r };
    }
  }
  return best;
}

function findBestBuildableCoord(state: GameState): AxialCoord | null {
  let preferred: AxialCoord | null = null;
  let fallback: AxialCoord | null = null;
  let fallbackDist = Infinity;
  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'player' || hex.isCapital || hex.district !== null) {
      continue;
    }
    if (hex.terrain === 'seed_hills' || hex.terrain === 'marsh') {
      preferred = { q: hex.q, r: hex.r };
      break;
    }
    const d = hexDistance(hex, state.playerCapitalCoord);
    if (d < fallbackDist) {
      fallbackDist = d;
      fallback = { q: hex.q, r: hex.r };
    }
  }
  return preferred ?? fallback;
}

const HISTORY_STORAGE_KEY = 'moldx_history_v1';

/** Hexes-per-turn curve of the current match, so a reloaded tab still gets its end graph. */
function saveHistory(seed: number, points: readonly HistoryPoint[]): void {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify({ seed, points }));
  } catch {
    // The graph is optional
  }
}

function loadHistory(seed: number, beforeTurn: number): HistoryPoint[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(HISTORY_STORAGE_KEY) ?? 'null');
    if (!raw || raw.seed !== seed || !Array.isArray(raw.points)) return [];
    return raw.points.filter(
      (p: HistoryPoint) =>
        typeof p?.turn === 'number' &&
        typeof p.you === 'number' &&
        typeof p.rival === 'number' &&
        p.turn < beforeTurn
    );
  } catch {
    return [];
  }
}

/** The match wears the player's mold: every accent in index.css reads these variables. */
function moldVars(def: MoldDefinition): React.CSSProperties {
  return {
    '--mold': def.color,
    '--mold-ink': def.contrastText,
    '--mold-text': def.textColor,
  } as React.CSSProperties;
}

function detectIsTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const maxTouch = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return maxTouch > 0 || coarse;
}

function getAffordableClaimableKeys(
  state: GameState,
  claimable: Set<string>
): Set<string> {
  const result = new Set<string>();
  for (const key of claimable) {
    const cost = getClaimCostForHex(state, 'player', key);
    if (cost !== null && state.resources.sugar >= cost) {
      result.add(key);
    }
  }
  return result;
}

function findCheapestClaimableKey(
  state: GameState,
  affordableKeys: Set<string>
): string | null {
  let bestKey: string | null = null;
  let bestCost = Infinity;
  let bestDist = Infinity;
  for (const key of affordableKeys) {
    const hex = state.hexes.get(key);
    if (!hex) continue;
    const cost = getClaimCostForHex(state, 'player', key);
    if (cost === null) continue;
    const d = hexDistance(hex, state.playerCapitalCoord);
    if (cost < bestCost || (cost === bestCost && d < bestDist)) {
      bestCost = cost;
      bestDist = d;
      bestKey = key;
    }
  }
  return bestKey;
}

function findStep4BuildableKey(state: GameState): string | null {
  let preferredKey: string | null = null;
  let preferredDist = Infinity;
  let fallbackKey: string | null = null;
  let fallbackDist = Infinity;

  for (const hex of state.hexes.values()) {
    if (hex.owner !== 'player' || hex.isCapital || hex.district !== null) {
      continue;
    }
    const canBuildAny = DISTRICT_ORDER.some((distType) =>
      canBuildSpecificDistrictForColony(state, 'player', hex.key, distType)
    );
    if (!canBuildAny) continue;

    const d = hexDistance(hex, state.playerCapitalCoord);
    if (hex.terrain === 'seed_hills' || hex.terrain === 'marsh') {
      if (d < preferredDist) {
        preferredDist = d;
        preferredKey = hex.key;
      }
    } else if (d < fallbackDist) {
      fallbackDist = d;
      fallbackKey = hex.key;
    }
  }
  return preferredKey ?? fallbackKey;
}

function isValidMoldId(value: unknown): value is MoldId {
  return typeof value === 'string' && (MOLD_ORDER as readonly string[]).includes(value);
}

function isValidDifficultyId(value: unknown): value is DifficultyId {
  return (
    typeof value === 'string' &&
    (DIFFICULTY_ORDER as readonly string[]).includes(value)
  );
}

function isValidMapTypeId(value: unknown): value is MapTypeId {
  return (
    typeof value === 'string' &&
    (MAP_TYPE_ORDER as readonly string[]).includes(value)
  );
}

function loadSavedChoices(): SavedStartChoices {
  const defaults: SavedStartChoices = {
    playerMold: CONFIG.defaultPlayerMold,
    rivalChoice: CONFIG.defaultRivalChoice,
    difficulty: CONFIG.defaultDifficulty,
    mapType: CONFIG.defaultMapType,
    tutorialEnabled: CONFIG.defaultTutorialEnabled,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaults;
    }
    const raw = window.localStorage.getItem(CONFIG.startScreenStorageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedStartChoices>;
    const playerMold = isValidMoldId(parsed.playerMold)
      ? parsed.playerMold
      : defaults.playerMold;
    const rivalChoice: RivalChoice =
      parsed.rivalChoice === 'random'
        ? 'random'
        : isValidMoldId(parsed.rivalChoice) && parsed.rivalChoice !== playerMold
          ? parsed.rivalChoice
          : 'random';
    const difficulty = isValidDifficultyId(parsed.difficulty)
      ? parsed.difficulty
      : defaults.difficulty;
    const mapType = isValidMapTypeId(parsed.mapType)
      ? parsed.mapType
      : defaults.mapType;
    const tutorialEnabled =
      typeof parsed.tutorialEnabled === 'boolean'
        ? parsed.tutorialEnabled
        : defaults.tutorialEnabled;
    return { playerMold, rivalChoice, difficulty, mapType, tutorialEnabled };
  } catch {
    return defaults;
  }
}

function saveStartChoices(choices: SavedStartChoices): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      CONFIG.startScreenStorageKey,
      JSON.stringify(choices)
    );
  } catch {
    // Ignore storage unavailability (private mode, sandboxed iframe, etc.)
  }
}

function startMatchWithOptions(
  seed: number,
  playerMold: MoldId,
  rivalMold: MoldId,
  difficulty: DifficultyId,
  mapType: MapTypeId = CONFIG.defaultMapType
): GameState {
  const { hexes, nests, playerCapitalCoord, rivalCapitalCoord } = generateMap(
    seed,
    CONFIG.mapRadius,
    mapType
  );
  return createInitialGameState(
    seed,
    hexes,
    nests,
    playerCapitalCoord,
    rivalCapitalCoord,
    playerMold,
    rivalMold,
    difficulty,
    mapType
  );
}

export default function App() {
  const initialChoices = useMemo(() => loadSavedChoices(), []);

  const [screen, setScreen] = useState<'start' | 'playing'>('start');
  const [selectedPlayerMold, setSelectedPlayerMold] = useState<MoldId>(
    initialChoices.playerMold
  );
  const [rivalChoice, setRivalChoice] = useState<RivalChoice>(
    initialChoices.rivalChoice
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>(
    initialChoices.difficulty
  );
  const [selectedMapType, setSelectedMapType] = useState<MapTypeId>(
    initialChoices.mapType
  );
  const isTouchDevice = useMemo(() => detectIsTouchDevice(), []);
  const [isWideScreen, setIsWideScreen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 768
  );
  const [isFirstGame, setIsFirstGame] = useState<boolean>(
    () => !hasCompletedTutorialOnce()
  );
  const [tutorialEnabled, setTutorialEnabled] = useState<boolean>(
    () => initialChoices.tutorialEnabled || !hasCompletedTutorialOnce()
  );
  const [tutorial, setTutorial] = useState<TutorialMatchState>(() =>
    createInitialTutorialState()
  );
  const [showOnboardingCards, setShowOnboardingCards] = useState<boolean>(false);
  // First Dish (scripted tutorial): index into FIRST_DISH_STEPS, null in a normal game
  const [dishStep, setDishStep] = useState<number | null>(null);
  const [dishShakeToken, setDishShakeToken] = useState<number>(0);
  const [happyBurst, setHappyBurst] = useState<AlertPulseTarget | null>(null);
  const [showEndTurnNudge, setShowEndTurnNudge] = useState<boolean>(false);
  const [nudgeHighlightActive, setNudgeHighlightActive] =
    useState<boolean>(false);
  const [showWinConditions, setShowWinConditions] = useState<boolean>(false);
  const [raceBarPopToken, setRaceBarPopToken] = useState<number>(0);
  const [hoveredHexInfo, setHoveredHexInfo] = useState<{
    key: string;
    screenX: number;
    screenY: number;
  } | null>(null);
  const [floatingCardPos, setFloatingCardPos] = useState<{
    left: number;
    top: number;
  } | null>(null);

  // Shared initial map so StartScreen backdrop and first match reuse the exact same terrain canvas
  const [preparedMap, setPreparedMap] = useState<{
    seed: number;
    mapType: MapTypeId;
    map: GeneratedMap;
  }>(() => {
    const seed = generateRandomSeed();
    return {
      seed,
      mapType: initialChoices.mapType,
      map: generateMap(seed, CONFIG.mapRadius, initialChoices.mapType),
    };
  });
  const preparedMapConsumedRef = useRef<boolean>(false);

  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialGameState(
      preparedMap.seed,
      preparedMap.map.hexes,
      preparedMap.map.nests,
      preparedMap.map.playerCapitalCoord,
      preparedMap.map.rivalCapitalCoord,
      initialChoices.playerMold,
      resolveRivalMold(initialChoices.playerMold, initialChoices.rivalChoice),
      initialChoices.difficulty,
      initialChoices.mapType
    )
  );
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [resetViewToken, setResetViewToken] = useState<number>(0);
  const [focusTarget, setFocusTarget] = useState<CameraFocusTarget | null>(null);
  const [devMode, setDevMode] = useState<boolean>(() => getInitialDevMode());
  const [showDebug, setShowDebug] = useState<boolean>(() => getInitialDevMode());
  const [reduceEffects, setReduceEffects] = useState<boolean>(() =>
    getInitialReduceEffects()
  );
  // Minimal playtest build opens straight on mold setup (the landing page is mostly text)
  const [startView, setStartView] = useState<'welcome' | 'setup'>(
    CONFIG.playtestMinimal ? 'setup' : 'welcome'
  );
  const [showWelcome, setShowWelcome] = useState<boolean>(false);
  const [welcomeOpenedByPlay, setWelcomeOpenedByPlay] = useState<boolean>(false);
  const [showFieldGuide, setShowFieldGuide] = useState<boolean>(false);
  const [fieldGuideInitialTab, setFieldGuideInitialTab] = useState<
    GuideTabId | undefined
  >(undefined);
  const [showFeedback, setShowFeedback] = useState<boolean>(false);
  const [logHistory, setLogHistory] = useState<EventLogEntry[]>([]);
  const [showEvolve, setShowEvolve] = useState<boolean>(false);
  const [previewTrait, setPreviewTrait] = useState<TraitId | null>(null);
  const [showSaves, setShowSaves] = useState<boolean>(false);
  const [savesVersion, setSavesVersion] = useState<number>(0);
  const [isRivalTurn, setIsRivalTurn] = useState<boolean>(false);
  const [showMatchBanner, setShowMatchBanner] = useState<boolean>(false);
  const [notices, setNotices] = useState<TurnNotice[]>([]);
  const [turnReport, setTurnReport] = useState<TurnReport | null>(null);
  const [boardMarks, setBoardMarks] = useState<readonly BoardMark[]>(NO_MARKS);
  const [bruiseToken, setBruiseToken] = useState<number>(0);
  const [flashText, setFlashText] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [musicOn, setMusicOn] = useState<boolean>(() => isMusicEnabled());
  const [showTestPanel, setShowTestPanel] = useState<boolean>(false);
  const [evolveItem, setEvolveItem] = useState<EvolutionItem | null>(null);
  const [alertPulse, setAlertPulse] = useState<AlertPulseTarget | null>(null);
  const [spreadYeastMode, setSpreadYeastMode] = useState<boolean>(false);
  const [yeastWhy, setYeastWhy] = useState<string | null>(null);
  const [evolveNote, setEvolveNote] = useState<string | null>(null);
  const [buildHint, setBuildHint] = useState<boolean>(false);
  const endTurnNudgeDismissedKeyRef = useRef<string | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const [showGameLog, setShowGameLog] = useState<boolean>(false);
  const [gameLogEntries, setGameLogEntries] = useState<GameLogEntry[]>([]);
  const [gameLogCopied, setGameLogCopied] = useState<boolean>(false);
  const [cloudUser, setCloudUser] = useState<CloudUserInfo | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [loadingCloudLogs, setLoadingCloudLogs] = useState<boolean>(false);
  const [cloudLogError, setCloudLogError] = useState<string | null>(null);
  const [signingInFromGameLog, setSigningInFromGameLog] =
    useState<boolean>(false);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash === '#admin'
  );
  const [playtestConsented, setPlaytestConsented] = useState<boolean>(() =>
    hasPlaytestConsent()
  );
  const [showHowToGuide, setShowHowToGuide] = useState<boolean>(false);
  const [howToGuideIsReopen, setHowToGuideIsReopen] = useState<boolean>(false);
  // A survey cut short by a closed or reloaded tab opens again where it stopped
  const [unfinishedSurvey, setUnfinishedSurvey] = useState(() =>
    CONFIG.playtestMinimal ? findUnfinishedPlaytestSurvey() : null
  );
  const [showPostGameSurvey, setShowPostGameSurvey] = useState<boolean>(
    unfinishedSurvey !== null
  );
  const [surveyWaiting, setSurveyWaiting] = useState<boolean>(false);
  const [surveyEndedBy, setSurveyEndedBy] = useState<'game_over' | 'end_test'>(
    unfinishedSurvey?.endedBy ?? 'game_over'
  );
  const [returnToMenuAfterSurvey, setReturnToMenuAfterSurvey] =
    useState<boolean>(false);
  const [playtestStatusVersion, setPlaytestStatusVersion] = useState<number>(0);
  const [uploadToast, setUploadToast] = useState<{
    /** 'wait' is a note, not a warning: it never lies over the board or a title. */
    kind: 'ok' | 'error' | 'wait';
    text: string;
  } | null>(null);
  const [seedDraft, setSeedDraft] = useState<string>(() =>
    String(gameState.seed)
  );

  const rivalTimersRef = useRef<number[]>([]);
  const bannerTimerRef = useRef<number | null>(null);
  const uploadToastTimerRef = useRef<number | null>(null);
  const rivalCloseToDomAlertedRef = useRef<boolean>(false);
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const lastRecordedLogKeyRef = useRef<string>('');
  const activeGameLogIdRef = useRef<string | null>(null);
  const finalizedGameLogIdRef = useRef<string | null>(null);
  const activePlaytestGameIdRef = useRef<string | null>(null);
  const finalizedPlaytestGameIdRef = useRef<string | null>(null);
  const surveyPlaytestGameIdRef = useRef<string | null>(
    unfinishedSurvey?.gameId ?? null
  );
  const lastActivityAtRef = useRef<number>(Date.now());
  const activeTipTrackRef = useRef<{
    tipId: TutorialTipId;
    shownAtMs: number;
    shownAtIso: string;
  } | null>(null);
  const turnStartTimeRef = useRef<number>(Date.now());
  const turnActionsRef = useRef<PlayerTurnActions>(
    createEmptyPlayerTurnActions()
  );
  const turnPlayerBacteriaRef = useRef<TurnBacteriaEvents>(
    createEmptyBacteriaEvents()
  );
  const turnLoggedForGameOverRef = useRef<boolean>(false);
  const lastBoardActionAtRef = useRef<number>(-Infinity);
  /** The last attack or conquest: its button turns into another choice, or another price, under the thumb. */
  const lastHitRef = useRef<{ key: string; at: number } | null>(null);
  /** END TURN ignores taps that landed before this moment. */
  const endTurnFromRef = useRef<number>(0);
  const startDishRef = useRef<() => void>(() => {});
  const dishStepRef = useRef<number | null>(dishStep);
  dishStepRef.current = dishStep;
  /** The board as it was when the current First Dish step began. */
  const dishBaseRef = useRef<GameState | null>(null);
  const nudgeHighlightTimerRef = useRef<number | null>(null);
  const startAfterOnboardingRef = useRef<boolean>(false);
  const prevRaceCountsRef = useRef<{ player: number; rival: number }>({
    player: 0,
    rival: 0,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsWideScreen(window.innerWidth >= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  /** A few words over the action bar for results the board alone does not explain. */
  const flash = useCallback((text: string | null) => {
    if (!text) return;
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    setFlashText(text);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashText(null);
      flashTimerRef.current = null;
    }, FLASH_MS);
  }, []);

  const clearTurnReport = useCallback(() => {
    setNotices([]);
    setTurnReport(null);
    setBoardMarks(NO_MARKS);
    setFlashText(null);
  }, []);

  const triggerHappyBurst = useCallback((key: string, color: string) => {
    setHappyBurst((prev) => ({
      key,
      color,
      token: (prev?.token ?? 0) + 1,
    }));
  }, []);

  const triggerNudgeHighlight = useCallback(() => {
    if (nudgeHighlightTimerRef.current !== null) {
      window.clearTimeout(nudgeHighlightTimerRef.current);
    }
    setNudgeHighlightActive(true);
    nudgeHighlightTimerRef.current = window.setTimeout(() => {
      setNudgeHighlightActive(false);
      nudgeHighlightTimerRef.current = null;
    }, 3500);
  }, []);

  const triggerDishWrongTap = useCallback(() => {
    const step = dishStepRef.current;
    if (step === null) return;
    setDishShakeToken((n) => n + 1);
    recordPlaytestTutorialWrongTap(
      activePlaytestGameIdRef.current,
      `dish_${FIRST_DISH_STEPS[step].id}`
    );
  }, []);

  /** In First Dish only the current goal's action goes through; anything else shakes the goal card. */
  const allowInDish = useCallback(
    (action: DishAction, key: string | null = null): boolean => {
      const step = dishStepRef.current;
      if (step === null) return true;
      if (FIRST_DISH_STEPS[step].allow(action, key, gameStateRef.current)) {
        return true;
      }
      triggerDishWrongTap();
      return false;
    },
    [triggerDishWrongTap]
  );

  const syncPlaytestAndRefresh = useCallback((ptId: string | null) => {
    if (!ptId) return;
    void syncPlaytestGameToFirestore(ptId).then(() => {
      setPlaytestStatusVersion((v) => v + 1);
    });
  }, []);

  const notePlayerActivity = useCallback(() => {
    const now = Date.now();
    const prev = lastActivityAtRef.current;
    lastActivityAtRef.current = now;
    const ptId = activePlaytestGameIdRef.current;
    if (
      screenRef.current === 'playing' &&
      ptId &&
      now - prev > LONG_PAUSE_THRESHOLD_MS
    ) {
      recordPlaytestLongPause(
        ptId,
        gameStateRef.current.turn,
        (now - prev) / 1000
      );
    }
  }, []);

  const showUploadToast = useCallback(
    (kind: 'ok' | 'error' | 'wait', text: string, stays = false) => {
      if (uploadToastTimerRef.current !== null) {
        window.clearTimeout(uploadToastTimerRef.current);
        uploadToastTimerRef.current = null;
      }
      setUploadToast({ kind, text });
      if (stays) return;
      uploadToastTimerRef.current = window.setTimeout(() => {
        setUploadToast(null);
        uploadToastTimerRef.current = null;
      }, 3500);
    },
    []
  );

  const triggerUploadForEntry = useCallback(
    (entry: GameLogEntry | null) => {
      if (!entry) return;
      void uploadGameLogEntryWithQueue(entry).then((result) => {
        if (result === 'uploaded') {
          showUploadToast('ok', 'Game uploaded');
        } else if (result === 'failed') {
          showUploadToast('error', 'Upload failed, will retry');
        }
      });
    },
    [showUploadToast]
  );

  const abandonActiveGameIfUnfinished = useCallback(() => {
    const activeId = activeGameLogIdRef.current;
    if (activeId && finalizedGameLogIdRef.current !== activeId) {
      finalizedGameLogIdRef.current = activeId;
      const abandoned = abandonGameLogEntry(activeId, gameStateRef.current);
      if (abandoned) {
        triggerUploadForEntry(abandoned);
      }
    }
    const ptId = activePlaytestGameIdRef.current;
    if (ptId && finalizedPlaytestGameIdRef.current !== ptId) {
      finalizedPlaytestGameIdRef.current = ptId;
      if (abandonPlaytestGame(ptId, gameStateRef.current)) {
        syncPlaytestAndRefresh(ptId);
      }
    }
  }, [triggerUploadForEntry, syncPlaytestAndRefresh]);

  const recordPlayerAction = useCallback(
    (action: Omit<GameLogAction, 'side' | 'msSinceTurnStart'>) => {
      const logId = activeGameLogIdRef.current;
      if (!logId) return;
      appendGameLogActions(logId, [
        {
          ...action,
          side: 'player',
          msSinceTurnStart: Math.max(
            0,
            Math.round(Date.now() - turnStartTimeRef.current)
          ),
        },
      ]);
    },
    []
  );

  const handleAcceptPlaytestConsent = useCallback(() => {
    grantPlaytestConsent();
    markWelcomeSeen();
    setPlaytestConsented(true);
    startAfterOnboardingRef.current = false;
    if (CONFIG.playtestMinimal) {
      // Minimal playtest build: no intro cards, the gated tutorial is the only teaching
      markOnboardingCardsSeen();
    } else {
      setShowOnboardingCards(true);
    }
    setPlaytestStatusVersion((v) => v + 1);
  }, []);

  const handlePlaytestDataDeleted = useCallback(() => {
    activePlaytestGameIdRef.current = null;
    finalizedPlaytestGameIdRef.current = null;
    surveyPlaytestGameIdRef.current = null;
    setShowPostGameSurvey(false);
    setShowHowToGuide(false);
    setShowOnboardingCards(false);
    setPlaytestConsented(false);
    setPlaytestStatusVersion((v) => v + 1);
  }, []);

  const handleCompletePostGameSurvey = useCallback(
    (response: PlaytestSurveyResponse) => {
      const ptId = surveyPlaytestGameIdRef.current;
      setShowPostGameSurvey(false);
      if (ptId) {
        savePlaytestSurveyResponse(ptId, response);
        // Say "saved" only once the database has it. With no connection this waits, and so does the message
        showUploadToast('wait', 'Sending your answers. Keep this page open.', true);
        void syncPlaytestGameToFirestore(ptId).then((saved) => {
          setPlaytestStatusVersion((v) => v + 1);
          if (saved) showUploadToast('ok', 'Thanks! Your game was saved.');
          else showUploadToast('error', 'Not sent. Tell whoever gave you the game.', true);
        });
      }
      setSurveyWaiting(false);
      setUnfinishedSurvey(null);
      if (CONFIG.playtestMinimal) {
        // Asked once: skipping everything is also an answer
        markPlaytestSurveyCompleted();
      }
      if (response.endedBy === 'end_test') {
        // Also after a reload, when the tutorial they left is no longer on screen: never start it again
        markTutorialCompletedOnce();
        setIsFirstGame(false);
        setReturnToMenuAfterSurvey(true);
      }
    },
    [showUploadToast]
  );

  const handleSurveyProgress = useCallback(
    (draft: PlaytestSurveyResponse) => {
      savePlaytestSurveyDraft(surveyPlaytestGameIdRef.current, draft);
      syncPlaytestAndRefresh(surveyPlaytestGameIdRef.current);
    },
    [syncPlaytestAndRefresh]
  );

  const handleToggleDevMode = useCallback((enabled: boolean) => {
    setDevMode(enabled);
    setShowDebug(enabled);
    persistDevMode(enabled);
  }, []);

  const handleToggleReduceEffects = useCallback((enabled: boolean) => {
    setReduceEffects(enabled);
    persistReduceEffects(enabled);
  }, []);

  const handleToggleSound = useCallback((enabled: boolean) => {
    setSoundOn(enabled);
    setSoundEnabled(enabled);
    if (enabled) playSound('claim');
  }, []);

  const handleToggleMusic = useCallback((enabled: boolean) => {
    setMusicOn(enabled);
    setMusicEnabled(enabled);
  }, []);

  const handleSelectMapType = useCallback((nextMapType: MapTypeId) => {
    setSelectedMapType(nextMapType);
    setPreparedMap((prev) => {
      if (prev.mapType === nextMapType && !preparedMapConsumedRef.current) {
        return prev;
      }
      const nextSeed = generateRandomSeed(prev.seed);
      preparedMapConsumedRef.current = false;
      return {
        seed: nextSeed,
        mapType: nextMapType,
        map: generateMap(nextSeed, CONFIG.mapRadius, nextMapType),
      };
    });
  }, []);

  const handleLandingPlayPress = useCallback(() => {
    if (!playtestConsented && !hasSeenWelcome()) {
      setWelcomeOpenedByPlay(true);
      setShowWelcome(true);
    } else {
      setStartView('setup');
    }
  }, [playtestConsented]);

  const handleReopenWelcome = useCallback(() => {
    setHowToGuideIsReopen(true);
    setShowHowToGuide(true);
  }, []);

  const handleFinishWelcome = useCallback(() => {
    markWelcomeSeen();
    setShowWelcome(false);
    if (welcomeOpenedByPlay) {
      setWelcomeOpenedByPlay(false);
      setStartView('setup');
    }
  }, [welcomeOpenedByPlay]);

  // Track recent match event log lines for the event log, offline Feedback report & playtest notice friction
  useEffect(() => {
    if (screen !== 'playing' || !gameState.lastEvent) return;
    const entryKey = `T${gameState.turn}: ${gameState.lastEvent}`;
    if (entryKey === lastRecordedLogKeyRef.current) return;
    lastRecordedLogKeyRef.current = entryKey;
    const eventText = gameState.lastEvent;
    const turnNum = gameState.turn;
    if (activePlaytestGameIdRef.current) {
      recordPlaytestNotice(activePlaytestGameIdRef.current, eventText);
    }
    setLogHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.turn === turnNum && last.text === eventText) {
        return prev;
      }
      return [
        ...prev.slice(-39),
        {
          id: nextLogSeq++,
          turn: turnNum,
          text: eventText,
          isRivalAlert: false,
        },
      ];
    });
  }, [screen, gameState.turn, gameState.lastEvent]);

  // Notices show one at a time and leave by themselves; losses stay longest
  const activeNotice = notices.length > 0 ? notices[0] : null;
  useEffect(() => {
    if (!activeNotice) return;
    if (activeNotice.tells) markTold(activeNotice.tells);
    const tid = window.setTimeout(
      () => setNotices((prev) => prev.slice(1)),
      activeNotice.tells
        ? TELLING_NOTICE_MS
        : activeNotice.tone === 'loss' || activeNotice.first
          ? LOSS_NOTICE_MS
          : NOTICE_MS
    );
    return () => window.clearTimeout(tid);
  }, [activeNotice]);

  useEffect(() => {
    if (!showEvolve) setEvolveNote(null);
  }, [showEvolve]);

  // Refs for tutorial tip pointers and map projection
  const projectCoordRef = useRef<CoordProjector | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const sugarRef = useRef<HTMLDivElement | null>(null);
  const moistureRef = useRef<HTMLDivElement | null>(null);
  const dominationBarRef = useRef<HTMLButtonElement | null>(null);
  const bottomHudRef = useRef<HTMLDivElement | null>(null);
  const claimBtnRef = useRef<HTMLButtonElement | null>(null);
  const buildGridRef = useRef<HTMLDivElement | null>(null);
  const endTurnBtnRef = useRef<HTMLButtonElement | null>(null);
  const evolveBtnRef = useRef<HTMLButtonElement | null>(null);
  const yeastBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedTipRef = useRef<TutorialTipId | null>(null);

  // Persist start screen choices whenever they change
  useEffect(() => {
    saveStartChoices({
      playerMold: selectedPlayerMold,
      rivalChoice,
      difficulty: selectedDifficulty,
      mapType: selectedMapType,
      tutorialEnabled,
    });
  }, [
    selectedPlayerMold,
    rivalChoice,
    selectedDifficulty,
    selectedMapType,
    tutorialEnabled,
  ]);

  const cancelRivalPlayback = useCallback(() => {
    for (const id of rivalTimersRef.current) {
      window.clearTimeout(id);
    }
    rivalTimersRef.current = [];
    setIsRivalTurn(false);
  }, []);

  const clearMatchBannerTimer = useCallback(() => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
  }, []);

  const triggerMatchBanner = useCallback(() => {
    clearMatchBannerTimer();
    setShowMatchBanner(true);
    bannerTimerRef.current = window.setTimeout(() => {
      setShowMatchBanner(false);
      bannerTimerRef.current = null;
    }, CONFIG.matchStartBannerMs);
  }, [clearMatchBannerTimer]);

  useEffect(() => {
    return () => {
      for (const id of rivalTimersRef.current) {
        window.clearTimeout(id);
      }
      rivalTimersRef.current = [];
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
      if (uploadToastTimerRef.current !== null) {
        window.clearTimeout(uploadToastTimerRef.current);
        uploadToastTimerRef.current = null;
      }
      if (nudgeHighlightTimerRef.current !== null) {
        window.clearTimeout(nudgeHighlightTimerRef.current);
        nudgeHighlightTimerRef.current = null;
      }
    };
  }, []);

  // Listen for #admin hash route for the owner export page
  useEffect(() => {
    const onHashChange = () => {
      setIsAdminRoute(window.location.hash === '#admin');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Retry any unsaved playtest games on app start, after consent, or when reconnecting online
  useEffect(() => {
    if (!playtestConsented) return;
    const flushPending = () => {
      void retryPendingPlaytestSaves().then(({ savedCount }) => {
        if (savedCount > 0) {
          setPlaytestStatusVersion((v) => v + 1);
        }
      });
    };
    flushPending();
    window.addEventListener('online', flushPending);
    return () => window.removeEventListener('online', flushPending);
  }, [playtestConsented]);

  // Track how long each in-game tutorial tip stays visible for playtest friction telemetry
  useEffect(() => {
    const prev = activeTipTrackRef.current;
    if (prev && prev.tipId !== tutorial.activeTip) {
      const durationSec = (Date.now() - prev.shownAtMs) / 1000;
      recordPlaytestTutorialTip(
        activePlaytestGameIdRef.current,
        prev.tipId,
        prev.shownAtIso,
        durationSec
      );
      activeTipTrackRef.current = null;
    }
    if (
      screen === 'playing' &&
      tutorial.activeTip !== null &&
      (!prev || prev.tipId !== tutorial.activeTip)
    ) {
      activeTipTrackRef.current = {
        tipId: tutorial.activeTip,
        shownAtMs: Date.now(),
        shownAtIso: new Date().toISOString(),
      };
    }
  }, [screen, tutorial.activeTip]);

  // Track Firebase Google Auth state for automatic cloud game logging
  useEffect(() => {
    const unsub = subscribeToFirebaseAuth((user) => {
      if (user && user.emailVerified) {
        setCloudUser({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
        });
      } else {
        setCloudUser(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Retry any queued cloud uploads once Firebase Auth is ready and a user is signed in
  useEffect(() => {
    if (!authReady || !cloudUser) return;
    void retryQueuedGameUploads().then(({ uploadedCount, failedCount }) => {
      if (uploadedCount > 0 && failedCount === 0) {
        showUploadToast('ok', 'Game uploaded');
      } else if (failedCount > 0) {
        showUploadToast('error', 'Upload failed, will retry');
      }
    });
  }, [authReady, cloudUser?.uid, showUploadToast]);

  // If the user leaves or hides the tab mid-match, try one last Firestore save with reason "closed_tab"
  useEffect(() => {
    const onPageHide = () => {
      if (screenRef.current !== 'playing') return;
      if (gameStateRef.current.isGameOver) return;
      const activeId = activeGameLogIdRef.current;
      if (activeId && finalizedGameLogIdRef.current !== activeId) {
        finalizedGameLogIdRef.current = activeId;
        const abandoned = abandonGameLogEntry(activeId, gameStateRef.current);
        if (abandoned && getCloudAutoUpload()) {
          enqueueGameForUpload(abandoned);
        }
      }
      const ptId = activePlaytestGameIdRef.current;
      if (ptId && finalizedPlaytestGameIdRef.current !== ptId) {
        if (abandonPlaytestGame(ptId, gameStateRef.current, 'closed_tab')) {
          void syncPlaytestGameToFirestore(ptId);
        }
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return;
      if (screenRef.current !== 'playing') return;
      if (gameStateRef.current.isGameOver) return;
      const ptId = activePlaytestGameIdRef.current;
      if (ptId && finalizedPlaytestGameIdRef.current !== ptId) {
        if (abandonPlaytestGame(ptId, gameStateRef.current, 'closed_tab')) {
          void syncPlaytestGameToFirestore(ptId);
        }
      }
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (!showEvolve) {
      setPreviewTrait(null);
    }
  }, [showEvolve]);

  useEffect(() => {
    if (!showEvolve && !showGameLog && !spreadYeastMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showEvolve && previewTrait) {
          setPreviewTrait(null);
          return;
        }
        setShowEvolve(false);
        setShowGameLog(false);
        setSpreadYeastMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showEvolve, previewTrait, showGameLog, spreadYeastMode]);

  useEffect(() => {
    if (gameState.isGameOver) {
      setShowEvolve(false);
      setSpreadYeastMode(false);
    }
  }, [gameState.isGameOver]);

  // Finalize and auto-upload active game log & playtest record once the match ends and rival playback completes
  useEffect(() => {
    if (screen !== 'playing' || !gameState.isGameOver || isRivalTurn) return;

    const playerTurnSeconds = (Date.now() - turnStartTimeRef.current) / 1000;
    const logId = activeGameLogIdRef.current;
    if (logId && finalizedGameLogIdRef.current !== logId) {
      if (!turnLoggedForGameOverRef.current) {
        appendGameLogTurn(
          logId,
          gameState,
          gameState.turn,
          playerTurnSeconds,
          { ...turnActionsRef.current },
          turnPlayerBacteriaRef.current
        );
      }
      const finalized = finalizeGameLogEntry(logId, gameState);
      finalizedGameLogIdRef.current = logId;
      if (finalized) {
        triggerUploadForEntry(finalized);
      }
    }

    const ptId = activePlaytestGameIdRef.current;
    if (ptId && finalizedPlaytestGameIdRef.current !== ptId) {
      if (!turnLoggedForGameOverRef.current) {
        recordPlaytestTurn(ptId, gameState, gameState.turn, playerTurnSeconds);
      }
      finalizePlaytestGame(ptId, gameState);
      finalizedPlaytestGameIdRef.current = ptId;
      if (CONFIG.playtestMinimal) {
        // Paid playtest: the survey opens after the first full game only (never after First Dish)
        if (dishStepRef.current === null && !hasCompletedPlaytestSurvey()) {
          recordPlaytestTestEnded(ptId, gameState.turn, 'game_over');
          surveyPlaytestGameIdRef.current = ptId;
          setSurveyEndedBy('game_over');
          // The result comes first; its one button leads to the questions
          setSurveyWaiting(true);
        }
      } else {
        surveyPlaytestGameIdRef.current = ptId;
        setShowPostGameSurvey(true);
      }
      syncPlaytestAndRefresh(ptId);
    }

    if (!turnLoggedForGameOverRef.current) {
      turnLoggedForGameOverRef.current = true;
    }
  }, [
    screen,
    gameState,
    isRivalTurn,
    triggerUploadForEntry,
    syncPlaytestAndRefresh,
  ]);

  const refreshCloudGameLogs = useCallback(async () => {
    setLoadingCloudLogs(true);
    setCloudLogError(null);
    try {
      const cloudEntries = await fetchCloudGameLogs();
      const merged = mergeGameLogs(loadGameLog(), cloudEntries);
      setGameLogEntries(merged.slice().reverse());
    } catch {
      setCloudLogError('Could not load cloud games right now.');
    } finally {
      setLoadingCloudLogs(false);
    }
  }, []);

  const handleOpenGameLog = useCallback(() => {
    setGameLogEntries(loadGameLog().slice().reverse());
    setCloudLogError(null);
    setGameLogCopied(false);
    setShowGameLog(true);
    if (cloudUser) {
      void refreshCloudGameLogs();
    }
  }, [cloudUser, refreshCloudGameLogs]);

  const handleSignInFromGameLog = useCallback(async () => {
    setSigningInFromGameLog(true);
    setCloudLogError(null);
    try {
      await signInWithGoogle();
      await retryQueuedGameUploads();
      await refreshCloudGameLogs();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setCloudLogError(`Sign-in failed: ${msg}`);
      }
    } finally {
      setSigningInFromGameLog(false);
    }
  }, [refreshCloudGameLogs]);

  const handleCopyGameLog = useCallback(async () => {
    const chronological = gameLogEntries.slice().reverse();
    const ok = await copyTextToClipboard(getGameLogJson(chronological));
    if (ok) {
      setGameLogCopied(true);
      window.setTimeout(() => setGameLogCopied(false), 1800);
    }
  }, [gameLogEntries]);

  const handleSelectPlayerMold = useCallback((mold: MoldId) => {
    setSelectedPlayerMold(mold);
    setRivalChoice((prev) => (prev === mold ? 'random' : prev));
  }, []);

  const handleStartMatch = useCallback(() => {
    abandonActiveGameIfUnfinished();
    cancelRivalPlayback();
    setShowEvolve(false);
    const resolvedRival = resolveRivalMold(selectedPlayerMold, rivalChoice);
    const canReusePrepared =
      screen === 'start' &&
      !preparedMapConsumedRef.current &&
      preparedMap.mapType === selectedMapType;

    let nextSeed: number;
    let initialState: GameState;
    if (canReusePrepared) {
      preparedMapConsumedRef.current = true;
      nextSeed = preparedMap.seed;
      initialState = createInitialGameState(
        preparedMap.seed,
        preparedMap.map.hexes,
        preparedMap.map.nests,
        preparedMap.map.playerCapitalCoord,
        preparedMap.map.rivalCapitalCoord,
        selectedPlayerMold,
        resolvedRival,
        selectedDifficulty,
        selectedMapType
      );
    } else {
      nextSeed = generateRandomSeed(gameStateRef.current.seed);
      initialState = startMatchWithOptions(
        nextSeed,
        selectedPlayerMold,
        resolvedRival,
        selectedDifficulty,
        selectedMapType
      );
    }
    setGameState(initialState);
    activeGameLogIdRef.current = startGameLogEntry(initialState);
    finalizedGameLogIdRef.current = null;
    const ptGameId = startPlaytestGame(
      initialState,
      false,
      isFirstGame
    );
    activePlaytestGameIdRef.current = ptGameId;
    finalizedPlaytestGameIdRef.current = null;
    surveyPlaytestGameIdRef.current = null;
    // Upload from the start: whoever closes the tab before the first End Turn is a tester too
    syncPlaytestAndRefresh(ptGameId);
    setUploadToast(null);
    setShowPostGameSurvey(false);
    setShowEndTurnNudge(false);
    setNudgeHighlightActive(false);
    setShowWinConditions(false);
    setPlaytestStatusVersion((v) => v + 1);
    lastActivityAtRef.current = Date.now();
    turnLoggedForGameOverRef.current = false;
    turnStartTimeRef.current = Date.now();
    turnActionsRef.current = createEmptyPlayerTurnActions();
    turnPlayerBacteriaRef.current = createEmptyBacteriaEvents();
    setDishStep(null);
    setTutorial(createInitialTutorialState());
    lastFocusedTipRef.current = null;
    lastRecordedLogKeyRef.current = '';
    rivalCloseToDomAlertedRef.current = false;
    clearTurnReport();
    setAlertPulse(null);
    setHappyBurst(null);
    setSpreadYeastMode(false);
    setShowGameLog(false);
    setLogHistory([]);
    setHistory([]);
    setShowFeedback(false);
    setSeedDraft(String(nextSeed));
    setSelectedKey(null);
    setHoveredHexInfo(null);
    setResetViewToken((n) => n + 1);
    setScreen('playing');
    triggerMatchBanner();
  }, [
    abandonActiveGameIfUnfinished,
    cancelRivalPlayback,
    screen,
    preparedMap,
    selectedPlayerMold,
    rivalChoice,
    selectedDifficulty,
    selectedMapType,
    tutorialEnabled,
    isFirstGame,
    triggerMatchBanner,
    syncPlaytestAndRefresh,
  ]);

  const handleStartFromStartScreen = useCallback(() => {
    if (tutorialEnabled) {
      startDishRef.current();
      return;
    }
    if (!CONFIG.playtestMinimal && !hasSeenOnboardingCards()) {
      startAfterOnboardingRef.current = true;
      setShowOnboardingCards(true);
      return;
    }
    handleStartMatch();
  }, [handleStartMatch, tutorialEnabled]);

  const handleFinishOnboardingCards = useCallback(() => {
    markOnboardingCardsSeen();
    setShowOnboardingCards(false);
    if (startAfterOnboardingRef.current) {
      startAfterOnboardingRef.current = false;
      handleStartMatch();
    } else {
      setStartView('setup');
    }
  }, [handleStartMatch]);

  const handleToggleTutorial = useCallback(
    (enabled: boolean) => {
      if (isFirstGame) {
        setTutorialEnabled(true);
        return;
      }
      setTutorialEnabled(enabled);
    },
    [isFirstGame]
  );

  const handleChangeMold = useCallback(() => {
    abandonActiveGameIfUnfinished();
    cancelRivalPlayback();
    clearMatchBannerTimer();
    setShowMatchBanner(false);
    clearTurnReport();
    setAlertPulse(null);
    setHappyBurst(null);
    setDishStep(null);
    setShowEndTurnNudge(false);
    setNudgeHighlightActive(false);
    setShowWinConditions(false);
    setSpreadYeastMode(false);
    setShowGameLog(false);
    setShowEvolve(false);
    setShowSaves(false);
    setShowFeedback(false);
    setSelectedKey(null);
    setHoveredHexInfo(null);
    activeGameLogIdRef.current = null;
    finalizedGameLogIdRef.current = null;
    activePlaytestGameIdRef.current = null;
    finalizedPlaytestGameIdRef.current = null;
    surveyPlaytestGameIdRef.current = null;
    setShowPostGameSurvey(false);
    turnLoggedForGameOverRef.current = false;
    turnPlayerBacteriaRef.current = createEmptyBacteriaEvents();
    setSavesVersion((n) => n + 1);
    // Prepare a fresh preview map for the next match if the previous one was already played
    if (preparedMapConsumedRef.current) {
      const nextSeed = generateRandomSeed(gameStateRef.current.seed);
      preparedMapConsumedRef.current = false;
      setPreparedMap({
        seed: nextSeed,
        mapType: selectedMapType,
        map: generateMap(nextSeed, CONFIG.mapRadius, selectedMapType),
      });
    }
    setStartView(CONFIG.playtestMinimal ? 'setup' : 'welcome');
    setScreen('start');
  }, [
    abandonActiveGameIfUnfinished,
    cancelRivalPlayback,
    clearMatchBannerTimer,
    selectedMapType,
  ]);


  /** Opens the scripted tutorial dish. */
  const handleStartDish = useCallback(() => {
    abandonActiveGameIfUnfinished();
    cancelRivalPlayback();
    clearMatchBannerTimer();
    setShowMatchBanner(false);
    clearTurnReport();
    setAlertPulse(null);
    setHappyBurst(null);
    setSpreadYeastMode(false);
    setShowEvolve(false);
    setShowSaves(false);
    setSelectedKey(null);
    setHoveredHexInfo(null);
    setLogHistory([]);
    setUploadToast(null);
    const state = createFirstDishState();
    // Logged as a tutorial record of its own, so it never mixes with full games
    const ptGameId = startPlaytestGame(state, true, true);
    activePlaytestGameIdRef.current = ptGameId;
    finalizedPlaytestGameIdRef.current = null;
    surveyPlaytestGameIdRef.current = null;
    activeGameLogIdRef.current = null;
    finalizedGameLogIdRef.current = null;
    turnLoggedForGameOverRef.current = false;
    turnStartTimeRef.current = Date.now();
    turnActionsRef.current = createEmptyPlayerTurnActions();
    turnPlayerBacteriaRef.current = createEmptyBacteriaEvents();
    startPlaytestTutorialStep(ptGameId, `dish_${FIRST_DISH_STEPS[0].id}`);
    syncPlaytestAndRefresh(ptGameId);
    dishBaseRef.current = state;
    setTutorial({ ...createInitialTutorialState(), skipped: true });
    setGameState(state);
    setDishStep(0);
    setResetViewToken((n) => n + 1);
    setScreen('playing');
  }, [
    abandonActiveGameIfUnfinished,
    cancelRivalPlayback,
    clearMatchBannerTimer,
    clearTurnReport,
    syncPlaytestAndRefresh,
  ]);

  startDishRef.current = handleStartDish;

  // Layout effects: a plain effect runs after END TURN is already live, and a waiting tap slips in between
  useLayoutEffect(() => {
    if (screen !== 'playing') return;
    endTurnFromRef.current = performance.now() + DOUBLE_TAP_GUARD_MS;
  }, [screen, resetViewToken]);
  useLayoutEffect(() => {
    if (isRivalTurn) return;
    endTurnFromRef.current = Math.max(endTurnFromRef.current, performance.now() + BLIND_TAP_MS);
  }, [isRivalTurn]);

  /** Skip, or the end card: either way the tutorial is behind us and mold choice comes next. */
  const handleLeaveDish = useCallback(() => {
    if (!gameStateRef.current.isGameOver) {
      recordPlaytestTutorialSkipped(activePlaytestGameIdRef.current);
    }
    markTutorialCompletedOnce();
    setIsFirstGame(false);
    setTutorialEnabled(false);
    handleChangeMold();
    setStartView('setup');
  }, [handleChangeMold]);

  /** Leaving from the menu. In the tutorial that is a Skip, or a new tester would land in step one again. */
  const handleLeaveMatch = useCallback(() => {
    if (dishStepRef.current !== null) handleLeaveDish();
    else handleChangeMold();
  }, [handleLeaveDish, handleChangeMold]);

  // The whole dish fits the screen: once the board is up, look at its middle, not at the Capital
  const dishOpening = dishStep === 0 && screen === 'playing';
  useEffect(() => {
    if (!dishOpening) return;
    const tid = window.setTimeout(() => {
      setFocusTarget((prev) => ({
        coord: { q: 0, r: 0 },
        token: (prev?.token ?? 0) + 1,
      }));
    }, 120);
    return () => window.clearTimeout(tid);
  }, [dishOpening]);

  // First Dish: move to the next goal the moment the current one is met
  useEffect(() => {
    if (dishStep === null || isRivalTurn) return;
    const step = FIRST_DISH_STEPS[dishStep];
    const base = dishBaseRef.current ?? gameState;
    if (!step.done(gameState, base)) return;
    const ptId = activePlaytestGameIdRef.current;
    completePlaytestTutorialStep(ptId, `dish_${step.id}`);
    const nextStep = FIRST_DISH_STEPS[dishStep + 1];
    if (!nextStep) return;
    const entered = nextStep.enter ? nextStep.enter(gameState) : gameState;
    dishBaseRef.current = entered;
    startPlaytestTutorialStep(ptId, `dish_${nextStep.id}`);
    syncPlaytestAndRefresh(ptId);
    setSelectedKey(null);
    setSpreadYeastMode(false);
    if (step.id === 'evolve') setShowEvolve(false);
    if (entered !== gameState) setGameState(entered);
    setDishStep(dishStep + 1);
  }, [dishStep, gameState, isRivalTurn, syncPlaytestAndRefresh]);

  // Won counts as done, also for whoever reloads on the end card instead of pressing its button
  const dishOver = dishStep !== null && gameState.isGameOver;
  useEffect(() => {
    if (dishOver) markTutorialCompletedOnce();
  }, [dishOver]);

  // A brand-new tester goes from consent straight into the dish
  useEffect(() => {
    if (!CONFIG.playtestMinimal || !playtestConsented || !isFirstGame) return;
    if (screen !== 'start' || showPostGameSurvey || getAutosaveRecord()) return;
    handleStartDish();
  }, [playtestConsented, isFirstGame, screen, showPostGameSurvey, handleStartDish]);

  // "End test" (in-game menu, minimal playtest build): close the game record and open the survey
  const handleEndTest = useCallback(() => {
    const ptId = activePlaytestGameIdRef.current;
    setShowSaves(false);
    if (!ptId || hasCompletedPlaytestSurvey()) {
      setReturnToMenuAfterSurvey(true);
      return;
    }
    recordPlaytestTestEnded(ptId, gameStateRef.current.turn, 'end_test');
    abandonActiveGameIfUnfinished();
    surveyPlaytestGameIdRef.current = ptId;
    setSurveyEndedBy('end_test');
    setShowPostGameSurvey(true);
  }, [abandonActiveGameIfUnfinished]);

  useEffect(() => {
    if (!returnToMenuAfterSurvey) return;
    setReturnToMenuAfterSurvey(false);
    handleLeaveMatch();
  }, [returnToMenuAfterSurvey, handleLeaveMatch]);

  const handleLoadSavedState = useCallback(
    (loaded: GameState, label: string) => {
      abandonActiveGameIfUnfinished();
      cancelRivalPlayback();
      clearMatchBannerTimer();
      setShowMatchBanner(false);
      clearTurnReport();
      setAlertPulse(null);
      setHappyBurst(null);
      setShowEndTurnNudge(false);
      setNudgeHighlightActive(false);
      setShowWinConditions(false);
      setSpreadYeastMode(false);
      setShowGameLog(false);
        setShowEvolve(false);
      setShowSaves(false);
      setShowFeedback(false);
      setUploadToast(null);
      lastRecordedLogKeyRef.current = '';
      rivalCloseToDomAlertedRef.current = isRivalCloseToDomination(loaded);
      activeGameLogIdRef.current = null;
      finalizedGameLogIdRef.current = null;
      const ptGameId = loaded.isGameOver
        ? null
        : resumeOrStartPlaytestGame(loaded, tutorialEnabled, isFirstGame);
      activePlaytestGameIdRef.current = ptGameId;
      finalizedPlaytestGameIdRef.current = null;
      surveyPlaytestGameIdRef.current = null;
      setPlaytestStatusVersion((v) => v + 1);
      setShowPostGameSurvey(false);
      turnLoggedForGameOverRef.current = false;
      turnStartTimeRef.current = Date.now();
      turnActionsRef.current = createEmptyPlayerTurnActions();
      turnPlayerBacteriaRef.current = createEmptyBacteriaEvents();
      setLogHistory([]);
      setHistory(loadHistory(loaded.seed, loaded.turn));
      setGameState({ ...loaded, lastEvent: `Loaded: ${label}` });
      setSeedDraft(String(loaded.seed));
      setSelectedKey(null);
      setHoveredHexInfo(null);
      setDishStep(null);
      setTutorial(
        loaded.turn > 1
          ? { ...createInitialTutorialState(), skipped: true }
          : createInitialTutorialState()
      );
      lastFocusedTipRef.current = null;
      setResetViewToken((n) => n + 1);
      setScreen('playing');
    },
    [
      abandonActiveGameIfUnfinished,
      cancelRivalPlayback,
      clearMatchBannerTimer,
      tutorialEnabled,
      isFirstGame,
    ]
  );

  const handleContinueAutosave = useCallback(() => {
    const auto = getAutosaveRecord();
    if (!auto) return;
    const restored = deserializeGameState(auto.state);
    if (!restored) return;
    handleLoadSavedState(restored, auto.meta.name);
  }, [handleLoadSavedState]);

  useEffect(() => {
    if (!gameState.isGameOver) setSurveyWaiting(false);
  }, [gameState.isGameOver]);

  // Automatically persist the active match to the autosave slot whenever the player has control
  useEffect(() => {
    if (screen !== 'playing' || isRivalTurn || dishStep !== null) return;
    saveToSlot('autosave', gameState);
  }, [screen, isRivalTurn, gameState, dishStep]);

  const startScreenAutosave = useMemo(
    () => (screen === 'start' ? getAutosaveRecord() : null),
    [screen, savesVersion]
  );
  const startScreenHasSaves = useMemo(
    () => (screen === 'start' ? hasAnySavedGames() : false),
    [screen, savesVersion]
  );

  const ownedCount = useMemo(
    () => countOwnedHexes(gameState.hexes),
    [gameState.hexes]
  );
  const habitableControl = useMemo(
    () => getHabitableControlSummary(gameState.hexes, gameState.mapType),
    [gameState.hexes, gameState.mapType]
  );
  const hasNonLand = useMemo(
    () => countNotLand(gameState, 'player') + countNotLand(gameState, 'rival') > 0,
    [gameState.hexes]
  );
  const currentMapDominationFraction = getDominationFraction(
    gameState.mapType,
    habitableControl.totalHabitable
  );
  const nextUpkeep = useMemo(() => getNextUpkeep(ownedCount), [ownedCount]);
  const turnIncome = useMemo(
    () =>
      calculateTurnIncome(
        gameState.hexes,
        gameState.playerTraits,
        gameState.playerMold,
        gameState.yeastCells,
        gameState.enzymes,
        gameState.mutations,
        gameState.rival.traits
      ),
    [
      gameState.hexes,
      gameState.playerTraits,
      gameState.playerMold,
      gameState.yeastCells,
      gameState.enzymes,
      gameState.mutations,
      gameState.rival.traits,
    ]
  );
  const playerYeastCount = useMemo(
    () => countColonyYeastCells(gameState.yeastCells, 'player'),
    [gameState.yeastCells]
  );
  const playerMaxYeastAlive = useMemo(
    () => getMaxYeastAlive(gameState.playerTraits),
    [gameState.playerTraits]
  );
  const playerScoreBreakdown = useMemo(
    () => getColonyScoreBreakdown(gameState, 'player'),
    [gameState]
  );
  const rivalScoreBreakdown = useMemo(
    () => getColonyScoreBreakdown(gameState, 'rival'),
    [gameState]
  );
  const playerHasFerment = useMemo(
    () => hasColonyTrait(gameState, 'player', 'ferment'),
    [gameState]
  );
  const playerCanFerment = useMemo(
    () => canFerment(gameState),
    [gameState]
  );
  const playerOverextended = useMemo(
    () => isColonyOverextended(gameState.hexes, 'player'),
    [gameState.hexes]
  );
  const rivalOverextended = useMemo(
    () => isColonyOverextended(gameState.hexes, 'rival'),
    [gameState.hexes]
  );
  const hasAffordableTrait = useMemo(
    () => hasAnyAffordableTrait(gameState, 'player'),
    [gameState]
  );
  const claimableKeys = useMemo(
    () => getClaimableHexKeys(gameState),
    [gameState]
  );

  const traitPreviewData = useMemo(() => {
    if (!showEvolve || !previewTrait) {
      return {
        highlightKeys: EMPTY_KEY_SET,
        supportDeltas: new Map<string, number>(),
        summary: null as string | null,
      };
    }

    const highlightKeys = new Set<string>();
    const supportDeltas = new Map<string, number>();
    let summary: string | null = null;
    const hexes = gameState.hexes;
    const baseTraits = gameState.playerTraits;
    const withTrait: TraitId[] = baseTraits.includes(previewTrait)
      ? [...baseTraits]
      : [...baseTraits, previewTrait];

    switch (previewTrait) {
      case 'apical_growth':
      case 'fairy_ring': {
        let boostedTargets = 0;
        for (const h of hexes.values()) {
          if (h.owner !== 'rival') continue;
          if (!isAdjacentToColony(hexes, h, 'player')) continue;
          const before = getAttackerPressure(
            hexes,
            'player',
            h,
            gameState.difficulty,
            baseTraits,
            gameState.rival.traits
          ).pressure;
          const after = getAttackerPressure(
            hexes,
            'player',
            h,
            gameState.difficulty,
            withTrait,
            gameState.rival.traits
          ).pressure;
          const delta = after - before;
          if (delta > 0) {
            boostedTargets += 1;
            highlightKeys.add(h.key);
            supportDeltas.set(h.key, delta);
          }
        }
        if (boostedTargets > 0) {
          summary = `Adds pressure on ${boostedTargets} enemy border ${boostedTargets === 1 ? 'hex' : 'hexes'} right now`;
        } else if (previewTrait === 'apical_growth') {
          for (const h of hexes.values()) {
            if (h.owner === 'player' && isAdjacentToColony(hexes, h, 'rival')) {
              highlightKeys.add(h.key);
            }
          }
          summary = 'Boosts pressure from your hexes 2 steps behind the border';
        } else {
          for (const h of hexes.values()) {
            if (h.owner !== 'player') continue;
            let touchesOutside = false;
            for (const d of HEX_DIRECTIONS) {
              const nb = hexes.get(hexKey(h.q + d.q, h.r + d.r));
              if (!nb || nb.owner !== 'player') {
                touchesOutside = true;
                break;
              }
            }
            if (touchesOutside) highlightKeys.add(h.key);
          }
          summary = 'Hexes 3 steps behind your border add +1 pressure per 4 hexes';
        }
        break;
      }

      case 'hyphal_fusion': {
        for (const k of claimableKeys) highlightKeys.add(k);
        summary = 'Joins your network cleanly; claim costs rise every 3 hexes instead of 2';
        break;
      }

      case 'invasive_hyphae': {
        let rivalBorder = 0;
        for (const h of hexes.values()) {
          if (h.owner === 'rival' && isAdjacentToColony(hexes, h, 'player')) {
            highlightKeys.add(h.key);
            rivalBorder += 1;
          }
        }
        summary =
          rivalBorder > 0
            ? `2 conquests per turn at 25% lower Sugar cost (${rivalBorder} enemy border hexes)`
            : '2 conquests per turn and 25% cheaper conquests';
        break;
      }

      case 'antibiotic_halo':
      case 'antibiotic_surge': {
        let anchors = 0;
        for (const h of hexes.values()) {
          if (h.owner === 'player' && (h.isCapital || h.district === 'brush')) {
            highlightKeys.add(h.key);
            anchors += 1;
          }
        }
        summary =
          previewTrait === 'antibiotic_halo'
            ? `Halos expand to range 2 around ${anchors} ${anchors === 1 ? 'Brush/Capital' : 'Brushes & Capital'}`
            : `All ${anchors} halos deal 2 damage per turn and slow enemy swarms`;
        break;
      }

      case 'melanin_wall':
      case 'mycotoxin': {
        let frontHexes = 0;
        for (const h of hexes.values()) {
          if (h.owner === 'player' && isAdjacentToColony(hexes, h, 'rival')) {
            highlightKeys.add(h.key);
            frontHexes += 1;
          }
        }
        summary =
          previewTrait === 'melanin_wall'
            ? `Reinforces ${frontHexes} frontline ${frontHexes === 1 ? 'hex' : 'hexes'} (+1 conquest margin needed)`
            : `Poisons ${frontHexes} border ${frontHexes === 1 ? 'hex' : 'hexes'} (rival pays +50% Sugar & half pressure)`;
        break;
      }

      case 'dimorphic_switch':
      case 'osmotic_yeast':
      case 'killer_yeast': {
        for (const y of gameState.yeastCells) {
          if (y.owner === 'player') highlightKeys.add(y.key);
        }
        for (const h of hexes.values()) {
          if (h.owner === 'rival' && isAdjacentToColony(hexes, h, 'player')) {
            highlightKeys.add(h.key);
          }
        }
        if (previewTrait === 'dimorphic_switch') {
          summary = 'Max 4 Yeast alive, 1st Yeast costs 0 upkeep, 1st Leech gives +3 support';
        } else if (previewTrait === 'osmotic_yeast') {
          summary =
            'Strong Leech: enemy hexes next to your Leech yeast produce a quarter instead of half.';
        } else {
          summary = `Yeast stacks up to ${CONFIG.killerYeastMaxStack} (+5 support) and your attacks on enemy yeast deal ${CONFIG.killerYeastAttackDamage} damage`;
        }
        break;
      }

      case 'ferment': {
        const capKey = hexKey(
          gameState.playerCapitalCoord.q,
          gameState.playerCapitalCoord.r
        );
        highlightKeys.add(capKey);
        summary = `Once per turn: spend ${CONFIG.fermentSugarCost} Sugar at your Capital for +${CONFIG.fermentSporeGain} Spores`;
        break;
      }

      case 'amylase_burst': {
        let crumbCount = 0;
        for (const h of hexes.values()) {
          if (h.owner === 'player' && h.terrain === 'crumb') {
            highlightKeys.add(h.key);
            crumbCount += 1;
          }
        }
        summary = `+${crumbCount} Sugar/turn from ${crumbCount} owned Crumb ${crumbCount === 1 ? 'hex' : 'hexes'}`;
        break;
      }

      case 'osmotolerance': {
        let unlockable = 0;
        for (const h of hexes.values()) {
          if (
            (h.terrain === 'jam_sea' || h.terrain === 'salt_field') &&
            h.owner !== 'player'
          ) {
            highlightKeys.add(h.key);
            unlockable += 1;
          }
        }
        summary = `Opens ${unlockable} Jam Sea & Salt Field ${unlockable === 1 ? 'hex' : 'hexes'} for your colony`;
        break;
      }

      case 'airborne_conidia': {
        let jumpTargets = 0;
        for (const h of hexes.values()) {
          if (h.owner !== null) continue;
          if (
            !isHabitableForColony(
              'player',
              h.terrain,
              withTrait,
              gameState.playerMold,
              gameState.enzymes
            )
          ) {
            continue;
          }
          if (isAdjacentToColony(hexes, h, 'player')) continue;
          if (isColonyWithinDistance(hexes, h, 'player', 2)) {
            highlightKeys.add(h.key);
            jumpTargets += 1;
          }
        }
        summary = `${jumpTargets} leap ${jumpTargets === 1 ? 'target' : 'targets'} reachable 2 hexes away`;
        break;
      }

      case 'citric_etch': {
        let adjacentCrust = 0;
        for (const h of hexes.values()) {
          if (h.terrain !== 'crust' || h.owner !== null) continue;
          if (isAdjacentToColony(hexes, h, 'player')) {
            highlightKeys.add(h.key);
            adjacentCrust += 1;
          }
        }
        if (adjacentCrust === 0) {
          for (const h of hexes.values()) {
            if (h.terrain === 'crust' && h.owner === null) {
              highlightKeys.add(h.key);
            }
          }
        }
        summary =
          adjacentCrust > 0
            ? `Dissolve ${adjacentCrust} adjacent Crust ${adjacentCrust === 1 ? 'hex' : 'hexes'} into Crumb`
            : 'Dissolve Crust barriers into claimable Crumb';
        break;
      }

      case 'rhizomorph_cords': {
        let boostedDistricts = 0;
        for (const h of hexes.values()) {
          if (
            h.owner === 'player' &&
            (h.district === 'pin_forest' ||
              h.district === 'dew_tap' ||
              h.district === 'spore_head')
          ) {
            highlightKeys.add(h.key);
            boostedDistricts += 1;
          }
        }
        summary =
          boostedDistricts > 0
            ? `Boosts ${boostedDistricts} resource ${boostedDistricts === 1 ? 'district' : 'districts'} (+1 yield each) & links colony`
            : 'Boosts every Pin Forest, Dew Tap & Spore Head by +1 yield';
        break;
      }
    }

    return { highlightKeys, supportDeltas, summary };
  }, [showEvolve, previewTrait, gameState, claimableKeys]);
  const affordableClaimableKeys = useMemo(
    () => getAffordableClaimableKeys(gameState, claimableKeys),
    [gameState, claimableKeys]
  );
  const conquerableKeys = useMemo(
    () => getConquerableHexKeysForColony(gameState, 'player'),
    [gameState]
  );
  const conquestBadges = useMemo(() => {
    const map = new Map<string, ConquestBadgeInfo>();
    if (gameState.isGameOver) return map;
    for (const hex of gameState.hexes.values()) {
      if (hex.owner !== 'rival') continue;
      if (!isAdjacentToColony(gameState.hexes, hex, 'player')) continue;
      const readout = readConquest(gameState, hex.key);
      if (!readout) continue;
      map.set(hex.key, {
        support: readout.push,
        needed: readout.need,
        conquerable:
          readout.canConquer && gameState.resources.sugar >= readout.cost,
      });
    }
    return map;
  }, [gameState]);
  const settlingKeys = useMemo(() => {
    const result = new Set<string>();
    if (gameState.isGameOver) return result;
    const attacker: ColonyId = isRivalTurn ? 'rival' : 'player';
    for (const hex of gameState.hexes.values()) {
      if (
        hex.owner !== null &&
        hex.owner !== attacker &&
        isHexSettlingAgainst(gameState, hex, attacker)
      ) {
        result.add(hex.key);
      }
    }
    return result;
  }, [gameState, isRivalTurn]);
  const damagedKeys = useMemo(() => {
    const result = new Set<string>();
    if (gameState.isGameOver) return result;
    for (const hex of gameState.hexes.values()) {
      if (
        hex.owner !== null &&
        hex.damagedBy &&
        isHexDamagedBy(gameState, hex, hex.damagedBy)
      ) {
        result.add(hex.key);
      }
    }
    return result;
  }, [gameState]);
  const wornLevels = useMemo(() => {
    const map = new Map<string, number>();
    for (const hex of gameState.hexes.values()) {
      const n = getHexWornLevel(hex, gameState.turn);
      if (n >= 1) map.set(hex.key, n);
    }
    return map;
  }, [gameState.hexes, gameState.turn]);
  const lockedFoodKeys = useMemo(() => {
    const result = new Set<string>();
    for (const hex of gameState.hexes.values()) {
      if (hex.owner !== null) continue;
      if (getRequiredEnzymeForTerrain(hex.terrain) === null) continue;
      if (
        !isHabitableForColony(
          'player',
          hex.terrain,
          gameState.playerTraits,
          gameState.playerMold,
          gameState.enzymes
        )
      ) {
        result.add(hex.key);
      }
    }
    return result;
  }, [
    gameState.hexes,
    gameState.playerTraits,
    gameState.playerMold,
    gameState.enzymes,
  ]);
  const spreadableLeechKeys = useMemo(
    () =>
      isRivalTurn || gameState.isGameOver
        ? EMPTY_KEY_SET
        : getSpreadableYeastHexKeys(gameState, 'leech'),
    [gameState, isRivalTurn]
  );
  const spreadableBiofilmKeys = useMemo(
    () =>
      isRivalTurn || gameState.isGameOver
        ? EMPTY_KEY_SET
        : getSpreadableYeastHexKeys(gameState, 'biofilm'),
    [gameState, isRivalTurn]
  );
  // Both sides of the border light up at once: the hex you tap decides the strain
  const spreadableYeastKeys = useMemo(
    () => new Set([...spreadableLeechKeys, ...spreadableBiofilmKeys]),
    [spreadableLeechKeys, spreadableBiofilmKeys]
  );
  const hasAnySpreadableYeast =
    spreadableLeechKeys.size > 0 || spreadableBiofilmKeys.size > 0;

  useEffect(() => {
    if (spreadYeastMode && !hasAnySpreadableYeast) {
      setSpreadYeastMode(false);
    }
  }, [spreadYeastMode, hasAnySpreadableYeast]);

  // Animate Race Bar counts whenever territory totals change
  useEffect(() => {
    const prev = prevRaceCountsRef.current;
    if (
      screen === 'playing' &&
      (prev.player !== habitableControl.playerHabitable ||
        prev.rival !== habitableControl.rivalHabitable)
    ) {
      if (prev.player > 0 || prev.rival > 0) {
        setRaceBarPopToken((n) => n + 1);
      }
      prevRaceCountsRef.current = {
        player: habitableControl.playerHabitable,
        rival: habitableControl.rivalHabitable,
      };
    }
  }, [
    screen,
    habitableControl.playerHabitable,
    habitableControl.rivalHabitable,
  ]);

  const selectedHex = selectedKey
    ? gameState.hexes.get(selectedKey) ?? null
    : null;

  const selectedDef = selectedHex
    ? getTerrainDefinition(selectedHex.terrain)
    : null;




  const selectedCanClaim = selectedHex
    ? canClaimHex(gameState, selectedHex.key)
    : false;

  const selectedCanBuild = selectedHex
    ? canBuildDistrictOnHex(gameState, selectedHex.key)
    : false;




  const pressureHighlightKeys = useMemo(() => {
    if (!selectedHex || gameState.isGameOver) return EMPTY_KEY_SET;
    if (selectedHex.owner === 'player') {
      const targets = getPressureTargetKeysFromHex(
        gameState.hexes,
        'player',
        selectedHex,
        gameState.playerTraits
      );
      return targets.length > 0 ? new Set(targets) : EMPTY_KEY_SET;
    }
    if (selectedHex.owner === 'rival') {
      const info = getAttackerPressure(
        gameState.hexes,
        'player',
        selectedHex,
        gameState.difficulty,
        gameState.playerTraits,
        gameState.rival.traits
      );
      return info.sourceKeys.length > 0
        ? new Set(info.sourceKeys)
        : EMPTY_KEY_SET;
    }
    return EMPTY_KEY_SET;
  }, [
    gameState.hexes,
    gameState.difficulty,
    gameState.playerTraits,
    gameState.rival.traits,
    gameState.isGameOver,
    selectedHex,
  ]);










  // Debug "New map" keeps the current match's molds, difficulty and map type
  const handleNewMap = useCallback(() => {
    abandonActiveGameIfUnfinished();
    cancelRivalPlayback();
    setShowEvolve(false);
    clearTurnReport();
    setAlertPulse(null);
    setSpreadYeastMode(false);
    setShowGameLog(false);
    rivalCloseToDomAlertedRef.current = false;
    lastRecordedLogKeyRef.current = '';
    setLogHistory([]);
    const curr = gameStateRef.current;
    const nextSeed = generateRandomSeed(curr.seed);
    const nextState = startMatchWithOptions(
      nextSeed,
      curr.playerMold,
      curr.rival.mold,
      curr.difficulty,
      curr.mapType
    );
    setGameState(nextState);
    activeGameLogIdRef.current = startGameLogEntry(nextState);
    finalizedGameLogIdRef.current = null;
    activePlaytestGameIdRef.current = startPlaytestGame(
      nextState,
      tutorialEnabled,
      isFirstGame
    );
    finalizedPlaytestGameIdRef.current = null;
    surveyPlaytestGameIdRef.current = null;
    setShowPostGameSurvey(false);
    setShowEndTurnNudge(false);
    setNudgeHighlightActive(false);
    setPlaytestStatusVersion((v) => v + 1);
    lastActivityAtRef.current = Date.now();
    turnLoggedForGameOverRef.current = false;
    turnStartTimeRef.current = Date.now();
    turnActionsRef.current = createEmptyPlayerTurnActions();
    turnPlayerBacteriaRef.current = createEmptyBacteriaEvents();
    setDishStep(null);
    setTutorial(createInitialTutorialState());
    lastFocusedTipRef.current = null;
    setSeedDraft(String(nextSeed));
    setSelectedKey(null);
    setResetViewToken((n) => n + 1);
  }, [
    abandonActiveGameIfUnfinished,
    cancelRivalPlayback,
    tutorialEnabled,
    isFirstGame,
  ]);

  const handleLoadSeed = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const curr = gameStateRef.current;
      const parsed = Number.parseInt(seedDraft.trim(), 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setSeedDraft(String(curr.seed));
        return;
      }
      abandonActiveGameIfUnfinished();
      cancelRivalPlayback();
      setShowEvolve(false);
      clearTurnReport();
      setAlertPulse(null);
      setSpreadYeastMode(false);
      setShowGameLog(false);
        rivalCloseToDomAlertedRef.current = false;
      lastRecordedLogKeyRef.current = '';
      setLogHistory([]);
      const nextState = startMatchWithOptions(
        parsed,
        curr.playerMold,
        curr.rival.mold,
        curr.difficulty,
        curr.mapType
      );
      setGameState(nextState);
      activeGameLogIdRef.current = startGameLogEntry(nextState);
      finalizedGameLogIdRef.current = null;
      activePlaytestGameIdRef.current = startPlaytestGame(
        nextState,
        tutorialEnabled,
        isFirstGame
      );
      finalizedPlaytestGameIdRef.current = null;
      surveyPlaytestGameIdRef.current = null;
      setShowPostGameSurvey(false);
      setShowEndTurnNudge(false);
      setNudgeHighlightActive(false);
      setPlaytestStatusVersion((v) => v + 1);
      lastActivityAtRef.current = Date.now();
      turnLoggedForGameOverRef.current = false;
      turnStartTimeRef.current = Date.now();
      turnActionsRef.current = createEmptyPlayerTurnActions();
      turnPlayerBacteriaRef.current = createEmptyBacteriaEvents();
      setDishStep(null);
      setTutorial(createInitialTutorialState());
      lastFocusedTipRef.current = null;
      setSeedDraft(String(parsed));
      setSelectedKey(null);
      setResetViewToken((n) => n + 1);
    },
    [
      seedDraft,
      abandonActiveGameIfUnfinished,
      cancelRivalPlayback,
      tutorialEnabled,
      isFirstGame,
    ]
  );

  const handleFindRival = useCallback(() => {
    const cap = gameStateRef.current.rival.capitalCoord;
    setFocusTarget((prev) => ({
      coord: { q: cap.q, r: cap.r },
      token: (prev?.token ?? 0) + 1,
    }));
  }, []);

  /** A second tap on a hex that was hit a moment ago, before its new button could be read. */
  const isStrayHit = (key: string) =>
    lastHitRef.current?.key === key &&
    tapTime() - lastHitRef.current.at < DOUBLE_TAP_GUARD_MS;

  const handleClaimSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn || isStrayHit(selectedKey)) return;
    if (!allowInDish('claim', selectedKey)) return;
    lastBoardActionAtRef.current = performance.now();
    notePlayerActivity();
    const current = gameStateRef.current;
    const next = claimHex(current, selectedKey);
    if (next === current) return;
    turnActionsRef.current.claims += 1;
    const msSinceTurnStart = Math.max(
      0,
      Math.round(Date.now() - turnStartTimeRef.current)
    );
    const ptId = activePlaytestGameIdRef.current;
    appendPlaytestEvents(
      ptId,
      diffGameStatesForEvents(current, next, {
        turn: current.turn,
        actorSide: 'player',
        msSinceTurnStart,
      })
    );
    recordPlayerAction({
      turn: current.turn,
      type: 'claim',
      key: selectedKey,
      sugarCost: Math.max(0, current.resources.sugar - next.resources.sugar),
      moistureCost: Math.max(
        0,
        current.resources.moisture - next.resources.moisture
      ),
      sporeCost: 0,
    });
    setGameState(next);
    playSound('claim');
    // In the tutorial the card would open its build grid over the next glowing hex
    if (dishStepRef.current !== null && FIRST_DISH_STEPS[dishStepRef.current].id === 'grow') {
      setSelectedKey(null);
    }
    setNudgeHighlightActive(false);

    setTutorial((prev) =>
      prev.hasClaimed ? prev : { ...prev, hasClaimed: true }
    );
  }, [
    selectedKey,
    isRivalTurn,
    recordPlayerAction,
    notePlayerActivity,
    allowInDish,
  ]);

  const handleConquerSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn || isStrayHit(selectedKey)) return;
    if (!allowInDish('conquer', selectedKey)) return;
    lastBoardActionAtRef.current = performance.now();
    notePlayerActivity();
    const current = gameStateRef.current;
    const next = conquerHex(current, selectedKey);
    if (next === current) return;
    turnActionsRef.current.conquests += 1;
    const msSinceTurnStart = Math.max(
      0,
      Math.round(Date.now() - turnStartTimeRef.current)
    );
    appendPlaytestEvents(
      activePlaytestGameIdRef.current,
      diffGameStatesForEvents(current, next, {
        turn: current.turn,
        actorSide: 'player',
        msSinceTurnStart,
      })
    );
    recordPlayerAction({
      turn: current.turn,
      type: 'conquer',
      key: selectedKey,
      sugarCost: Math.max(0, current.resources.sugar - next.resources.sugar),
      moistureCost: Math.max(
        0,
        current.resources.moisture - next.resources.moisture
      ),
      sporeCost: 0,
    });
    lastHitRef.current = { key: selectedKey, at: performance.now() };
    setGameState(next);
    playSound('conquer');
    const usedUp = current.yeastCells.some(
      (c) => c.key === selectedKey && c.owner === 'player' && c.turnsLeft > 1
    );
    if (usedUp && next.hexes.get(selectedKey)?.owner === 'player' && !next.isGameOver) {
      flash('Your Leech is done: the hex is yours');
    }
  }, [
    selectedKey,
    isRivalTurn,
    recordPlayerAction,
    notePlayerActivity,
    triggerDishWrongTap,
    flash,
  ]);

  const handleBuildDistrict = useCallback(
    (district: DistrictType) => {
      if (!selectedKey || isRivalTurn) return;
      // The build row opens right under the thumb that just claimed or conquered
      if (tapTime() - lastBoardActionAtRef.current < DOUBLE_TAP_GUARD_MS) return;
      if (!allowInDish('build', selectedKey)) return;
      notePlayerActivity();
      const current = gameStateRef.current;
      const next = buildDistrict(current, selectedKey, district);
      if (next === current) return;
      turnActionsRef.current.districts += 1;
      const msSinceTurnStart = Math.max(
        0,
        Math.round(Date.now() - turnStartTimeRef.current)
      );
      const ptId = activePlaytestGameIdRef.current;
      appendPlaytestEvents(
        ptId,
        diffGameStatesForEvents(current, next, {
          turn: current.turn,
          actorSide: 'player',
          msSinceTurnStart,
        })
      );
      recordPlayerAction({
        turn: current.turn,
        type: 'district',
        key: selectedKey,
        detail: district,
        sugarCost: Math.max(0, current.resources.sugar - next.resources.sugar),
        moistureCost: Math.max(
          0,
          current.resources.moisture - next.resources.moisture
        ),
        sporeCost: 0,
      });
      setGameState(next);
      playSound('build');

      setTutorial((prev) =>
        prev.hasBuilt ? prev : { ...prev, hasBuilt: true }
      );
    },
    [
      selectedKey,
      isRivalTurn,
      recordPlayerAction,
      notePlayerActivity,
      allowInDish,
    ]
  );

  const handleAttackSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn) return;
    if (!allowInDish('attack', selectedKey)) return;
    notePlayerActivity();
    const current = gameStateRef.current;
    const hadSwarm = current.swarms.some((s) => s.key === selectedKey);
    const next = attackBacteria(current, selectedKey);
    if (next === current) return;
    turnActionsRef.current.attacks += 1;
    const msSinceTurnStart = Math.max(
      0,
      Math.round(Date.now() - turnStartTimeRef.current)
    );
    appendPlaytestEvents(
      activePlaytestGameIdRef.current,
      diffGameStatesForEvents(current, next, {
        turn: current.turn,
        actorSide: 'player',
        msSinceTurnStart,
      })
    );

    const nextSwarmIds = new Set(next.swarms.map((s) => s.id));
    for (const prevSwarm of current.swarms) {
      if (!nextSwarmIds.has(prevSwarm.id)) {
        turnPlayerBacteriaRef.current.swarmsKilled.push('player');
      }
    }
    const nextNestIds = new Set(next.nests.map((n) => n.id));
    for (const prevNest of current.nests) {
      if (!nextNestIds.has(prevNest.id)) {
        turnPlayerBacteriaRef.current.nestsDestroyed.push(prevNest.key);
      }
    }

    recordPlayerAction({
      turn: current.turn,
      type: 'attack_bacteria',
      key: selectedKey,
      detail: hadSwarm ? 'swarm' : 'nest',
      sugarCost: getBacteriaAttackCostForColony(current, 'player'),
      moistureCost: 0,
      sporeCost: 0,
    });
    lastHitRef.current = { key: selectedKey, at: performance.now() };
    setGameState(next);
    playSound('hit');
    if (next.resources.spores > current.resources.spores) flash(next.lastEvent);
  }, [
    selectedKey,
    isRivalTurn,
    recordPlayerAction,
    notePlayerActivity,
    triggerDishWrongTap,
    flash,
  ]);

  const handleToggleSpreadYeast = useCallback(() => {
    if (isRivalTurn || gameStateRef.current.isGameOver) return;
    if (!allowInDish('yeast')) return;
    notePlayerActivity();
    const current = gameStateRef.current;
    if (!spreadYeastMode) {
      setYeastWhy(selectedKey === null ? null : readYeastRefusal(current, selectedKey));
    }
    if (!spreadYeastMode && getSpreadableYeastHexKeys(current).size === 0) {
      const max = getMaxYeastAlive(current.playerTraits);
      flash(
        current.playerYeastSpreadThisTurn >= CONFIG.yeastPerTurn
          ? 'Yeast: one a turn'
          : countColonyYeastCells(current.yeastCells, 'player') >= max
            ? `All ${max} yeast are out`
            : current.resources.sugar < CONFIG.yeastSpreadCost
              ? `Yeast costs ${CONFIG.yeastSpreadCost} Sugar`
              : 'No free border hex for yeast'
      );
      return;
    }
    setSpreadYeastMode((prev) => {
      const next = !prev;
      if (next) {
        setSelectedKey(null);
        setShowEvolve(false);
        setTutorial((t) =>
          t.activeTip === 11
            ? activateFromQueue(t, gameStateRef.current.turn)
            : t
        );
      }
      return next;
    });
  }, [isRivalTurn, spreadYeastMode, selectedKey, flash, notePlayerActivity, triggerDishWrongTap]);

  const handleSelectHex = useCallback(
    (key: string | null) => {
      notePlayerActivity();
      const dishIndex = dishStepRef.current;
      if (dishIndex !== null) {
        const dish = FIRST_DISH_STEPS[dishIndex];
        const isFree = dish.id === 'win';
        const isTarget =
          key !== null && dish.targets(gameStateRef.current).includes(key);
        if (!isFree && !isTarget) {
          triggerDishWrongTap();
          return;
        }
        // Yeast steps: the button comes first, then the hex
        if (!isFree && dish.uiTarget === 'yeast' && !spreadYeastMode) {
          triggerDishWrongTap();
          return;
        }
      }

      if (spreadYeastMode) {
        if (key !== null && !isRivalTurn && spreadableYeastKeys.has(key)) {
          const current = gameStateRef.current;
          const strain: YeastStrain = yeastStrainForHex(current.hexes.get(key)!);
          const next = spreadYeast(current, key, strain);
          if (next !== current) {
            turnActionsRef.current.yeastSpread += 1;
            const msSinceTurnStart = Math.max(
              0,
              Math.round(Date.now() - turnStartTimeRef.current)
            );
            appendPlaytestEvents(
              activePlaytestGameIdRef.current,
              diffGameStatesForEvents(current, next, {
                turn: current.turn,
                actorSide: 'player',
                msSinceTurnStart,
              })
            );
            recordPlayerAction({
              turn: current.turn,
              type: 'yeast',
              key,
              detail: strain,
              sugarCost: CONFIG.yeastSpreadCost,
              moistureCost: 0,
              sporeCost: 0,
            });
            setGameState(next);
            playSound('yeast');
            setSpreadYeastMode(false);
            setSelectedKey(null);
            setTutorial((prev) =>
              prev.activeTip === 11
                ? activateFromQueue(prev, next.turn)
                : prev
            );
            return;
          }
        }
        setSpreadYeastMode(false);
        if (key === null) {
          setSelectedKey(null);
          return;
        }
        flash(readYeastRefusal(gameStateRef.current, key));
      }

      if (key !== null && !isRivalTurn) {
        const current = gameStateRef.current;
        const tappedHex = current.hexes.get(key);
        if (tappedHex && tappedHex.owner === 'rival' && !current.isGameOver) {
          const bd = getConquestBreakdown(current, 'player', key);
          if (bd && !bd.canConquerWithSugar && bd.blockedReason) {
            const msSinceTurnStart = Math.max(
              0,
              Math.round(Date.now() - turnStartTimeRef.current)
            );
            const blockedOnlyBySettling =
              bd.blockedCode === 'support' &&
              bd.settlingExtra > 0 &&
              bd.support >= bd.needed - bd.settlingExtra;
            recordPlaytestConquestBlocked(activePlaytestGameIdRef.current, {
              turn: current.turn,
              key,
              reason: bd.blockedReason,
              support: bd.support,
              needed: bd.needed,
              ...(blockedOnlyBySettling ? { settling: true } : {}),
              msSinceTurnStart,
            });
          }
        }
      }
      // Tapping the open hex again closes its card
      setSelectedKey((prev) => (prev === key ? null : key));
    },
    [
      spreadYeastMode,
      isRivalTurn,
      spreadableYeastKeys,
      affordableClaimableKeys,
      recordPlayerAction,
      notePlayerActivity,
      triggerDishWrongTap,
      flash,
    ]
  );

  const handleVisitMark = useCallback(
    (mark: BoardMark) => {
      if (!allowInDish('other')) return;
      setSelectedKey(null);
      setFocusTarget((prev) => ({
        coord: { ...mark.coord },
        token: (prev?.token ?? 0) + 1,
      }));
      setAlertPulse((prev) => ({
        key: mark.key,
        color:
          mark.tone === 'loss'
            ? '#ff5647'
            : mark.tone === 'threat'
              ? '#ffc163'
              : CONFIG.molds[gameStateRef.current.rival.mold].color,
        token: (prev?.token ?? 0) + 1,
      }));
    },
    [triggerDishWrongTap]
  );

  /** The first time one evolution makes the others of its kind dearer, say so. Not in First Dish. */
  const explainRisingPrices = useCallback((before: GameState, after: GameState) => {
    if (dishStepRef.current !== null) return;
    const coreUp = getEnzymeCost(after, 'player') - getEnzymeCost(before, 'player');
    if (coreUp > 0 && !wasTold('core_price')) {
      markTold('core_price');
      setEvolveNote(`Each Core you own adds ${coreUp} Spores to the price of the next food.`);
      return;
    }
    const owned = (s: GameState) =>
      s.playerTraits.filter((t) => CONFIG.traits[t].path !== 'digestion').length;
    if (owned(after) > owned(before) && !wasTold('path_price')) {
      markTold('path_price');
      setEvolveNote(
        `Each evolution below Core adds ${CONFIG.traitCostStep} Spores to the next one. Half of that at half price.`
      );
    }
  }, []);

  const handleBuyTrait = useCallback(
    (trait: TraitId) => {
      if (isRivalTurn) return;
      if (!allowInDish(trait === DISH_EVOLUTION ? 'evolve' : 'other')) return;
      notePlayerActivity();
      const current = gameStateRef.current;
      const next = buyTrait(current, trait);
      if (next === current) return;
      turnActionsRef.current.traits += 1;
      const msSinceTurnStart = Math.max(
        0,
        Math.round(Date.now() - turnStartTimeRef.current)
      );
      appendPlaytestEvents(
        activePlaytestGameIdRef.current,
        diffGameStatesForEvents(current, next, {
          turn: current.turn,
          actorSide: 'player',
          msSinceTurnStart,
        })
      );
      recordPlayerAction({
        turn: current.turn,
        type: 'trait',
        detail: trait,
        sugarCost: Math.max(0, current.resources.sugar - next.resources.sugar),
        moistureCost: Math.max(
          0,
          current.resources.moisture - next.resources.moisture
        ),
        sporeCost: Math.max(0, current.resources.spores - next.resources.spores),
      });
      explainRisingPrices(current, next);
      setGameState(next);
      playSound('evolve');
    },
    [isRivalTurn, recordPlayerAction, notePlayerActivity, triggerDishWrongTap]
  );

  const handleBuyEnzyme = useCallback(
    (enzyme: EnzymeId) => {
      if (isRivalTurn) return;
      if (!allowInDish('other')) return;
      notePlayerActivity();
      const current = gameStateRef.current;
      const next = buyEnzyme(current, enzyme);
      if (next === current) return;
      const msSinceTurnStart = Math.max(
        0,
        Math.round(Date.now() - turnStartTimeRef.current)
      );
      appendPlaytestEvents(
        activePlaytestGameIdRef.current,
        diffGameStatesForEvents(current, next, {
          turn: current.turn,
          actorSide: 'player',
          msSinceTurnStart,
        })
      );
      recordPlayerAction({
        turn: current.turn,
        type: 'enzyme',
        detail: enzyme,
        sugarCost: 0,
        moistureCost: 0,
        sporeCost: Math.max(0, current.resources.spores - next.resources.spores),
      });
      explainRisingPrices(current, next);
      setGameState(next);
      playSound('evolve');
    },
    [isRivalTurn, recordPlayerAction, notePlayerActivity, triggerDishWrongTap]
  );

  const handleBuyMutation = useCallback(
    (path: MutationPath) => {
      if (isRivalTurn) return;
      if (!allowInDish('other')) return;
      notePlayerActivity();
      const current = gameStateRef.current;
      const next = buyMutation(current, path);
      if (next === current) return;
      const msSinceTurnStart = Math.max(
        0,
        Math.round(Date.now() - turnStartTimeRef.current)
      );
      appendPlaytestEvents(
        activePlaytestGameIdRef.current,
        diffGameStatesForEvents(current, next, {
          turn: current.turn,
          actorSide: 'player',
          msSinceTurnStart,
        })
      );
      recordPlayerAction({
        turn: current.turn,
        type: 'mutation',
        detail: `${path}:${getColonyMutations(next, 'player')[path]}`,
        sugarCost: 0,
        moistureCost: 0,
        sporeCost: Math.max(0, current.resources.spores - next.resources.spores),
      });
      setGameState(next);
      playSound('evolve');
    },
    [isRivalTurn, recordPlayerAction, notePlayerActivity, triggerDishWrongTap]
  );

  const handleFerment = useCallback(() => {
    if (isRivalTurn) return;
    if (!allowInDish('other')) return;
    notePlayerActivity();
    const current = gameStateRef.current;
    const next = ferment(current);
    if (next === current) {
      flash(
        current.playerFermentedThisTurn
          ? 'Once a turn'
          : `Needs ${CONFIG.fermentSugarCost} Sugar`
      );
      return;
    }
    const msSinceTurnStart = Math.max(
      0,
      Math.round(Date.now() - turnStartTimeRef.current)
    );
    appendPlaytestEvents(
      activePlaytestGameIdRef.current,
      diffGameStatesForEvents(current, next, {
        turn: current.turn,
        actorSide: 'player',
        msSinceTurnStart,
      })
    );
    recordPlayerAction({
      turn: current.turn,
      type: 'ferment',
      detail: `+${CONFIG.fermentSporeGain} Spores`,
      sugarCost: CONFIG.fermentSugarCost,
      moistureCost: 0,
      sporeCost: 0,
    });
    setGameState(next);
    playSound('evolve');
  }, [isRivalTurn, recordPlayerAction, notePlayerActivity, triggerDishWrongTap, flash]);

  const executeEndTurn = useCallback(() => {
    const current = gameStateRef.current;
    if (current.isGameOver || isRivalTurn) return;
    notePlayerActivity();

    // Auto-dismiss Tip 5 if active
    setTutorial((prev) =>
      prev.activeTip === 5 ? activateFromQueue(prev, current.turn) : prev
    );

    endTurnFromRef.current = performance.now() + DOUBLE_TAP_GUARD_MS;
    const completedTurn = current.turn;
    const playerTurnSeconds = (Date.now() - turnStartTimeRef.current) / 1000;
    const actionsSnapshot: PlayerTurnActions = { ...turnActionsRef.current };
    const playerBacteriaSnapshot: TurnBacteriaEvents =
      turnPlayerBacteriaRef.current;
    const logId = activeGameLogIdRef.current;
    const ptId = activePlaytestGameIdRef.current;
    const inDish = dishStepRef.current !== null;

    recordPlayerAction({
      turn: completedTurn,
      type: 'end_turn',
      sugarCost: 0,
      moistureCost: 0,
      sporeCost: 0,
    });

    turnActionsRef.current = createEmptyPlayerTurnActions();
    turnPlayerBacteriaRef.current = createEmptyBacteriaEvents();

    cancelRivalPlayback();
    clearTurnReport();
    playSound('endTurn');
    setShowEvolve(false);
    setSpreadYeastMode(false);
    setNudgeHighlightActive(false);
    setSelectedKey(null);
    setIsRivalTurn(true);

    // 1. Rival's income, upkeep, and drought first
    const afterRivalStart = applyRivalStartOfTurn(current);
    if (ptId) {
      appendPlaytestEvents(
        ptId,
        diffGameStatesForEvents(current, afterRivalStart, {
          turn: completedTurn,
          actorSide: 'rival',
        })
      );
    }

    // 2. Plan all discrete rival AI actions so they animate one by one (~150 ms each)
    const rivalDecisions: RivalActionDecisionRecord[] = [];
    const rivalSteps = inDish
      ? planFirstDishRivalTurn(afterRivalStart)
      : planRivalTurnActions(afterRivalStart, (rec) => {
          rivalDecisions.push(rec);
        });

    // Record all rival actions (including top-5 considered candidates) into the game log & playtest log
    const { actions: rivalActionLogs, bacteria: rivalAttackBacteria } =
      buildRivalActionLogEntries(
        completedTurn,
        afterRivalStart,
        rivalSteps,
        rivalDecisions
      );
    if (logId && rivalActionLogs.length > 0) {
      appendGameLogActions(logId, rivalActionLogs);
    }
    if (ptId && rivalSteps.length > 0) {
      for (let i = 0; i < rivalSteps.length; i++) {
        const prevStep = i === 0 ? afterRivalStart : rivalSteps[i - 1];
        const nextStep = rivalSteps[i];
        appendPlaytestEvents(
          ptId,
          diffGameStatesForEvents(prevStep, nextStep, {
            turn: completedTurn,
            actorSide: 'rival',
            decision: rivalDecisions[i],
          })
        );
      }
    }

    // 3. Extract big rival events for banners & rival-dotted event log
    const { alerts: rivalAlerts, triggeredCloseToDom } =
      extractRivalAlertsFromSteps(
        current,
        afterRivalStart,
        rivalSteps,
        rivalCloseToDomAlertedRef.current
      );
    if (triggeredCloseToDom) {
      rivalCloseToDomAlertedRef.current = true;
    }

    setGameState(afterRivalStart);

    const timers: number[] = [];
    const delay = CONFIG.aiActionDelayMs;

    rivalSteps.forEach((stepState, idx) => {
      const tid = window.setTimeout(() => {
        setGameState(stepState);
      }, (idx + 1) * delay);
      timers.push(tid);
    });

    const finalRivalState =
      rivalSteps.length > 0
        ? rivalSteps[rivalSteps.length - 1]
        : afterRivalStart;

    const finishDelay =
      (rivalSteps.length > 0 ? rivalSteps.length + 1 : 1) * delay;

    const rivalName = CONFIG.molds[current.rival.mold].name;
    const notableRivalEvent = [...rivalSteps]
      .reverse()
      .map((s) => s.lastEvent)
      .find(
        (ev) =>
          ev === `${rivalName} conquered a hex` ||
          ev === `${rivalName} destroyed a nest` ||
          (ev !== null && ev.startsWith(`${rivalName} evolved `)) ||
          (ev !== null && ev.startsWith(`${rivalName} released `)) ||
          (ev !== null && ev.startsWith(`${rivalName} mutated: `))
      );

    const finishTid = window.setTimeout(() => {
      const logTurn = finalRivalState.isGameOver
        ? finalRivalState.turn
        : finalRivalState.turn + 1;

      if (rivalAlerts.length > 0) {
        const alertLogEntries: EventLogEntry[] = rivalAlerts.map((a) => ({
          id: nextLogSeq++,
          turn: logTurn,
          text: a.text,
          isRivalAlert: true,
          coord: a.coord,
          key: a.key,
        }));
        setLogHistory((prev) => [...prev, ...alertLogEntries].slice(-40));
      }

      if (!finalRivalState.isGameOver) {
        const settled = finishTurnAfterRival(
          finalRivalState,
          inDish ? { forbidNestSpawn: true } : undefined
        );
        const finished = inDish ? tendFirstDish(settled) : settled;
        const report = buildTurnReport(current, finished, !wasTold('leech'));
        setTurnReport(report);
        setNotices(
          [
            ...report.notices.filter((n) => n.first),
            ...report.notices.filter((n) => n.tone === 'loss'),
            ...(triggeredCloseToDom ? [makeRivalNearGoalNotice(finished)] : []),
            ...report.notices.filter((n) => n.tone !== 'loss' && !n.first),
          ].slice(0, MAX_NOTICES)
        );
        setBoardMarks([...report.lost.map((l) => l.mark), ...report.threats]);
        if (report.lost.length > 0 && !finished.isGameOver) {
          setBruiseToken(Date.now());
          playSound('loss');
        }
        const phaseBacteria = extractBacteriaPhaseEvents(
          finalRivalState,
          finished
        );
        const turnBacteria = mergeBacteriaEvents(
          mergeBacteriaEvents(playerBacteriaSnapshot, rivalAttackBacteria),
          phaseBacteria
        );
        if (ptId) {
          appendPlaytestEvents(
            ptId,
            diffGameStatesForEvents(finalRivalState, finished, {
              turn: completedTurn,
              actorSide: 'bacteria',
            })
          );
          recordPlaytestTurn(ptId, finished, completedTurn, playerTurnSeconds);
          // Save to Firestore at the END OF EVERY TURN with status "in_progress"
          if (!finished.isGameOver) {
            syncPlaytestAndRefresh(ptId);
          }
        }
        if (logId) {
          appendGameLogTurn(
            logId,
            finished,
            completedTurn,
            playerTurnSeconds,
            actionsSnapshot,
            turnBacteria
          );
          if (finished.isGameOver) {
            turnLoggedForGameOverRef.current = true;
          }
        }
        turnStartTimeRef.current = Date.now();

        const latestAlertText =
          rivalAlerts.length > 0
            ? rivalAlerts[rivalAlerts.length - 1].text
            : null;
        const rivalSummaryText: string | null =
          latestAlertText ?? notableRivalEvent ?? null;
        const keepRivalSummary =
          rivalSummaryText !== null &&
          (finished.lastEvent === null ||
            finished.lastEvent === finalRivalState.lastEvent);
        const finalEventText: string | null = keepRivalSummary
          ? rivalSummaryText
          : finished.lastEvent;

        if (keepRivalSummary && latestAlertText) {
          lastRecordedLogKeyRef.current = `T${finished.turn}: ${latestAlertText}`;
        }

        setGameState(
          finalEventText !== finished.lastEvent
            ? { ...finished, lastEvent: finalEventText }
            : finished
        );

      } else {
        if (ptId) {
          recordPlaytestTurn(
            ptId,
            finalRivalState,
            completedTurn,
            playerTurnSeconds
          );
        }
        if (logId) {
          const turnBacteria = mergeBacteriaEvents(
            playerBacteriaSnapshot,
            rivalAttackBacteria
          );
          appendGameLogTurn(
            logId,
            finalRivalState,
            completedTurn,
            playerTurnSeconds,
            actionsSnapshot,
            turnBacteria
          );
        }
        turnLoggedForGameOverRef.current = true;
      }
      rivalTimersRef.current = [];
      setIsRivalTurn(false);
    }, finishDelay);
    timers.push(finishTid);

    rivalTimersRef.current = timers;
  }, [
    isRivalTurn,
    tutorialEnabled,
    isFirstGame,
    cancelRivalPlayback,
    recordPlayerAction,
    notePlayerActivity,
    syncPlaytestAndRefresh,
    clearTurnReport,
  ]);

  const handleEndTurn = useCallback(() => {
    if (gameStateRef.current.isGameOver || isRivalTurn) return;
    // The second half of a double tap on START or on END TURN itself would throw a whole turn away
    if (tapTime() < endTurnFromRef.current) return;
    if (!allowInDish('end_turn')) return;
    if (dishStepRef.current !== null) {
      executeEndTurn();
      return;
    }
    const nudgeTurnKey = `${activeGameLogIdRef.current ?? ''}:${gameStateRef.current.seed}:${gameStateRef.current.turn}`;
    if (
      !CONFIG.playtestMinimal &&
      affordableClaimableKeys.size > 0 &&
      !isEndTurnNudgeDisabled() &&
      endTurnNudgeDismissedKeyRef.current !== nudgeTurnKey
    ) {
      setShowEndTurnNudge(true);
      return;
    }
    executeEndTurn();
  }, [
    isRivalTurn,
    affordableClaimableKeys.size,
    executeEndTurn,
    triggerDishWrongTap,
  ]);

  const handleEndTurnNudgeKeepPlaying = useCallback(
    (dontRemind: boolean) => {
      const nudgeTurnKey = `${activeGameLogIdRef.current ?? ''}:${gameStateRef.current.seed}:${gameStateRef.current.turn}`;
      endTurnNudgeDismissedKeyRef.current = nudgeTurnKey;
      if (dontRemind) {
        setEndTurnNudgeDisabled(true);
      }
      recordPlaytestEndTurnNudge(activePlaytestGameIdRef.current, {
        turn: gameStateRef.current.turn,
        claimableHexes: affordableClaimableKeys.size,
        sugar: gameStateRef.current.resources.sugar,
        choice: dontRemind ? 'dont_remind' : 'keep',
      });
      setShowEndTurnNudge(false);
      triggerNudgeHighlight();
    },
    [affordableClaimableKeys.size, triggerNudgeHighlight]
  );

  const handleEndTurnNudgeEndAnyway = useCallback(
    (dontRemind: boolean) => {
      const nudgeTurnKey = `${activeGameLogIdRef.current ?? ''}:${gameStateRef.current.seed}:${gameStateRef.current.turn}`;
      endTurnNudgeDismissedKeyRef.current = nudgeTurnKey;
      if (dontRemind) {
        setEndTurnNudgeDisabled(true);
      }
      recordPlaytestEndTurnNudge(activePlaytestGameIdRef.current, {
        turn: gameStateRef.current.turn,
        claimableHexes: affordableClaimableKeys.size,
        sugar: gameStateRef.current.resources.sugar,
        choice: dontRemind ? 'dont_remind' : 'end',
      });
      setShowEndTurnNudge(false);
      executeEndTurn();
    },
    [affordableClaimableKeys.size, executeEndTurn]
  );

  const handleRaceBarClick = useCallback(() => {
    if (!allowInDish('other')) return;
    recordPlaytestRaceBarTap(activePlaytestGameIdRef.current);
    setShowWinConditions(true);
  }, [triggerDishWrongTap]);

  const handleSkipTurns = useCallback(() => {
    cancelRivalPlayback();
    clearTurnReport();
    setSpreadYeastMode(false);
    setGameState((prev) => advanceTurnsInstant(prev, CONFIG.debugSkipTurns));
  }, [cancelRivalPlayback]);

  const handleAddSugar = useCallback(() => {
    if (isRivalTurn) return;
    setGameState((prev) => addDebugSugar(prev, CONFIG.debugSugarGrant));
  }, [isRivalTurn]);

  const handleSpawnSwarms = useCallback(() => {
    if (isRivalTurn) return;
    setGameState((prev) => debugSpawnAllSwarms(prev));
  }, [isRivalTurn]);

  const playerMoldDef = getMoldDefinition(gameState.playerMold);
  const rivalMoldDef = getMoldDefinition(gameState.rival.mold);

  const seedChanged = seedDraft.trim() !== String(gameState.seed);
  const playerNet = useMemo(() => readPlayerNet(gameState), [gameState]);
  const moistureForecast = useMemo(() => readMoisture(gameState), [gameState]);
  const goalHexes = Math.ceil(
    habitableControl.totalHabitable * currentMapDominationFraction
  );
  const evolveReadiness = useMemo(() => readEvolveReadiness(gameState), [gameState]);
  const isRipe = useMemo(
    () =>
      !isRivalTurn &&
      !hasUsefulMoves(gameState, affordableClaimableKeys, conquerableKeys),
    [gameState, isRivalTurn, affordableClaimableKeys, conquerableKeys]
  );
  const bordersTouch = conquestBadges.size > 0;

  // Hexes per turn for the end screen
  useEffect(() => {
    if (screen !== 'playing' || isRivalTurn) return;
    const point: HistoryPoint = {
      turn: gameState.turn,
      you: habitableControl.playerHabitable,
      rival: habitableControl.rivalHabitable,
    };
    setHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.turn > point.turn) return [point];
      if (last && last.turn === point.turn) return [...prev.slice(0, -1), point];
      return [...prev, point];
    });
  }, [screen, isRivalTurn, gameState.turn, gameState.seed, habitableControl]);
  useEffect(() => {
    if (screen === 'playing' && history.length > 0) saveHistory(gameState.seed, history);
  }, [screen, gameState.seed, history]);

  useEffect(() => {
    if (screen !== 'playing' || !gameState.isGameOver || isRivalTurn) return;
    clearTurnReport();
    playSound(gameState.winner === 'player' ? 'win' : 'lose');
  }, [screen, gameState.isGameOver, gameState.winner, isRivalTurn, clearTurnReport]);

  // Music: the electrodes sit in the player's colony, so the board plays it
  useEffect(() => {
    if (isAdminRoute || (screen !== 'start' && gameState.isGameOver)) setMusicPulse(null);
    else if (screen === 'start') setMusicPulse(getSetupPulse(selectedPlayerMold));
    else {
      const landToWin = habitableControl.totalHabitable * currentMapDominationFraction;
      setMusicPulse(getColonyPulse(gameState, habitableControl.playerHabitable / Math.max(1, landToWin)));
    }
  }, [isAdminRoute, screen, selectedPlayerMold, gameState, habitableControl, currentMapDominationFraction]);

  // Contextual tutorial tips (never during First Dish)
  useEffect(() => {
    if (
      CONFIG.playtestMinimal ||
      screen !== 'playing' ||
      !tutorialEnabled ||
      tutorial.skipped ||
      dishStep !== null ||
      showMatchBanner ||
      isRivalTurn ||
      gameState.isGameOver ||
      showEvolve ||
      showSaves ||
      showGameLog ||
      showFieldGuide ||
      showFeedback ||
      showWelcome ||
      showEndTurnNudge ||
      showWinConditions ||
      showOnboardingCards
    ) {
      return;
    }

    const nearbySwarm = findClosestSwarmWithinRange(
      gameState,
      CONFIG.tutorialSwarmWarnRange
    );
    const frontlineCoord = findFrontlineRivalCoord(gameState);

    setTutorial((prev) => {
      if (prev.skipped) return prev;
      let next = prev;
      let changed = false;

      // Tip 4 expires after CONFIG.tutorialBuildTipMaxTurns turns if player hasn't built yet
      if (
        next.activeTip === 4 &&
        next.tip4ShownTurn !== null &&
        gameState.turn >= next.tip4ShownTurn + CONFIG.tutorialBuildTipMaxTurns
      ) {
        next = activateFromQueue(next, gameState.turn);
        changed = true;
      }

      // Tip 1: Match start
      if (!next.shownTips.includes(1) && next.activeTip === null) {
        return {
          ...next,
          activeTip: 1,
          shownTips: [...next.shownTips, 1],
        };
      }

      // If a tip is currently showing, wait until it closes (only one tip at a time)
      if (next.activeTip !== null) {
        return changed ? next : prev;
      }

      // Pop any priority-queued opening tip (e.g. Tip 4 or Tip 5) first
      if (next.queue.length > 0) {
        return activateFromQueue(next, gameState.turn);
      }

      // Evaluate situational tips live once opening intro (Tips 1 & 2) has run
      if (!next.shownTips.includes(2)) {
        return changed ? next : prev;
      }

      const showNow = (
        tipId: TutorialTipId,
        extra: Partial<TutorialMatchState> = {}
      ): TutorialMatchState => ({
        ...next,
        ...extra,
        activeTip: tipId,
        shownTips: [...next.shownTips, tipId],
        tip9ShownTurn: tipId === 9 ? gameState.turn : next.tip9ShownTurn,
      });

      // Tip 7: First time a swarm is within 3 hexes of player colony
      if (nearbySwarm && !next.shownTips.includes(7)) {
        return showNow(7, {
          swarmId: nearbySwarm.id,
          swarmCoord: { q: nearbySwarm.q, r: nearbySwarm.r },
        });
      }

      // Tip 6: Moisture < 6 OR Moisture income <= upkeep (after first build or turn 2+)
      if (
        !next.shownTips.includes(6) &&
        (gameState.resources.moisture < CONFIG.tutorialLowMoistureThreshold ||
          (turnIncome.moisture <= nextUpkeep &&
            (gameState.turn >= 2 || next.hasBuilt)))
      ) {
        return showNow(6);
      }

      // Tip 8: First time player can afford a trait
      if (hasAffordableTrait && !next.shownTips.includes(8)) {
        return showNow(8);
      }

      // Tip 9: First time player colony touches rival's
      if (frontlineCoord && !next.shownTips.includes(9)) {
        return showNow(9, { frontlineCoord });
      }

      // Tip 10: One turn after tip 9, or on turn 12 if not shown yet
      if (
        !next.shownTips.includes(10) &&
        ((next.tip9ShownTurn !== null &&
          gameState.turn >=
            next.tip9ShownTurn + CONFIG.tutorialVictoryAfterFrontlineTurns) ||
          gameState.turn >= CONFIG.tutorialVictoryFallbackTurn)
      ) {
        return showNow(10);
      }

      // Tip 11: First time player can spread yeast on a border hex
      if (spreadableYeastKeys.size > 0 && !next.shownTips.includes(11)) {
        return showNow(11);
      }

      return changed ? next : prev;
    });
  }, [
    screen,
    tutorialEnabled,
    tutorial.skipped,
    tutorial.activeTip,
    dishStep,
    showMatchBanner,
    isRivalTurn,
    gameState,
    showEvolve,
    showSaves,
    showGameLog,
    showFieldGuide,
    showFeedback,
    showWelcome,
    showEndTurnNudge,
    showWinConditions,
    showOnboardingCards,
    turnIncome.moisture,
    nextUpkeep,
    hasAffordableTrait,
    spreadableYeastKeys.size,
  ]);

  // Gently pan to off-screen map targets when Tip 7 (swarm) or Tip 9 (front line) opens
  useEffect(() => {
    const activeTip = tutorial.activeTip;
    if (
      !tutorialEnabled ||
      tutorial.skipped ||
      screen !== 'playing' ||
      activeTip === null
    ) {
      lastFocusedTipRef.current = null;
      return;
    }
    if (lastFocusedTipRef.current === activeTip) return;
    lastFocusedTipRef.current = activeTip;

    let targetCoord: AxialCoord | null = null;
    if (activeTip === 7) {
      const liveSwarm = tutorial.swarmId
        ? gameState.swarms.find((s) => s.id === tutorial.swarmId)
        : null;
      targetCoord = liveSwarm
        ? { q: liveSwarm.q, r: liveSwarm.r }
        : tutorial.swarmCoord;
    } else if (activeTip === 9) {
      targetCoord = tutorial.frontlineCoord;
    }

    if (!targetCoord || !projectCoordRef.current) return;
    const proj = projectCoordRef.current(targetCoord);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isOffscreen =
      proj.x < 60 || proj.x > vw - 60 || proj.y < 120 || proj.y > vh - 140;
    if (isOffscreen) {
      setFocusTarget((prev) => ({
        coord: targetCoord!,
        token: (prev?.token ?? 0) + 1,
      }));
    }
  }, [
    tutorial.activeTip,
    tutorial.skipped,
    tutorial.swarmId,
    tutorial.swarmCoord,
    tutorial.frontlineCoord,
    tutorialEnabled,
    screen,
    gameState.swarms,
  ]);

  const handleTutorialGotIt = useCallback(() => {
    const turn = gameStateRef.current.turn;
    setTutorial((prev) => {
      if (prev.activeTip === 1) {
        const shownTips = prev.shownTips.includes(2)
          ? prev.shownTips
          : [...prev.shownTips, 2 as TutorialTipId];
        return {
          ...prev,
          activeTip: 2,
          shownTips,
          queue: prev.queue.filter((id) => id !== 2),
        };
      }
      if (prev.activeTip === 2) {
        if (!prev.hasClaimed && !prev.shownTips.includes(3)) {
          return {
            ...prev,
            activeTip: 3,
            shownTips: [...prev.shownTips, 3 as TutorialTipId],
            queue: prev.queue.filter((id) => id !== 3),
          };
        }
        if (prev.hasClaimed && !prev.hasBuilt && !prev.shownTips.includes(4)) {
          return {
            ...prev,
            activeTip: 4,
            shownTips: [...prev.shownTips, 4 as TutorialTipId],
            queue: prev.queue.filter((id) => id !== 4),
            tip4ShownTurn: turn,
          };
        }
      }
      return activateFromQueue(prev, turn);
    });
  }, []);

  const handleSkipTutorial = useCallback(() => {
    if (isFirstGame) return;
    recordPlaytestTutorialSkipped(activePlaytestGameIdRef.current);
    setDishStep(null);
    setSelectedKey(null);
    setTutorial((prev) => ({
      ...prev,
      skipped: true,
      activeTip: null,
      queue: [],
    }));
  }, [isFirstGame]);

  const handleToggleEvolve = useCallback(() => {
    if (!allowInDish('evolve')) return;
    const nextOpen = !showEvolve;
    setEvolveItem(null);
    setShowEvolve(nextOpen);
    if (nextOpen) {
      setTutorial((prev) =>
        prev.activeTip === 8
          ? activateFromQueue(prev, gameStateRef.current.turn)
          : prev
      );
    }
  }, [showEvolve, triggerDishWrongTap]);

  const handleOpenUnlock = useCallback(
    (enzyme: EnzymeId) => {
      if (!allowInDish('evolve')) return;
      setEvolveItem({ kind: 'enzyme', id: enzyme });
      setShowEvolve(true);
    },
    [triggerDishWrongTap]
  );

  const visibleTutorialTip: TutorialTipId | null =
    screen === 'playing' &&
    tutorialEnabled &&
    !tutorial.skipped &&
    dishStep === null &&
    !showMatchBanner &&
    !showEvolve &&
    !showSaves &&
    !showGameLog &&
    !showFieldGuide &&
    !showFeedback &&
    !showWelcome &&
    !showEndTurnNudge &&
    !showWinConditions &&
    !isRivalTurn &&
    !gameState.isGameOver &&
    !CONFIG.playtestMinimal
      ? tutorial.activeTip
      : null;

  const tutorialAnchor: TutorialAnchorSpec | null = useMemo(() => {
    if (visibleTutorialTip === null) return null;
    switch (visibleTutorialTip) {
      case 1:
        return {
          kind: 'map',
          mapCoord: gameState.playerCapitalCoord,
          preferredSide: 'top',
        };
      case 2:
        return {
          kind: 'dom',
          domRef: topBarRef,
          preferredSide: 'bottom',
        };
      case 3:
        if (selectedCanClaim) {
          return {
            kind: 'dom',
            domRef: claimBtnRef,
            preferredSide: 'top',
          };
        }
        return {
          kind: 'map',
          mapCoord:
            findBestClaimableCoord(gameState, claimableKeys) ??
            gameState.playerCapitalCoord,
          preferredSide: 'top',
        };
      case 4:
        if (selectedCanBuild) {
          return {
            kind: 'dom',
            domRef: buildGridRef,
            preferredSide: 'top',
          };
        }
        return {
          kind: 'map',
          mapCoord:
            findBestBuildableCoord(gameState) ?? gameState.playerCapitalCoord,
          preferredSide: 'top',
        };
      case 5:
        return {
          kind: 'dom',
          domRef: endTurnBtnRef,
          preferredSide: 'top',
        };
      case 6:
        return {
          kind: 'dom',
          domRef: moistureRef,
          fallbackDomRef: topBarRef,
          preferredSide: 'bottom',
        };
      case 7: {
        const liveSwarm = tutorial.swarmId
          ? gameState.swarms.find((s) => s.id === tutorial.swarmId)
          : null;
        const fallbackSwarm = findClosestSwarmWithinRange(
          gameState,
          CONFIG.tutorialSwarmWarnRange
        );
        const coord = liveSwarm
          ? { q: liveSwarm.q, r: liveSwarm.r }
          : fallbackSwarm
            ? { q: fallbackSwarm.q, r: fallbackSwarm.r }
            : tutorial.swarmCoord ?? gameState.playerCapitalCoord;
        return {
          kind: 'map',
          mapCoord: coord,
          preferredSide: 'top',
        };
      }
      case 8:
        return {
          kind: 'dom',
          domRef: evolveBtnRef,
          preferredSide: 'top',
        };
      case 9:
        return {
          kind: 'map',
          mapCoord:
            findFrontlineRivalCoord(gameState) ??
            tutorial.frontlineCoord ??
            gameState.playerCapitalCoord,
          preferredSide: 'top',
        };
      case 10:
        return {
          kind: 'dom',
          domRef: dominationBarRef,
          domXFraction: currentMapDominationFraction,
          preferredSide: 'bottom',
        };
      case 11:
        return {
          kind: 'dom',
          domRef: yeastBtnRef,
          preferredSide: 'top',
        };
    }
  }, [
    visibleTutorialTip,
    gameState,
    claimableKeys,
    selectedCanClaim,
    selectedCanBuild,
    currentMapDominationFraction,
    tutorial.swarmId,
    tutorial.swarmCoord,
    tutorial.frontlineCoord,
  ]);

  const dish = dishStep !== null ? FIRST_DISH_STEPS[dishStep] : null;
  // Said in the tutorial while the water number is red
  const waterIsRed =
    gameState.isDrought ||
    (moistureForecast.turnsLeft !== null && moistureForecast.turnsLeft <= 3);
  const dishWaterNote =
    dish !== null && waterIsRed && playerYeastCount > 0
      ? `Each living yeast drinks ${CONFIG.yeastUpkeepCost} Moisture a turn. Once dry, growing costs ×${CONFIG.droughtCostMultiplier} and hexes wither.`
      : null;

  // One pointer to a first building, once per player, in the first turns of a real match
  const canPointToBuilding =
    screen === 'playing' &&
    dish === null &&
    !gameState.isGameOver &&
    !isRivalTurn &&
    !showMatchBanner &&
    visibleTutorialTip === null &&
    gameState.turn <= CONFIG.tutorialBuildTipMaxTurns &&
    DISTRICT_ORDER.every((d) => gameState.districtsBuiltCount[d] === 0) &&
    findStep4BuildableKey(gameState) !== null;
  useEffect(() => {
    if (canPointToBuilding && !wasTold('first_building')) {
      setBuildHint(true);
      markTold('first_building');
    }
  }, [canPointToBuilding]);
  const showBuildHint = buildHint && canPointToBuilding;
  const handleShowFirstBuilding = () => {
    setBuildHint(false);
    const key = findStep4BuildableKey(gameStateRef.current);
    const hex = key ? gameStateRef.current.hexes.get(key) : null;
    if (!key || !hex) return;
    setFocusTarget((prev) => ({
      coord: { q: hex.q, r: hex.r },
      token: (prev?.token ?? 0) + 1,
    }));
    setSelectedKey(key);
  };

  /** A gated First Dish step: only the goal's own controls react. The last step is free play. */
  const isDishGated =
    screen === 'playing' &&
    dish !== null &&
    dish.id !== 'win' &&
    !gameState.isGameOver;
  const isEndTurnEnabledInTutorial =
    !isDishGated || dish?.uiTarget === 'end_turn';

  // Map hex keys highlighted by First Dish, the End Turn nudge, or contextual tips
  const tutorialHighlightKeys = useMemo(() => {
    if (screen !== 'playing' || gameState.isGameOver || isRivalTurn) {
      return EMPTY_KEY_SET;
    }
    if (dish) {
      // Yeast steps: first the button, then the hexes light up
      return dish.uiTarget === 'yeast' && !spreadYeastMode
        ? EMPTY_KEY_SET
        : new Set(dish.targets(gameState));
    }
    if (nudgeHighlightActive) {
      return affordableClaimableKeys;
    }
    // Non-locking target highlights for contextual tips
    if (visibleTutorialTip === 7) {
      const attackableSwarms = new Set<string>();
      for (const s of gameState.swarms) {
        if (canAttackHex(gameState, s.key)) {
          attackableSwarms.add(s.key);
        }
      }
      return attackableSwarms.size > 0 ? attackableSwarms : EMPTY_KEY_SET;
    }
    if (visibleTutorialTip === 9 && conquerableKeys.size > 0) {
      return conquerableKeys;
    }
    if (visibleTutorialTip === 11 && spreadableYeastKeys.size > 0) {
      return spreadableYeastKeys;
    }
    return EMPTY_KEY_SET;
  }, [
    screen,
    gameState,
    isRivalTurn,
    dish,
    spreadYeastMode,
    affordableClaimableKeys,
    nudgeHighlightActive,
    visibleTutorialTip,
    conquerableKeys,
    spreadableYeastKeys,
  ]);

  // Wide-screen floating action card positioned right next to the selected hex
  useEffect(() => {
    if (
      screen !== 'playing' ||
      !isWideScreen ||
      !selectedHex ||
      gameState.isGameOver
    ) {
      setFloatingCardPos(null);
      return;
    }

    let rafId = 0;
    let lastSig = '';
    const cardW = 328;
    const estH = selectedCanBuild ? 236 : 124;

    const updatePos = () => {
      if (!projectCoordRef.current) {
        rafId = requestAnimationFrame(updatePos);
        return;
      }
      const p = projectCoordRef.current({ q: selectedHex.q, r: selectedHex.r });
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const headerBottom =
        headerRef.current?.getBoundingClientRect().bottom ?? 108;
      const bottomHudTop =
        bottomHudRef.current?.getBoundingClientRect().top ?? vh - 96;

      let left = p.x + p.radiusPx + 18;
      if (left + cardW > vw - 14) {
        left = p.x - p.radiusPx - 18 - cardW;
      }
      left = Math.max(14, Math.min(vw - cardW - 14, left));

      let top = p.y - estH / 2;
      const minTop = headerBottom + 10;
      const maxTop = Math.max(minTop, bottomHudTop - estH - 12);
      top = Math.max(minTop, Math.min(maxTop, top));

      const sig = `${Math.round(left)},${Math.round(top)}`;
      if (sig !== lastSig) {
        lastSig = sig;
        setFloatingCardPos({ left: Math.round(left), top: Math.round(top) });
      }
      rafId = requestAnimationFrame(updatePos);
    };

    rafId = requestAnimationFrame(updatePos);
    return () => cancelAnimationFrame(rafId);
  }, [
    screen,
    isWideScreen,
    selectedHex,
    selectedCanBuild,
    gameState.isGameOver,
  ]);

  const renderGameLogModal = () => {
    if (!showGameLog) return null;
    const formatDate = (iso: string) => {
      try {
        const d = new Date(iso);
        return d.toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      } catch {
        return iso;
      }
    };
    const formatReason = (reason?: string) => {
      if (!reason) return 'Ended';
      if (reason === 'capture') return 'Capture';
      if (reason === 'domination') return 'Domination';
      if (reason === 'consumed') return 'Consumed';
      if (reason === 'time_up') return 'Time up';
      return reason;
    };
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-log-title"
        onClick={() => setShowGameLog(false)}
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0d12]/80 p-3 backdrop-blur-sm"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#121722] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div>
              <h2
                id="game-log-title"
                className="text-base font-bold tracking-tight text-white"
              >
                Game log
              </h2>
              <p className="text-[11px] text-slate-400">
                {gameLogEntries.length} recorded{' '}
                {gameLogEntries.length === 1 ? 'game' : 'games'}
                {cloudUser
                  ? ` · Synced (${cloudUser.email ?? 'Google'})`
                  : ' · Local only'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGameLog(false)}
              aria-label="Close game log"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sm text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              ✕
            </button>
          </div>

          <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.02] px-4 py-2.5">
            <button
              type="button"
              onClick={() =>
                downloadGameLogJson(gameLogEntries.slice().reverse())
              }
              disabled={gameLogEntries.length === 0}
              className="flex-1 rounded-lg border border-white/16 bg-white/8 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Export all (JSON)
            </button>
            <button
              type="button"
              onClick={handleCopyGameLog}
              disabled={gameLogEntries.length === 0}
              className="rounded-lg border border-white/16 bg-white/6 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {gameLogCopied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {!cloudUser && (
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2">
                <span className="text-[11px] text-slate-300">
                  Sign in with Google to view &amp; auto-save cloud games.
                </span>
                <button
                  type="button"
                  disabled={signingInFromGameLog}
                  onClick={() => void handleSignInFromGameLog()}
                  className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  {signingInFromGameLog ? 'Signing in…' : 'Sign in with Google'}
                </button>
              </div>
            )}
            {loadingCloudLogs && (
              <div className="mb-2.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-300">
                Loading cloud games…
              </div>
            )}
            {cloudLogError && (
              <div
                role="alert"
                className="mb-2.5 rounded-lg border border-rose-400/45 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200"
              >
                {cloudLogError}
              </div>
            )}
            {gameLogEntries.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No games logged yet. Start a match to begin recording.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {gameLogEntries.map((entry) => {
                  const pDef = getMoldDefinition(entry.playerMold);
                  const rDef = getMoldDefinition(entry.rivalMold);
                  const mapDef = getMapTypeDefinition(entry.map);
                  const diffDef = getDifficultyDefinition(entry.difficulty);
                  const lastTurn =
                    entry.endTurn ??
                    (entry.turns.length > 0
                      ? entry.turns[entry.turns.length - 1].turn
                      : 1);
                  const resultLabel = entry.finished
                    ? entry.winner === 'player'
                      ? `Victory · ${formatReason(entry.reason)} · T${lastTurn}`
                      : entry.winner === 'rival'
                        ? `Defeat · ${formatReason(entry.reason)} · T${lastTurn}`
                        : `Draw · T${lastTurn}`
                    : entry.reason === 'abandoned'
                      ? `Abandoned · T${lastTurn}`
                      : `Unfinished · T${lastTurn}`;
                  const resultClass = entry.finished
                    ? entry.winner === 'player'
                      ? 'text-emerald-300'
                      : entry.winner === 'rival'
                        ? 'text-rose-300'
                        : 'text-slate-300'
                    : 'text-slate-400';

                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-white/10 bg-[#0e131e] px-3 py-2.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="min-w-0 truncate text-xs font-semibold">
                          <span style={{ color: pDef.textColor }}>
                            {pDef.name}
                          </span>{' '}
                          <span className="text-slate-500">vs</span>{' '}
                          <span style={{ color: rDef.textColor }}>
                            {rDef.name}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">
                          {formatDate(entry.startedAt)}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px]">
                        <span className="text-slate-400">
                          {mapDef.label} · {diffDef.label}
                        </span>
                        <span className={`font-semibold ${resultClass}`}>
                          {resultLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const isEndScreen =
    screen === 'playing' && gameState.isGameOver && !isRivalTurn && dishStep === null;
  const renderUploadToast = () => {
    if (!uploadToast) return null;
    const onSetup = screen === 'start' && startView === 'setup';
    const waiting = uploadToast.kind === 'wait';
    if (waiting && !isEndScreen && !onSetup) return null;
    if (onSetup || waiting) {
      return (
        <div
          role="status"
          aria-live="polite"
          data-upload-note={uploadToast.kind}
          className={`pointer-events-none px-2 text-center text-[13px] font-semibold leading-snug ${
            uploadToast.kind === 'error'
              ? 'text-amber-200'
              : waiting
                ? 'text-[color:var(--ink-soft)]'
                : 'text-emerald-200'
          }`}
        >
          {uploadToast.text}
        </div>
      );
    }
    return (
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none ${
          isEndScreen
            ? ''
            : 'fixed left-1/2 top-[max(0.75rem,env(safe-area-inset-top))] z-50 -translate-x-1/2'
        } w-max max-w-[calc(100vw-1.5rem)] rounded-xl text-center border px-3.5 py-2 text-[13px] font-semibold shadow-xl backdrop-blur-md ${
          uploadToast.kind === 'error'
            ? 'border-amber-400/40 bg-[#1a1510]/95 text-amber-200'
            : 'border-emerald-400/35 bg-[#0f1c18]/95 text-emerald-200'
        }`}
      >
        {uploadToast.text}
      </div>
    );
  };

  const renderPlaytestOverlays = () => {
    const activeMoldDef =
      screen === 'playing'
        ? playerMoldDef
        : getMoldDefinition(selectedPlayerMold);
    return (
      <>
        <TesterConsentModal
          open={!playtestConsented}
          onAccept={handleAcceptPlaytestConsent}
        />
        <OnboardingCardsModal
          open={playtestConsented && showOnboardingCards}
          accentColor={activeMoldDef.color}
          accentContrastText={activeMoldDef.contrastText}
          mapType={screen === 'playing' ? gameState.mapType : selectedMapType}
          onStart={handleFinishOnboardingCards}
        />
        <HowToPlayGuide
          open={!CONFIG.playtestMinimal && playtestConsented && showHowToGuide}
          isReopen={howToGuideIsReopen}
          onClose={() => setShowHowToGuide(false)}
        />
        <PlaytestPanel
          visible={playtestConsented}
          isPlaying={screen === 'playing'}
          open={showTestPanel}
          onOpenChange={setShowTestPanel}
          showTrigger={!CONFIG.playtestMinimal}
          statusVersion={playtestStatusVersion}
          onOpenGuide={
            CONFIG.playtestMinimal
              ? undefined
              : () => {
                  setHowToGuideIsReopen(true);
                  setShowHowToGuide(true);
                }
          }
          onDataDeleted={handlePlaytestDataDeleted}
          onSyncComplete={() => setPlaytestStatusVersion((v) => v + 1)}
        />
        {CONFIG.playtestMinimal ? (
          <PlaytestSurveyV2Modal
            open={playtestConsented && showPostGameSurvey}
            endedBy={surveyEndedBy}
            draft={unfinishedSurvey?.draft ?? null}
            onProgress={handleSurveyProgress}
            onComplete={handleCompletePostGameSurvey}
          />
        ) : (
          <PostGameSurveyModal
            open={playtestConsented && showPostGameSurvey}
            onComplete={handleCompletePostGameSurvey}
          />
        )}
      </>
    );
  };

  // Android Back and the iPhone edge swipe: close what is open, else open the menu.
  // Pressed again with no touch in between, Back leaves as usual (the match is autosaved).
  const goBackRef = useRef<() => boolean>(() => false);
  goBackRef.current = () => {
    if (isAdminRoute || !playtestConsented) return false;
    if (showPostGameSurvey) return true;
    if (showTestPanel) setShowTestPanel(false);
    else if (showGameLog) setShowGameLog(false);
    else if (showSaves) setShowSaves(false);
    else if (screen !== 'playing') return false;
    else if (gameState.isGameOver) return true;
    else if (showWinConditions) setShowWinConditions(false);
    else if (showEvolve && previewTrait) setPreviewTrait(null);
    else if (showEvolve) setShowEvolve(false);
    else if (spreadYeastMode) setSpreadYeastMode(false);
    else if (selectedKey) setSelectedKey(null);
    else if (!isDishGated && !isRivalTurn) setShowSaves(true);
    return true;
  };
  useEffect(() => {
    let armed = window.history.state?.moldxBack === true;
    let hash = window.location.hash;
    // Browsers skip entries added without a touch, so one is added on the first touch after each Back
    const arm = () => {
      if (armed) return;
      try {
        window.history.pushState({ moldxBack: true }, '');
        armed = true;
        hash = window.location.hash;
      } catch {
        // A sandboxed page may refuse: Back then behaves as it always did
      }
    };
    const onPop = (e: PopStateEvent) => {
      const wasArmed = armed;
      armed = e.state?.moldxBack === true;
      // Forward, or a typed #admin, is not Back
      if (!wasArmed || armed || window.location.hash !== hash) return;
      if (!goBackRef.current()) window.history.back();
    };
    window.addEventListener('click', arm, true);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('click', arm, true);
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  if (isAdminRoute) {
    return (
      <AdminExportPage
        onExit={() => {
          if (typeof window !== 'undefined') {
            window.location.hash = '';
          }
          setIsAdminRoute(false);
        }}
      />
    );
  }

  if (screen === 'start') {
    const startMoldDef = getMoldDefinition(selectedPlayerMold);
    return (
      <>
        <StartScreen
          previewMap={preparedMap.map}
          playerMold={selectedPlayerMold}
          rivalChoice={rivalChoice}
          difficulty={selectedDifficulty}
          mapType={selectedMapType}
          tutorialEnabled={tutorialEnabled}
          isFirstGame={isFirstGame}
          isTouchDevice={isTouchDevice}
          devMode={devMode}
          reduceEffects={reduceEffects}
          autosave={startScreenAutosave}
          hasAnySaves={startScreenHasSaves}
          view={startView}
          onChangeView={setStartView}
          onPlayPress={handleLandingPlayPress}
          onSelectPlayerMold={handleSelectPlayerMold}
          onSelectRivalChoice={setRivalChoice}
          onSelectDifficulty={setSelectedDifficulty}
          onSelectMapType={handleSelectMapType}
          onToggleTutorial={handleToggleTutorial}
          onToggleDevMode={handleToggleDevMode}
          onOpenFieldGuide={
            CONFIG.playtestMinimal ? undefined : () => setShowFieldGuide(true)
          }
          onOpenHowToPlay={
            CONFIG.playtestMinimal
              ? undefined
              : () => {
                  setHowToGuideIsReopen(true);
                  setShowHowToGuide(true);
                }
          }
          onContinue={handleContinueAutosave}
          onOpenSaves={() => setShowSaves(true)}
          onOpenTestPanel={
            CONFIG.playtestMinimal && playtestConsented
              ? () => setShowTestPanel(true)
              : undefined
          }
          onStart={handleStartFromStartScreen}
          note={startView === 'setup' ? renderUploadToast() : undefined}
        />
        {showSaves && (
          <Suspense fallback={null}>
            <LazySaveModal
              open={showSaves}
              mode="start"
              currentState={null}
              accentColor={startMoldDef.color}
              accentTextColor={startMoldDef.textColor}
              accentContrastText={startMoldDef.contrastText}
              onLoadState={handleLoadSavedState}
              onSavesChanged={() => setSavesVersion((n) => n + 1)}
              onOpenGameLog={handleOpenGameLog}
              cloudUser={cloudUser}
              onClose={() => setShowSaves(false)}
            />
          </Suspense>
        )}
        {renderGameLogModal()}
        {startView !== 'setup' && renderUploadToast()}
        {showFieldGuide && (
          <Suspense fallback={null}>
            <LazyFieldGuide
              open={showFieldGuide}
              playerMold={selectedPlayerMold}
              currentMapType={selectedMapType}
              onTabViewed={(tab) =>
                recordPlaytestFieldGuideTab(activePlaytestGameIdRef.current, tab)
              }
              onReopenWelcome={handleReopenWelcome}
              onClose={() => setShowFieldGuide(false)}
            />
          </Suspense>
        )}
        {showWelcome && (
          <Suspense fallback={null}>
            <LazyWelcomeModal
              open={showWelcome}
              accentColor={startMoldDef.color}
              accentTextColor={startMoldDef.textColor}
              accentContrastText={startMoldDef.contrastText}
              onFinish={handleFinishWelcome}
            />
          </Suspense>
        )}
        {renderPlaytestOverlays()}
      </>
    );
  }

  return (
    <div
      className="relative h-dvh w-screen overflow-hidden bg-[#0b0d12] font-sans text-slate-100"
      style={moldVars(playerMoldDef)}
    >
      <HexCanvas
        gameState={gameState}
        hexes={gameState.hexes}
        nests={gameState.nests}
        swarms={gameState.swarms}
        yeastCells={gameState.yeastCells}
        playerCapitalCoord={gameState.playerCapitalCoord}
        rivalCapitalCoord={gameState.rival.capitalCoord}
        playerMold={gameState.playerMold}
        rivalMold={gameState.rival.mold}
        playerTraits={gameState.playerTraits}
        rivalTraits={gameState.rival.traits}
        playerEnzymes={gameState.enzymes}
        rivalEnzymes={gameState.rival.enzymes}
        lockedFoodKeys={lockedFoodKeys}
        claimableKeys={isDishGated ? EMPTY_KEY_SET : claimableKeys}
        conquerableKeys={isDishGated ? EMPTY_KEY_SET : conquerableKeys}
        settlingKeys={settlingKeys}
        damagedKeys={damagedKeys}
        wornLevels={wornLevels}
        conquestBadges={conquestBadges}
        pressureHighlightKeys={pressureHighlightKeys}
        spreadYeastKeys={
          spreadYeastMode && !isDishGated ? spreadableYeastKeys : EMPTY_KEY_SET
        }
        selectedKey={selectedKey}
        turnEffects={gameState.lastTurnEffects}
        lastEvolutionEvent={gameState.lastEvolutionEvent}
        lastFermentEvent={gameState.lastFermentEvent}
        previewTrait={showEvolve ? previewTrait : null}
        previewHighlightKeys={
          showEvolve && previewTrait
            ? traitPreviewData.highlightKeys
            : undefined
        }
        previewSupportDeltas={
          showEvolve && previewTrait
            ? traitPreviewData.supportDeltas
            : undefined
        }
        resetViewToken={resetViewToken}
        focusTarget={focusTarget}
        alertPulse={alertPulse}
        happyBurst={happyBurst}
        tutorialHighlightKeys={tutorialHighlightKeys}
        brighterClaimablePulse={
          visibleTutorialTip === 3 ||
          nudgeHighlightActive ||
          dish?.id === 'grow'
        }
        projectCoordRef={projectCoordRef}
        isGameOver={gameState.isGameOver}
        reduceEffects={reduceEffects}
        onSelectHex={handleSelectHex}
        onHoverHex={setHoveredHexInfo}
      />

      {/* 2-second match start banner ("<PlayerMold> vs <RivalMold>") */}
      {showMatchBanner && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center px-4"
        >
          <div className="rounded-2xl border border-white/16 bg-[#0d121d]/92 px-6 py-4 text-center shadow-2xl backdrop-blur-md">
            <div className="flex flex-wrap items-baseline justify-center gap-x-2.5 text-xl font-extrabold tracking-tight sm:text-2xl">
              <span style={{ color: playerMoldDef.textColor }}>
                {playerMoldDef.name}
              </span>
              <span className="text-sm font-semibold uppercase tracking-widest text-slate-400">
                vs
              </span>
              <span style={{ color: rivalMoldDef.textColor }}>
                {rivalMoldDef.name}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Top HUD */}
      <header
        ref={headerRef}
        className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col"
      >
        <div className="pointer-events-auto border-b border-[color:var(--rim)] bg-[#0c1113]/95">
          <TopBar
            gameState={gameState}
            net={playerNet}
            moisture={moistureForecast}
            locked={isDishGated}
            isRivalTurn={isRivalTurn}
            onLockedTap={triggerDishWrongTap}
            onOpenMenu={() => {
              setShowEvolve(false);
              setShowSaves(true);
            }}
            onOpenGuide={
              CONFIG.playtestMinimal
                ? undefined
                : () => {
                    if (isDishGated) {
                      triggerDishWrongTap();
                      return;
                    }
                    setShowEvolve(false);
                    setShowSaves(false);
                    setShowFieldGuide(true);
                  }
            }
            onOpenDebug={
              devMode && !showDebug ? () => setShowDebug(true) : undefined
            }
            topBarRef={topBarRef}
            sugarRef={sugarRef}
            moistureRef={moistureRef}
          />
          <RaceBar
            playerDef={playerMoldDef}
            rivalDef={rivalMoldDef}
            playerHexes={habitableControl.playerHabitable}
            rivalHexes={habitableControl.rivalHabitable}
            goalHexes={goalHexes}
            playerPoints={playerScoreBreakdown.total}
            rivalPoints={rivalScoreBreakdown.total}
            turn={gameState.turn}
            popToken={raceBarPopToken}
            attention={false}
            onOpen={handleRaceBarClick}
            barRef={dominationBarRef}
          />
        </div>

        {gameState.isDrought && !gameState.isGameOver && (
          <div
            role="status"
            className="pointer-events-auto flex items-center justify-center gap-2 border-b border-[#ff6b5e]/40 bg-[#2a1210] px-3 py-1.5 text-center text-[13px] font-bold text-[color:var(--danger-ink)]"
          >
            Drought: claims and conquests cost more. Outer hexes wither.
          </div>
        )}

        {/* Collapsible Developer Toolbar (visible only in dev mode) */}
        {devMode && showDebug && (
          <div className="pointer-events-auto border-b border-white/8 bg-[#0b0f17]/88 backdrop-blur-sm">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-1.5 px-3 py-1.5 sm:px-5">
              <form
                onSubmit={handleLoadSeed}
                className="flex items-center gap-1.5"
              >
                <label
                  htmlFor="seed-input"
                  className="text-[11px] text-slate-400 whitespace-nowrap"
                >
                  Seed
                </label>
                <input
                  id="seed-input"
                  type="text"
                  inputMode="numeric"
                  value={seedDraft}
                  onChange={(e) =>
                    setSeedDraft(e.target.value.replace(/[^0-9]/g, ''))
                  }
                  className="w-[70px] rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-100 focus:border-white/50 focus:outline-none"
                />
                {seedChanged && (
                  <button
                    type="submit"
                    className="rounded border px-2 py-0.5 text-[11px] font-medium transition-all hover:brightness-115 whitespace-nowrap"
                    style={{
                      borderColor: `${playerMoldDef.color}66`,
                      backgroundColor: `${playerMoldDef.color}24`,
                      color: playerMoldDef.textColor,
                    }}
                  >
                    Load
                  </button>
                )}
              </form>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleNewMap}
                  className="rounded border border-white/12 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/12 whitespace-nowrap"
                >
                  New map
                </button>
                <button
                  type="button"
                  onClick={handleSkipTurns}
                  disabled={gameState.isGameOver || isRivalTurn}
                  className="rounded border border-white/12 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/12 disabled:opacity-40 whitespace-nowrap"
                >
                  Next turn x10
                </button>
                <button
                  type="button"
                  onClick={handleAddSugar}
                  disabled={gameState.isGameOver || isRivalTurn}
                  className="rounded border border-white/12 bg-white/5 px-2 py-1 text-[11px] font-medium text-amber-200 transition-colors hover:bg-white/12 disabled:opacity-40 whitespace-nowrap"
                >
                  +{CONFIG.debugSugarGrant} Sugar
                </button>
                <button
                  type="button"
                  onClick={handleSpawnSwarms}
                  disabled={gameState.isGameOver || isRivalTurn}
                  className="rounded border border-lime-400/25 bg-lime-400/10 px-2 py-1 text-[11px] font-medium text-lime-200 transition-colors hover:bg-lime-400/20 disabled:opacity-40 whitespace-nowrap"
                >
                  Spawn swarms
                </button>
                <button
                  type="button"
                  onClick={handleFindRival}
                  className="rounded border px-2 py-1 text-[11px] font-semibold transition-all hover:brightness-115 whitespace-nowrap"
                  style={{
                    borderColor: `${rivalMoldDef.color}73`,
                    backgroundColor: `${rivalMoldDef.color}24`,
                    color: rivalMoldDef.textColor,
                  }}
                >
                  Find rival
                </button>
                <button
                  type="button"
                  onClick={() => setShowDebug(false)}
                  className="rounded px-1.5 py-1 text-[11px] text-slate-400 transition-colors hover:text-slate-200 whitespace-nowrap"
                >
                  Hide
                </button>
              </div>
            </div>
          </div>
        )}

        {activeNotice && !gameState.isGameOver && !spreadYeastMode && (
          <NoticeBanner
            notice={activeNotice}
            rivalDef={rivalMoldDef}
            onJump={handleVisitMark}
            onDismiss={() => setNotices((prev) => prev.slice(1))}
          />
        )}

        {!activeNotice &&
          !gameState.isGameOver &&
          dishStep === null &&
          (playerOverextended || rivalOverextended) && (
            <div className="flex">
              <StretchedChip who={playerOverextended ? 'you' : 'rival'} />
            </div>
          )}

      </header>

      {/* Desktop mouse hover tooltip showing claim cost on claimable hexes */}
      {!isTouchDevice &&
        hoveredHexInfo &&
        !isRivalTurn &&
        !gameState.isGameOver &&
        !showEvolve &&
        !showSaves &&
        !showEndTurnNudge &&
        !showWinConditions &&
        claimableKeys.has(hoveredHexInfo.key) &&
        (() => {
          const hoverHex = gameState.hexes.get(hoveredHexInfo.key);
          if (!hoverHex) return null;
          const hoverDef = getTerrainDefinition(hoverHex.terrain);
          const cost = getClaimCostForHex(gameState, 'player', hoverHex.key);
          if (cost === null) return null;
          const canAfford = gameState.resources.sugar >= cost;
          const left =
            typeof window !== 'undefined'
              ? Math.max(88, Math.min(window.innerWidth - 88, hoveredHexInfo.screenX))
              : hoveredHexInfo.screenX;
          const top = Math.max(96, hoveredHexInfo.screenY - 38);
          return (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed z-[25] -translate-x-1/2 -translate-y-full rounded-lg border border-white/18 bg-[#0e1422]/96 px-2.5 py-1 text-[11px] font-semibold text-slate-100 shadow-xl backdrop-blur-md whitespace-nowrap"
              style={{ left: `${Math.round(left)}px`, top: `${Math.round(top)}px` }}
            >
              <span>{hoverDef.name}</span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span className={canAfford ? 'text-amber-200' : 'text-slate-400'}>
                Claim <Amount id="sugar" value={cost} size={12} />
              </span>
            </div>
          );
        })()}

      {/* Bottom HUD + Selection panel (floating next to selected hex on wide screens >= 768px) */}
      {!gameState.isGameOver && (() => {
        const selectedHexCard =
          selectedHex && selectedDef ? (
            <HexCard
              gameState={gameState}
              hex={selectedHex}
              isRivalTurn={isRivalTurn}
              playerDef={playerMoldDef}
              rivalDef={rivalMoldDef}
              claimBtnRef={claimBtnRef}
              buildGridRef={buildGridRef}
              onClaim={handleClaimSelected}
              onConquer={handleConquerSelected}
              onAttack={handleAttackSelected}
              onBuild={handleBuildDistrict}
              onUnlock={handleOpenUnlock}
              onClose={() => setSelectedKey(null)}
            />
          ) : null;
        const cardAtBottom =
          selectedHexCard !== null && (!isWideScreen || !floatingCardPos);

        return (
          <>
            {isWideScreen && selectedHexCard && floatingCardPos && (
              <div
                className="pointer-events-none fixed z-[24] w-[328px]"
                style={{
                  left: `${floatingCardPos.left}px`,
                  top: `${floatingCardPos.top}px`,
                }}
              >
                {selectedHexCard}
              </div>
            )}

            <div
              ref={bottomHudRef}
              className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]"
            >
              <div className="mx-auto flex w-full max-w-md flex-col gap-2">
                {/* A message goes above an open card: under it, it would push the button from under the thumb */}
                {cardAtBottom && flashText !== null && !isRivalTurn && (
                  <ReportStrip
                    report={null}
                    flash={flashText}
                    rivalDef={rivalMoldDef}
                    onVisit={handleVisitMark}
                  />
                )}
                {cardAtBottom && selectedHexCard}

                {spreadYeastMode ? (
                  <YeastHint
                    canLeech={spreadableLeechKeys.size > 0}
                    canBiofilm={spreadableBiofilmKeys.size > 0}
                    why={yeastWhy}
                  />
                ) : (
                  !isRivalTurn &&
                  !cardAtBottom &&
                  (flashText !== null || activeNotice?.tone !== 'loss') && (
                    <ReportStrip
                      report={turnReport}
                      flash={flashText}
                      rivalDef={rivalMoldDef}
                      onVisit={handleVisitMark}
                    />
                  )
                )}

                {showBuildHint && !cardAtBottom && !spreadYeastMode && (
                  <FirstBuildingHint
                    onShow={handleShowFirstBuilding}
                    onDismiss={() => setBuildHint(false)}
                  />
                )}

                <ActionBar
                  playerDef={playerMoldDef}
                  rivalDef={rivalMoldDef}
                  isRivalTurn={isRivalTurn}
                  locked={isDishGated}
                  openControl={
                    dish?.uiTarget === 'yeast' || dish?.uiTarget === 'evolve'
                      ? dish.uiTarget
                      : null
                  }
                  endTurnEnabled={isEndTurnEnabledInTutorial}
                  ripe={isRipe || (isDishGated && isEndTurnEnabledInTutorial)}
                  onEndTurn={handleEndTurn}
                  endTurnBtnRef={endTurnBtnRef}
                  yeastVisible={
                    bordersTouch || playerYeastCount > 0 || hasAnySpreadableYeast
                  }
                  yeastEnabled={hasAnySpreadableYeast}
                  yeastMode={spreadYeastMode}
                  yeastCount={playerYeastCount}
                  yeastMax={playerMaxYeastAlive}
                  onYeast={handleToggleSpreadYeast}
                  yeastBtnRef={yeastBtnRef}
                  evolveOpen={showEvolve}
                  evolveReady={evolveReadiness.affordable}
                  spores={gameState.resources.spores}
                  evolveGoal={evolveReadiness.cheapest}
                  onEvolve={handleToggleEvolve}
                  evolveBtnRef={evolveBtnRef}
                  hasFerment={playerHasFerment}
                  canFerment={playerCanFerment}
                  onFerment={handleFerment}
                />
              </div>
            </div>
          </>
        );
      })()}

      {/* Where you lost land or are under attack, on the board and at the screen edge */}
      {!isRivalTurn && !gameState.isGameOver && !showEvolve && (
        <BoardMarks
          marks={boardMarks}
          projectCoordRef={projectCoordRef}
          headerRef={headerRef}
          bottomRef={bottomHudRef}
          onJump={handleVisitMark}
        />
      )}
      {bruiseToken > 0 && (
        <div
          key={bruiseToken}
          onAnimationEnd={() => setBruiseToken(0)}
          className="bruise pointer-events-none fixed inset-0 z-[17]"
          aria-hidden="true"
        />
      )}

      {/* First Dish: one goal at a time */}
      {dish && !gameState.isGameOver && !showEvolve && !showSaves && (
        <FirstDishOverlay
          step={dish}
          counter={dish.counter?.(gameState) ?? null}
          note={dishWaterNote}
          moldDef={playerMoldDef}
          shakeToken={dishShakeToken}
          headerRef={headerRef}
          targetRef={
            isRivalTurn
              ? null
              : dish.uiTarget === 'end_turn'
                ? endTurnBtnRef
                : dish.uiTarget === 'evolve'
                  ? evolveBtnRef
                  : dish.uiTarget === 'yeast' && !spreadYeastMode
                    ? yeastBtnRef
                    : null
          }
          onSkip={handleLeaveDish}
        />
      )}

      {/* End Turn Nudge Modal (all games when affordable claims remain) */}
      <EndTurnNudgeModal
        open={showEndTurnNudge && !gameState.isGameOver}
        claimableCount={affordableClaimableKeys.size}
        accentColor={playerMoldDef.color}
        accentContrastText={playerMoldDef.contrastText}
        onKeepPlaying={handleEndTurnNudgeKeepPlaying}
        onEndTurnAnyway={handleEndTurnNudgeEndAnyway}
      />

      {/* Win Conditions Modal (opened by tapping the Race Bar) */}
      <WinConditionsModal
        open={showWinConditions && !gameState.isGameOver}
        playerMoldDef={playerMoldDef}
        rivalMoldDef={rivalMoldDef}
        playerHexes={habitableControl.playerHabitable}
        rivalHexes={habitableControl.rivalHabitable}
        totalHabitable={habitableControl.totalHabitable}
        dominationFraction={currentMapDominationFraction}
        playerPoints={playerScoreBreakdown.total}
        rivalPoints={rivalScoreBreakdown.total}
        turn={gameState.turn}
        hasNonLand={hasNonLand}
        onClose={() => setShowWinConditions(false)}
      />

      {/* Contextual Tutorial Tip Card (after Step 7, never blocks pan/zoom) */}
      {visibleTutorialTip !== null && tutorialAnchor && (
        <Suspense fallback={null}>
          <LazyTutorialTipCard
            tipId={visibleTutorialTip}
            moldDef={playerMoldDef}
            anchor={tutorialAnchor}
            projectCoordRef={projectCoordRef}
            headerRef={headerRef}
            bottomHudRef={bottomHudRef}
            isTouchDevice={isTouchDevice}
            allowSkip={!isFirstGame}
            onGotIt={handleTutorialGotIt}
            onSkipTutorial={handleSkipTutorial}
          />
        </Suspense>
      )}

      {/* Evolution Tree v2 Modal (4 biological paths + live map preview) */}
      {showEvolve && !gameState.isGameOver && (
        <EvolutionModal
          gameState={gameState}
          initialItem={evolveItem}
          isRivalThinking={isRivalTurn}
          previewTrait={previewTrait}
          previewSummary={traitPreviewData.summary}
          onSelectPreviewTrait={setPreviewTrait}
          note={evolveNote}
          onBuyTrait={handleBuyTrait}
          onBuyEnzyme={handleBuyEnzyme}
          onBuyMutation={handleBuyMutation}
          onClose={() => {
            setPreviewTrait(null);
            setShowEvolve(false);
          }}
        />
      )}

      {/* Game Menu & Save / Load Modal */}
      {showSaves && (
        <Suspense fallback={null}>
          <LazySaveModal
            open={showSaves}
            mode="ingame"
            currentState={gameState}
            accentColor={playerMoldDef.color}
            accentTextColor={playerMoldDef.textColor}
            accentContrastText={playerMoldDef.contrastText}
            onLoadState={handleLoadSavedState}
            onSavesChanged={() => setSavesVersion((n) => n + 1)}
            onReturnToMenu={handleLeaveMatch}
            onOpenFeedback={() => setShowFeedback(true)}
            onOpenFieldGuide={
              CONFIG.playtestMinimal ? undefined : () => setShowFieldGuide(true)
            }
            onOpenHowToPlay={
              CONFIG.playtestMinimal
                ? undefined
                : () => {
                    setShowSaves(false);
                    setHowToGuideIsReopen(true);
                    setShowHowToGuide(true);
                  }
            }
            onEndTest={
              CONFIG.playtestMinimal && playtestConsented && !gameState.isGameOver
                ? handleEndTest
                : undefined
            }
            onOpenGameLog={handleOpenGameLog}
            cloudUser={cloudUser}
            reduceEffects={reduceEffects}
            onToggleReduceEffects={handleToggleReduceEffects}
            soundOn={soundOn}
            onToggleSound={handleToggleSound}
            musicOn={musicOn}
            onToggleMusic={handleToggleMusic}
            onOpenTestPanel={
              CONFIG.playtestMinimal && playtestConsented
                ? () => {
                    setShowSaves(false);
                    setShowTestPanel(true);
                  }
                : undefined
            }
            onClose={() => setShowSaves(false)}
          />
        </Suspense>
      )}

      {renderGameLogModal()}
      {!isEndScreen && renderUploadToast()}

      {/* Victory / Defeat Endgame Panel */}
      {gameState.isGameOver && dishStep !== null && (
        <FirstDishEndCard moldDef={playerMoldDef} onPlay={handleLeaveDish} />
      )}
      {isEndScreen && (
        <EndScreen
          note={renderUploadToast()}
          victory={gameState.winner === 'player'}
          reason={gameState.gameOverReason}
          turn={gameState.turn}
          playerDef={playerMoldDef}
          rivalDef={rivalMoldDef}
          playerHexes={habitableControl.playerHabitable}
          rivalHexes={habitableControl.rivalHabitable}
          hasNonLand={hasNonLand}
          // Spent spores count for points; when points did not decide, show the stock the top bar shows
          playerSpores={
            gameState.gameOverReason === 'time_up'
              ? playerScoreBreakdown.spores
              : gameState.resources.spores
          }
          rivalSpores={
            gameState.gameOverReason === 'time_up'
              ? rivalScoreBreakdown.spores
              : gameState.rival.resources.spores
          }
          playerPoints={playerScoreBreakdown.total}
          rivalPoints={rivalScoreBreakdown.total}
          goalHexes={goalHexes}
          history={history}
          onPlayAgain={handleStartMatch}
          onQuestions={
            surveyWaiting && playtestConsented
              ? () => setShowPostGameSurvey(true)
              : undefined
          }
          onChangeMold={handleChangeMold}
          onFeedback={
            CONFIG.playtestMinimal ? undefined : () => setShowFeedback(true)
          }
        />
      )}

      {/* Field Guide, Welcome Replay & Feedback Sheets */}
      {showFieldGuide && (
        <Suspense fallback={null}>
          <LazyFieldGuide
            open={showFieldGuide}
            playerMold={gameState.playerMold}
            currentMapType={gameState.mapType}
            initialTab={fieldGuideInitialTab}
            onTabViewed={(tab) =>
              recordPlaytestFieldGuideTab(activePlaytestGameIdRef.current, tab)
            }
            onReopenWelcome={handleReopenWelcome}
            onClose={() => {
              setShowFieldGuide(false);
              setFieldGuideInitialTab(undefined);
            }}
          />
        </Suspense>
      )}
      {showWelcome && (
        <Suspense fallback={null}>
          <LazyWelcomeModal
            open={showWelcome}
            accentColor={playerMoldDef.color}
            accentTextColor={playerMoldDef.textColor}
            accentContrastText={playerMoldDef.contrastText}
            onFinish={handleFinishWelcome}
          />
        </Suspense>
      )}
      {showFeedback && (
        <Suspense fallback={null}>
          <LazyFeedbackModal
            open={showFeedback}
            gameState={gameState}
            logLines={logHistory.map((e) => `T${e.turn}: ${e.text}`)}
            accentColor={playerMoldDef.color}
            accentContrastText={playerMoldDef.contrastText}
            onClose={() => setShowFeedback(false)}
          />
        </Suspense>
      )}
      {renderPlaytestOverlays()}
    </div>
  );
}
