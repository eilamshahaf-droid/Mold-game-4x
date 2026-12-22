import React, {
  Suspense,
  useCallback,
  useEffect,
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
  GuidedStepInfo,
  GuidedStepNumber,
  GuidedTutorialOverlay,
  SugarIncomeFlight,
  formatTouchVerb,
} from './GuidedTutorial';
import { EndTurnNudgeModal, WinConditionsModal } from './EndTurnNudgeModal';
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
  DifficultyId,
  DistrictType,
  EnzymeId,
  GameState,
  HEX_DIRECTIONS,
  MAP_TYPE_ORDER,
  MOLD_ORDER,
  MUTATION_PATH_ORDER,
  MapTypeId,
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
  canConquerHexForColony,
  canFerment,
  canKillEnemyYeast,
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
  formatWornMultiplier,
  formatYieldParts,
  getAttackerPressure,
  getBacteriaAttackCostForColony,
  getClaimCostForHex,
  getClaimableHexKeys,
  getColonyEnzymes,
  getColonyMutations,
  getColonyScoreBreakdown,
  getColonyYeastUpkeep,
  getConquerableHexKeysForColony,
  getConquestBreakdown,
  getConquestCostForColony,
  getDifficultyDefinition,
  getDistrictCost,
  getDistrictDefinition,
  getDistrictYield,
  getEnzymeDefinition,
  getHabitableControlSummary,
  getHexWornLevel,
  getHexWornMultiplier,
  getMapTypeDefinition,
  getMaxConquestsPerTurn,
  getMaxYeastAlive,
  getMoldDefinition,
  getMutationDefinition,
  getNestAtKey,
  getNeurosporaMomentumSteps,
  getNextUpkeep,
  getPressureTargetKeysFromHex,
  getRequiredConquestMargin,
  getRequiredConquestMarginForHex,
  getRequiredEnzymeForTerrain,
  getSpreadableYeastHexKeys,
  getSwarmAtKey,
  getTerrainDefinition,
  getTotalDryMoistureDrainForColony,
  getTraitDefinition,
  getYeastAtKey,
  getYeastAttackCost,
  getYeastAttackDamage,
  getYeastMaxLifespan,
  hasAnyAffordableTrait,
  hasColonyTrait,
  hasFireWaker,
  hexDistance,
  hexKey,
  isAdjacentToColony,
  isColonyOverextended,
  isColonyWithinDistance,
  isHabitableForColony,
  isHexDamagedBy,
  isHexLeechedByEnemy,
  isHexSettlingAgainst,
  isYeastBlocked,
  isYeastReachableByColony,
  killEnemyYeast,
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
  isSummary?: boolean;
}

interface EventLogEntry {
  id: number;
  turn: number;
  text: string;
  isRivalAlert: boolean;
  coord?: AxialCoord | null;
  key?: string | null;
}

const RIVAL_ALERT_DURATION_MS = 3000;
const MAX_RIVAL_ALERT_BANNERS = 4;
const EMPTY_KEY_SET = new Set<string>();

let nextAlertSeq = 1;
let nextLogSeq = 1;

function isRivalCloseToDomination(state: GameState): boolean {
  const hab = getHabitableControlSummary(state.hexes, state.mapType);
  if (hab.totalHabitable <= 0) return false;
  const targetFrac = getMapTypeDefinition(state.mapType).dominationFraction;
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
  const [guidedStep, setGuidedStep] = useState<GuidedStepNumber | null>(null);
  const [step2ClaimsDone, setStep2ClaimsDone] = useState<number>(0);
  const [step6Phase, setStep6Phase] = useState<'end_turn' | 'watch_rival'>(
    'end_turn'
  );
  const [guidedShakeToken, setGuidedShakeToken] = useState<number>(0);
  const [guidedWrongTapsOnStep, setGuidedWrongTapsOnStep] = useState<number>(0);
  const [happyBurst, setHappyBurst] = useState<AlertPulseTarget | null>(null);
  const [guidedToast, setGuidedToast] = useState<string | null>(null);
  const [sugarFlightAmount, setSugarFlightAmount] = useState<number | null>(
    null
  );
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
  const [showLogHistory, setShowLogHistory] = useState<boolean>(false);
  const [showEvolve, setShowEvolve] = useState<boolean>(false);
  const [previewTrait, setPreviewTrait] = useState<TraitId | null>(null);
  const [showSaves, setShowSaves] = useState<boolean>(false);
  const [savesVersion, setSavesVersion] = useState<number>(0);
  const [isRivalTurn, setIsRivalTurn] = useState<boolean>(false);
  const [showMatchBanner, setShowMatchBanner] = useState<boolean>(false);
  const [rivalAlertQueue, setRivalAlertQueue] = useState<RivalAlertItem[]>([]);
  const [alertPulse, setAlertPulse] = useState<AlertPulseTarget | null>(null);
  const [spreadYeastMode, setSpreadYeastMode] = useState<boolean>(false);
  const [selectedYeastStrain, setSelectedYeastStrain] =
    useState<YeastStrain>('leech');
  const endTurnNudgeDismissedKeyRef = useRef<string | null>(null);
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
  const [showPostGameSurvey, setShowPostGameSurvey] = useState<boolean>(false);
  const [surveyEndedBy, setSurveyEndedBy] = useState<'game_over' | 'end_test'>(
    'game_over'
  );
  const [returnToMenuAfterSurvey, setReturnToMenuAfterSurvey] =
    useState<boolean>(false);
  const [playtestStatusVersion, setPlaytestStatusVersion] = useState<number>(0);
  const [uploadToast, setUploadToast] = useState<{
    kind: 'ok' | 'error';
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
  const surveyPlaytestGameIdRef = useRef<string | null>(null);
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
  const guidedStepRef = useRef<GuidedStepNumber | null>(guidedStep);
  guidedStepRef.current = guidedStep;
  const step6PhaseRef = useRef<'end_turn' | 'watch_rival'>(step6Phase);
  step6PhaseRef.current = step6Phase;
  const guidedToastTimerRef = useRef<number | null>(null);
  const sugarFlightTimerRef = useRef<number | null>(null);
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

  const showGuidedToastMessage = useCallback((text: string) => {
    if (guidedToastTimerRef.current !== null) {
      window.clearTimeout(guidedToastTimerRef.current);
    }
    setGuidedToast(text);
    guidedToastTimerRef.current = window.setTimeout(() => {
      setGuidedToast(null);
      guidedToastTimerRef.current = null;
    }, 3000);
  }, []);

  const triggerHappyBurst = useCallback((key: string, color: string) => {
    setHappyBurst((prev) => ({
      key,
      color,
      token: (prev?.token ?? 0) + 1,
    }));
  }, []);

  const triggerSugarFlight = useCallback((amount: number) => {
    if (amount <= 0) return;
    if (sugarFlightTimerRef.current !== null) {
      window.clearTimeout(sugarFlightTimerRef.current);
    }
    setSugarFlightAmount(amount);
    sugarFlightTimerRef.current = window.setTimeout(() => {
      setSugarFlightAmount(null);
      sugarFlightTimerRef.current = null;
    }, 950);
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

  const triggerGuidedWrongTap = useCallback(() => {
    const step = guidedStepRef.current;
    if (step === null) return;
    setGuidedShakeToken((n) => n + 1);
    setGuidedWrongTapsOnStep((n) => n + 1);
    recordPlaytestTutorialWrongTap(
      activePlaytestGameIdRef.current,
      `step_${step}`
    );
  }, []);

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

  const showUploadToast = useCallback((kind: 'ok' | 'error', text: string) => {
    if (uploadToastTimerRef.current !== null) {
      window.clearTimeout(uploadToastTimerRef.current);
    }
    setUploadToast({ kind, text });
    uploadToastTimerRef.current = window.setTimeout(() => {
      setUploadToast(null);
      uploadToastTimerRef.current = null;
    }, 3500);
  }, []);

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
    setTutorialEnabled(true);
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
        syncPlaytestAndRefresh(ptId);
      }
      if (CONFIG.playtestMinimal && !response.skipped) {
        markPlaytestSurveyCompleted();
      }
      showUploadToast('ok', 'Thanks! Your game was saved.');
      if (response.endedBy === 'end_test') {
        setReturnToMenuAfterSurvey(true);
      }
    },
    [syncPlaytestAndRefresh, showUploadToast]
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

  // Cycle queued rival alert banners every 3 seconds
  const activeRivalAlert = rivalAlertQueue.length > 0 ? rivalAlertQueue[0] : null;
  useEffect(() => {
    if (!activeRivalAlert) return;
    const tid = window.setTimeout(() => {
      setRivalAlertQueue((prev) => prev.slice(1));
    }, RIVAL_ALERT_DURATION_MS);
    return () => window.clearTimeout(tid);
  }, [activeRivalAlert]);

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
      if (guidedToastTimerRef.current !== null) {
        window.clearTimeout(guidedToastTimerRef.current);
        guidedToastTimerRef.current = null;
      }
      if (sugarFlightTimerRef.current !== null) {
        window.clearTimeout(sugarFlightTimerRef.current);
        sugarFlightTimerRef.current = null;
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
        // Paid playtest: the survey opens after the first full game only
        if (!hasCompletedPlaytestSurvey()) {
          recordPlaytestTestEnded(ptId, gameState.turn, 'game_over');
          surveyPlaytestGameIdRef.current = ptId;
          setSurveyEndedBy('game_over');
          setShowPostGameSurvey(true);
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
    const effectiveTutorial = tutorialEnabled || isFirstGame;
    const ptGameId = startPlaytestGame(
      initialState,
      effectiveTutorial,
      isFirstGame
    );
    activePlaytestGameIdRef.current = ptGameId;
    finalizedPlaytestGameIdRef.current = null;
    surveyPlaytestGameIdRef.current = null;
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
    if (effectiveTutorial) {
      setGuidedStep(1);
      setStep2ClaimsDone(0);
      setStep6Phase('end_turn');
      setTutorial({
        ...createInitialTutorialState(),
        shownTips: [1, 2, 3, 4, 5],
      });
      startPlaytestTutorialStep(ptGameId, 'step_1');
    } else {
      setGuidedStep(null);
      setStep2ClaimsDone(0);
      setStep6Phase('end_turn');
      setTutorial(createInitialTutorialState());
    }
    lastFocusedTipRef.current = null;
    lastRecordedLogKeyRef.current = '';
    rivalCloseToDomAlertedRef.current = false;
    setRivalAlertQueue([]);
    setAlertPulse(null);
    setHappyBurst(null);
    setGuidedToast(null);
    setSugarFlightAmount(null);
    setSpreadYeastMode(false);
    setShowGameLog(false);
    setLogHistory([]);
    setShowLogHistory(false);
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
  ]);

  const handleStartFromStartScreen = useCallback(() => {
    if (!CONFIG.playtestMinimal && !hasSeenOnboardingCards()) {
      startAfterOnboardingRef.current = true;
      setShowOnboardingCards(true);
      return;
    }
    handleStartMatch();
  }, [handleStartMatch]);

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
    setRivalAlertQueue([]);
    setAlertPulse(null);
    setHappyBurst(null);
    setGuidedStep(null);
    setGuidedToast(null);
    setSugarFlightAmount(null);
    setShowEndTurnNudge(false);
    setNudgeHighlightActive(false);
    setShowWinConditions(false);
    setSpreadYeastMode(false);
    setShowGameLog(false);
    setShowLogHistory(false);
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
    handleChangeMold();
  }, [returnToMenuAfterSurvey, handleChangeMold]);

  const handleLoadSavedState = useCallback(
    (loaded: GameState, label: string) => {
      abandonActiveGameIfUnfinished();
      cancelRivalPlayback();
      clearMatchBannerTimer();
      setShowMatchBanner(false);
      setRivalAlertQueue([]);
      setAlertPulse(null);
      setHappyBurst(null);
      setGuidedToast(null);
      setSugarFlightAmount(null);
      setShowEndTurnNudge(false);
      setNudgeHighlightActive(false);
      setShowWinConditions(false);
      setSpreadYeastMode(false);
      setShowGameLog(false);
      setShowLogHistory(false);
      setShowEvolve(false);
      setShowSaves(false);
      setShowFeedback(false);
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
      setGameState({ ...loaded, lastEvent: `Loaded: ${label}` });
      setSeedDraft(String(loaded.seed));
      setSelectedKey(null);
      setHoveredHexInfo(null);
      if (loaded.turn > 1 || !tutorialEnabled) {
        setGuidedStep(null);
        setTutorial(
          loaded.turn > 1
            ? { ...createInitialTutorialState(), skipped: true }
            : createInitialTutorialState()
        );
      } else {
        setGuidedStep(1);
        setStep2ClaimsDone(0);
        setStep6Phase('end_turn');
        setTutorial({
          ...createInitialTutorialState(),
          shownTips: [1, 2, 3, 4, 5],
        });
        startPlaytestTutorialStep(ptGameId, 'step_1');
      }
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

  // Automatically persist the active match to the autosave slot whenever the player has control
  useEffect(() => {
    if (screen !== 'playing' || isRivalTurn) return;
    saveToSlot('autosave', gameState);
  }, [screen, isRivalTurn, gameState]);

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
  const rivalOwnedCount = useMemo(
    () => countColonyHexes(gameState.hexes, 'rival'),
    [gameState.hexes]
  );
  const habitableControl = useMemo(
    () => getHabitableControlSummary(gameState.hexes, gameState.mapType),
    [gameState.hexes, gameState.mapType]
  );
  const currentMapDominationFraction = getMapTypeDefinition(
    gameState.mapType
  ).dominationFraction;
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
  const playerBacteriaAttackCost = useMemo(
    () => getBacteriaAttackCostForColony(gameState, 'player'),
    [gameState]
  );
  const playerYeastAttackCost = getYeastAttackCost();
  const playerYeastAttackDamage = useMemo(
    () => getYeastAttackDamage(gameState.playerTraits),
    [gameState.playerTraits]
  );
  const playerYeastUpkeep = useMemo(
    () =>
      getColonyYeastUpkeep(
        gameState.yeastCells,
        'player',
        gameState.playerTraits
      ),
    [gameState.yeastCells, gameState.playerTraits]
  );
  const playerDryDrain = useMemo(
    () =>
      getTotalDryMoistureDrainForColony(
        gameState.hexes,
        gameState.yeastCells,
        'player'
      ),
    [gameState.hexes, gameState.yeastCells]
  );
  const playerScoreBreakdown = useMemo(
    () => getColonyScoreBreakdown(gameState, 'player'),
    [gameState]
  );
  const rivalScoreBreakdown = useMemo(
    () => getColonyScoreBreakdown(gameState, 'rival'),
    [gameState]
  );
  const playerHasOsmoticYeast = useMemo(
    () => hasColonyTrait(gameState, 'player', 'osmotic_yeast'),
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
  const activeYeastStrain: YeastStrain =
    selectedYeastStrain === 'biofilm' ? 'biofilm' : 'leech';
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
  const step1TargetKey = useMemo(
    () =>
      guidedStep === 1
        ? findCheapestClaimableKey(gameState, affordableClaimableKeys)
        : null,
    [guidedStep, gameState, affordableClaimableKeys]
  );
  const step4TargetKey = useMemo(
    () => (guidedStep === 4 ? findStep4BuildableKey(gameState) : null),
    [guidedStep, gameState]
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
      const bd = getConquestBreakdown(gameState, 'player', hex.key);
      if (!bd || !bd.touching) continue;
      map.set(hex.key, {
        support: bd.support,
        needed: bd.needed,
        conquerable: bd.canConquerWithSugar,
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
  const spreadableYeastKeys =
    activeYeastStrain === 'biofilm' ? spreadableBiofilmKeys : spreadableLeechKeys;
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

  // Auto-pan to off-screen target hex when entering guided Step 1 or Step 4
  useEffect(() => {
    if (screen !== 'playing' || showMatchBanner || isRivalTurn) return;
    const key =
      guidedStep === 1 ? step1TargetKey : guidedStep === 4 ? step4TargetKey : null;
    if (!key || !projectCoordRef.current) return;
    const hex = gameState.hexes.get(key);
    if (!hex) return;
    const proj = projectCoordRef.current({ q: hex.q, r: hex.r });
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (proj.x < 70 || proj.x > vw - 70 || proj.y < 130 || proj.y > vh - 190) {
      setFocusTarget((prev) => ({
        coord: { q: hex.q, r: hex.r },
        token: (prev?.token ?? 0) + 1,
      }));
    }
  }, [
    screen,
    showMatchBanner,
    isRivalTurn,
    guidedStep,
    step1TargetKey,
    step4TargetKey,
    gameState.hexes,
  ]);

  const selectedHex = selectedKey
    ? gameState.hexes.get(selectedKey) ?? null
    : null;

  const selectedDef = selectedHex
    ? getTerrainDefinition(selectedHex.terrain)
    : null;

  const selectedNest = selectedHex
    ? getNestAtKey(gameState.nests, selectedHex.key) ?? null
    : null;

  const selectedSwarm = selectedHex
    ? getSwarmAtKey(gameState.swarms, selectedHex.key) ?? null
    : null;

  const selectedYeast = selectedHex
    ? getYeastAtKey(gameState.yeastCells, selectedHex.key) ?? null
    : null;

  const selectedCanClaim = selectedHex
    ? canClaimHex(gameState, selectedHex.key)
    : false;

  const selectedCanBuild = selectedHex
    ? canBuildDistrictOnHex(gameState, selectedHex.key)
    : false;

  const selectedCanAttack = selectedHex
    ? canAttackHex(gameState, selectedHex.key)
    : false;

  const selectedIsRivalHex = selectedHex?.owner === 'rival';

  const selectedConquestBreakdown = useMemo(() => {
    if (!selectedHex || !selectedIsRivalHex) return null;
    return getConquestBreakdown(gameState, 'player', selectedHex.key);
  }, [gameState, selectedHex, selectedIsRivalHex]);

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

  const selectedCanKillEnemyYeast =
    selectedHex !== null &&
    selectedYeast !== null &&
    selectedYeast.owner === 'rival'
      ? canKillEnemyYeast(gameState, selectedHex.key)
      : false;

  const selectedCanConquer = selectedHex
    ? canConquerHexForColony(gameState, 'player', selectedHex.key)
    : false;

  const selectedClaimCost =
    selectedHex && selectedCanClaim
      ? getClaimCostForHex(gameState, 'player', selectedHex.key)
      : null;

  const selectedIsAirborneClaim =
    selectedHex && selectedCanClaim
      ? !isAdjacentToColony(gameState.hexes, selectedHex, 'player')
      : false;

  const playerMaxConquests = useMemo(
    () => getMaxConquestsPerTurn(gameState, 'player'),
    [gameState]
  );

  const selectedConquestCost =
    selectedConquestBreakdown && selectedConquestBreakdown.canConquerIgnoringSugar
      ? selectedConquestBreakdown.cost
      : null;

  const canAffordSelectedClaim =
    selectedClaimCost !== null &&
    gameState.resources.sugar >= selectedClaimCost;

  const canAffordSelectedConquest =
    selectedConquestCost !== null &&
    gameState.resources.sugar >= selectedConquestCost;

  const canAffordAttack =
    gameState.resources.sugar >= playerBacteriaAttackCost;

  // Debug "New map" keeps the current match's molds, difficulty and map type
  const handleNewMap = useCallback(() => {
    abandonActiveGameIfUnfinished();
    cancelRivalPlayback();
    setShowEvolve(false);
    setRivalAlertQueue([]);
    setAlertPulse(null);
    setSpreadYeastMode(false);
    setShowGameLog(false);
    setShowLogHistory(false);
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
    setGuidedStep(null);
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
      setRivalAlertQueue([]);
      setAlertPulse(null);
      setSpreadYeastMode(false);
      setShowGameLog(false);
      setShowLogHistory(false);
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
      setGuidedStep(null);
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

  const handleClaimSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn) return;
    const step = guidedStepRef.current;
    if (step !== null && step !== 1 && step !== 2 && step !== 5) {
      triggerGuidedWrongTap();
      return;
    }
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
    setNudgeHighlightActive(false);

    // Interactive guided tutorial progression on claim
    if (step === 1) {
      const moldColor = CONFIG.molds[next.playerMold].color;
      triggerHappyBurst(selectedKey, moldColor);
      showGuidedToastMessage('+1 hex! More land = more income.');
      completePlaytestTutorialStep(ptId, 'step_1');
      setSelectedKey(null);
      const remAff = getAffordableClaimableKeys(next, getClaimableHexKeys(next));
      if (remAff.size > 0) {
        setStep2ClaimsDone(0);
        setGuidedStep(2);
        startPlaytestTutorialStep(ptId, 'step_2');
      } else {
        setGuidedStep(3);
        startPlaytestTutorialStep(ptId, 'step_3');
      }
    } else if (step === 2) {
      const moldColor = CONFIG.molds[next.playerMold].color;
      triggerHappyBurst(selectedKey, moldColor);
      const nextDone = step2ClaimsDone + 1;
      setStep2ClaimsDone(nextDone);
      setSelectedKey(null);
      const remAff = getAffordableClaimableKeys(next, getClaimableHexKeys(next));
      if (nextDone >= 2 || remAff.size === 0) {
        showGuidedToastMessage(
          nextDone >= 2
            ? 'Nice! Your colony is spreading.'
            : 'Out of Sugar — time to end your turn!'
        );
        completePlaytestTutorialStep(ptId, 'step_2');
        setGuidedStep(3);
        startPlaytestTutorialStep(ptId, 'step_3');
      }
    } else if (step === 5) {
      const moldColor = CONFIG.molds[next.playerMold].color;
      triggerHappyBurst(selectedKey, moldColor);
      setSelectedKey(null);
      const remAff = getAffordableClaimableKeys(next, getClaimableHexKeys(next));
      if (remAff.size === 0) {
        showGuidedToastMessage(
          'Golden rule: never end a turn with Sugar left for a claim.'
        );
        completePlaytestTutorialStep(ptId, 'step_5');
        setStep6Phase('end_turn');
        setGuidedStep(6);
        startPlaytestTutorialStep(ptId, 'step_6');
      }
    }

    setTutorial((prev) =>
      prev.hasClaimed ? prev : { ...prev, hasClaimed: true }
    );
  }, [
    selectedKey,
    isRivalTurn,
    step2ClaimsDone,
    recordPlayerAction,
    notePlayerActivity,
    triggerGuidedWrongTap,
    triggerHappyBurst,
    showGuidedToastMessage,
  ]);

  const handleConquerSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn) return;
    if (guidedStepRef.current !== null) {
      triggerGuidedWrongTap();
      return;
    }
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
    setGameState(next);
  }, [
    selectedKey,
    isRivalTurn,
    recordPlayerAction,
    notePlayerActivity,
    triggerGuidedWrongTap,
  ]);

  const handleBuildDistrict = useCallback(
    (district: DistrictType) => {
      if (!selectedKey || isRivalTurn) return;
      const step = guidedStepRef.current;
      if (step !== null && step !== 4) {
        triggerGuidedWrongTap();
        return;
      }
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

      if (step === 4) {
        const moldColor = CONFIG.molds[next.playerMold].color;
        triggerHappyBurst(selectedKey, moldColor);
        showGuidedToastMessage('Building ready! Faster income = faster growth.');
        completePlaytestTutorialStep(ptId, 'step_4');
        setSelectedKey(null);
        const remAff = getAffordableClaimableKeys(
          next,
          getClaimableHexKeys(next)
        );
        if (remAff.size > 0) {
          setGuidedStep(5);
          startPlaytestTutorialStep(ptId, 'step_5');
        } else {
          startPlaytestTutorialStep(ptId, 'step_5');
          completePlaytestTutorialStep(ptId, 'step_5');
          setStep6Phase('end_turn');
          setGuidedStep(6);
          startPlaytestTutorialStep(ptId, 'step_6');
        }
      }

      setTutorial((prev) =>
        prev.hasBuilt ? prev : { ...prev, hasBuilt: true }
      );
    },
    [
      selectedKey,
      isRivalTurn,
      recordPlayerAction,
      notePlayerActivity,
      triggerGuidedWrongTap,
      triggerHappyBurst,
      showGuidedToastMessage,
    ]
  );

  const handleAttackSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn) return;
    if (guidedStepRef.current !== null) {
      triggerGuidedWrongTap();
      return;
    }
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
    setGameState(next);
  }, [
    selectedKey,
    isRivalTurn,
    recordPlayerAction,
    notePlayerActivity,
    triggerGuidedWrongTap,
  ]);

  const handleToggleSpreadYeast = useCallback(() => {
    if (isRivalTurn || gameStateRef.current.isGameOver) return;
    if (guidedStepRef.current !== null) {
      triggerGuidedWrongTap();
      return;
    }
    notePlayerActivity();
    setSpreadYeastMode((prev) => {
      const next = !prev;
      if (next) {
        const cur = gameStateRef.current;
        const leechValid = getSpreadableYeastHexKeys(cur, 'leech').size > 0;
        const biofilmValid = getSpreadableYeastHexKeys(cur, 'biofilm').size > 0;
        if (selectedYeastStrain === 'biofilm' && !biofilmValid && leechValid) {
          setSelectedYeastStrain('leech');
        } else if (selectedYeastStrain !== 'biofilm' && !leechValid && biofilmValid) {
          setSelectedYeastStrain('biofilm');
        }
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
  }, [isRivalTurn, notePlayerActivity, triggerGuidedWrongTap, selectedYeastStrain]);

  const handleKillSelectedYeast = useCallback(() => {
    if (!selectedKey || isRivalTurn || gameStateRef.current.isGameOver) return;
    if (guidedStepRef.current !== null) {
      triggerGuidedWrongTap();
      return;
    }
    notePlayerActivity();
    const current = gameStateRef.current;
    const next = killEnemyYeast(current, selectedKey);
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
    recordPlayerAction({
      turn: current.turn,
      type: 'attack_bacteria',
      key: selectedKey,
      detail: 'attack_yeast',
      sugarCost: getYeastAttackCost(),
      moistureCost: 0,
      sporeCost: 0,
    });
    setGameState(next);
  }, [
    selectedKey,
    isRivalTurn,
    recordPlayerAction,
    notePlayerActivity,
    triggerGuidedWrongTap,
  ]);

  const handleSelectHex = useCallback(
    (key: string | null) => {
      notePlayerActivity();
      const step = guidedStepRef.current;
      if (step !== null) {
        if (step === 1 || step === 2 || step === 5) {
          if (key !== null && affordableClaimableKeys.has(key)) {
            setSelectedKey(key);
          } else {
            triggerGuidedWrongTap();
          }
          return;
        }
        if (step === 4) {
          if (
            key !== null &&
            canBuildDistrictOnHex(gameStateRef.current, key)
          ) {
            setSelectedKey(key);
          } else {
            triggerGuidedWrongTap();
          }
          return;
        }
        // Steps 3, 6, 7 do not accept hex taps
        triggerGuidedWrongTap();
        return;
      }

      if (spreadYeastMode) {
        if (key !== null && !isRivalTurn && spreadableYeastKeys.has(key)) {
          const current = gameStateRef.current;
          const next = spreadYeast(current, key, activeYeastStrain);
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
              detail: activeYeastStrain,
              sugarCost: CONFIG.yeastSpreadCost,
              moistureCost: 0,
              sporeCost: 0,
            });
            setGameState(next);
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
      setSelectedKey(key);
    },
    [
      spreadYeastMode,
      activeYeastStrain,
      isRivalTurn,
      spreadableYeastKeys,
      affordableClaimableKeys,
      recordPlayerAction,
      notePlayerActivity,
      triggerGuidedWrongTap,
    ]
  );

  const handleTapRivalAlert = useCallback(
    (alert: RivalAlertItem) => {
      if (guidedStepRef.current !== null) {
        triggerGuidedWrongTap();
        return;
      }
      if (alert.isSummary) {
        setShowLogHistory(true);
        return;
      }
      if (!alert.coord || !alert.key) return;
      const rivalColor = CONFIG.molds[gameStateRef.current.rival.mold].color;
      setFocusTarget((prev) => ({
        coord: { q: alert.coord!.q, r: alert.coord!.r },
        token: (prev?.token ?? 0) + 1,
      }));
      setAlertPulse((prev) => ({
        key: alert.key!,
        color: rivalColor,
        token: (prev?.token ?? 0) + 1,
      }));
    },
    [triggerGuidedWrongTap]
  );

  const handleBuyTrait = useCallback(
    (trait: TraitId) => {
      if (isRivalTurn) return;
      if (guidedStepRef.current !== null) {
        triggerGuidedWrongTap();
        return;
      }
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
      setGameState(next);
    },
    [isRivalTurn, recordPlayerAction, notePlayerActivity, triggerGuidedWrongTap]
  );

  const handleBuyEnzyme = useCallback(
    (enzyme: EnzymeId) => {
      if (isRivalTurn) return;
      if (guidedStepRef.current !== null) {
        triggerGuidedWrongTap();
        return;
      }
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
      setGameState(next);
    },
    [isRivalTurn, recordPlayerAction, notePlayerActivity, triggerGuidedWrongTap]
  );

  const handleBuyMutation = useCallback(
    (path: MutationPath) => {
      if (isRivalTurn) return;
      if (guidedStepRef.current !== null) {
        triggerGuidedWrongTap();
        return;
      }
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
    },
    [isRivalTurn, recordPlayerAction, notePlayerActivity, triggerGuidedWrongTap]
  );

  const handleFerment = useCallback(() => {
    if (isRivalTurn) return;
    if (guidedStepRef.current !== null) {
      triggerGuidedWrongTap();
      return;
    }
    notePlayerActivity();
    const current = gameStateRef.current;
    const next = ferment(current);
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
      type: 'ferment',
      detail: `+${CONFIG.fermentSporeGain} Spores`,
      sugarCost: CONFIG.fermentSugarCost,
      moistureCost: 0,
      sporeCost: 0,
    });
    setGameState(next);
  }, [isRivalTurn, recordPlayerAction, notePlayerActivity, triggerGuidedWrongTap]);

  const executeEndTurn = useCallback(() => {
    const current = gameStateRef.current;
    if (current.isGameOver || isRivalTurn) return;
    notePlayerActivity();

    // Auto-dismiss Tip 5 if active
    setTutorial((prev) =>
      prev.activeTip === 5 ? activateFromQueue(prev, current.turn) : prev
    );

    const completedTurn = current.turn;
    const playerTurnSeconds = (Date.now() - turnStartTimeRef.current) / 1000;
    const actionsSnapshot: PlayerTurnActions = { ...turnActionsRef.current };
    const playerBacteriaSnapshot: TurnBacteriaEvents =
      turnPlayerBacteriaRef.current;
    const logId = activeGameLogIdRef.current;
    const ptId = activePlaytestGameIdRef.current;
    const tutorialSafetyActive =
      (tutorialEnabled || isFirstGame) && !tutorial.skipped && current.turn < 6;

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
    const rivalSteps = planRivalTurnActions(
      afterRivalStart,
      (rec) => {
        rivalDecisions.push(rec);
      },
      tutorialSafetyActive ? { forbidConquest: true } : undefined
    );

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
        const bannerItems: RivalAlertItem[] =
          rivalAlerts.length <= MAX_RIVAL_ALERT_BANNERS
            ? rivalAlerts
            : [
                ...rivalAlerts.slice(0, MAX_RIVAL_ALERT_BANNERS),
                {
                  id: nextAlertSeq++,
                  text: `+${rivalAlerts.length - MAX_RIVAL_ALERT_BANNERS} more`,
                  coord: null,
                  key: null,
                  isSummary: true,
                },
              ];
        setRivalAlertQueue(bannerItems);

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
        const finished = finishTurnAfterRival(
          finalRivalState,
          tutorialSafetyActive ? { forbidNestSpawn: true } : undefined
        );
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

        // Guided tutorial transitions after turn ends
        if (!finished.isGameOver) {
          if (guidedStepRef.current === 3) {
            const gainedSugar = Math.max(
              0,
              finished.resources.sugar - finalRivalState.resources.sugar
            );
            triggerSugarFlight(gainedSugar);
            completePlaytestTutorialStep(ptId, 'step_3');
            const buildKey = findStep4BuildableKey(finished);
            if (buildKey) {
              setGuidedStep(4);
              startPlaytestTutorialStep(ptId, 'step_4');
            } else {
              startPlaytestTutorialStep(ptId, 'step_4');
              completePlaytestTutorialStep(ptId, 'step_4');
              const remAff = getAffordableClaimableKeys(
                finished,
                getClaimableHexKeys(finished)
              );
              if (remAff.size > 0) {
                setGuidedStep(5);
                startPlaytestTutorialStep(ptId, 'step_5');
              } else {
                setStep6Phase('end_turn');
                setGuidedStep(6);
                startPlaytestTutorialStep(ptId, 'step_6');
              }
            }
          } else if (
            guidedStepRef.current === 6 &&
            step6PhaseRef.current === 'end_turn'
          ) {
            setStep6Phase('watch_rival');
          }
        }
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
    tutorial.skipped,
    cancelRivalPlayback,
    recordPlayerAction,
    notePlayerActivity,
    syncPlaytestAndRefresh,
    triggerSugarFlight,
  ]);

  const handleEndTurn = useCallback(() => {
    if (gameStateRef.current.isGameOver || isRivalTurn) return;
    const step = guidedStepRef.current;
    if (step !== null) {
      if (step === 3 || (step === 6 && step6PhaseRef.current === 'end_turn')) {
        executeEndTurn();
      } else {
        triggerGuidedWrongTap();
      }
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
    triggerGuidedWrongTap,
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

  const handleContinueStep6 = useCallback(() => {
    const ptId = activePlaytestGameIdRef.current;
    completePlaytestTutorialStep(ptId, 'step_6');
    setGuidedStep(7);
    startPlaytestTutorialStep(ptId, 'step_7');
  }, []);

  const handleFinishStep7 = useCallback(() => {
    const ptId = activePlaytestGameIdRef.current;
    completePlaytestTutorialStep(ptId, 'step_7');
    markTutorialCompletedOnce();
    setIsFirstGame(false);
    setGuidedStep(null);
  }, []);

  // Reset per-step wrong-tap counter whenever the player moves to a new step or makes progress
  useEffect(() => {
    setGuidedWrongTapsOnStep(0);
  }, [guidedStep, step6Phase, step2ClaimsDone, ownedCount]);

  const handleGuidedShowMe = useCallback(() => {
    const step = guidedStepRef.current;
    if (step === null) return;
    notePlayerActivity();
    recordPlaytestTutorialAutoHelped(
      activePlaytestGameIdRef.current,
      `step_${step}`
    );
    const current = gameStateRef.current;

    const selectAndFocusHex = (key: string | null) => {
      if (!key) return false;
      const hex = current.hexes.get(key);
      if (!hex) return false;
      setSelectedKey(key);
      setFocusTarget((prev) => ({
        coord: { q: hex.q, r: hex.r },
        token: (prev?.token ?? 0) + 1,
      }));
      return true;
    };

    if (step === 1) {
      const target =
        step1TargetKey ??
        findCheapestClaimableKey(current, affordableClaimableKeys) ??
        Array.from(affordableClaimableKeys)[0] ??
        null;
      if (selectAndFocusHex(target)) {
        showGuidedToastMessage(
          formatTouchVerb('Hex selected! Now tap CLAIM below.', isTouchDevice)
        );
      }
      return;
    }

    if (step === 2 || step === 5) {
      const target =
        findCheapestClaimableKey(current, affordableClaimableKeys) ??
        Array.from(affordableClaimableKeys)[0] ??
        null;
      if (selectAndFocusHex(target)) {
        showGuidedToastMessage(
          formatTouchVerb('Hex selected! Now tap CLAIM below.', isTouchDevice)
        );
      }
      return;
    }

    if (step === 4) {
      let target: string | null =
        step4TargetKey && canBuildDistrictOnHex(current, step4TargetKey)
          ? step4TargetKey
          : null;
      if (!target) {
        for (const h of current.hexes.values()) {
          if (canBuildDistrictOnHex(current, h.key)) {
            target = h.key;
            break;
          }
        }
      }
      if (selectAndFocusHex(target)) {
        showGuidedToastMessage(
          formatTouchVerb(
            'Hex selected! Pick a building from the menu below.',
            isTouchDevice
          )
        );
      }
      return;
    }

    if (step === 3 || (step === 6 && step6PhaseRef.current === 'end_turn')) {
      setSelectedKey(null);
      endTurnBtnRef.current?.focus();
      showGuidedToastMessage(
        formatTouchVerb('Tap END TURN at the bottom right!', isTouchDevice)
      );
    }
  }, [
    step1TargetKey,
    step4TargetKey,
    affordableClaimableKeys,
    isTouchDevice,
    notePlayerActivity,
    showGuidedToastMessage,
  ]);

  const handleGuidedSkipStep = useCallback(() => {
    const step = guidedStepRef.current;
    if (step === null) return;
    notePlayerActivity();
    const ptId = activePlaytestGameIdRef.current;
    recordPlaytestTutorialStepSkipped(ptId, `step_${step}`);
    setSelectedKey(null);
    const current = gameStateRef.current;
    const remAff = getAffordableClaimableKeys(
      current,
      getClaimableHexKeys(current)
    );

    if (step === 1) {
      if (remAff.size > 0) {
        setStep2ClaimsDone(0);
        setGuidedStep(2);
        startPlaytestTutorialStep(ptId, 'step_2');
      } else {
        setGuidedStep(3);
        startPlaytestTutorialStep(ptId, 'step_3');
      }
      return;
    }
    if (step === 2) {
      setGuidedStep(3);
      startPlaytestTutorialStep(ptId, 'step_3');
      return;
    }
    if (step === 3) {
      if (findStep4BuildableKey(current)) {
        setGuidedStep(4);
        startPlaytestTutorialStep(ptId, 'step_4');
      } else if (remAff.size > 0) {
        setGuidedStep(5);
        startPlaytestTutorialStep(ptId, 'step_5');
      } else {
        setStep6Phase('end_turn');
        setGuidedStep(6);
        startPlaytestTutorialStep(ptId, 'step_6');
      }
      return;
    }
    if (step === 4) {
      if (remAff.size > 0) {
        setGuidedStep(5);
        startPlaytestTutorialStep(ptId, 'step_5');
      } else {
        setStep6Phase('end_turn');
        setGuidedStep(6);
        startPlaytestTutorialStep(ptId, 'step_6');
      }
      return;
    }
    if (step === 5) {
      setStep6Phase('end_turn');
      setGuidedStep(6);
      startPlaytestTutorialStep(ptId, 'step_6');
      return;
    }
    if (step === 6) {
      setGuidedStep(7);
      startPlaytestTutorialStep(ptId, 'step_7');
      return;
    }
    handleFinishStep7();
  }, [notePlayerActivity, handleFinishStep7]);

  const handleRaceBarClick = useCallback(() => {
    const step = guidedStepRef.current;
    if (step !== null && !(step === 6 && step6PhaseRef.current === 'watch_rival')) {
      triggerGuidedWrongTap();
      return;
    }
    recordPlaytestRaceBarTap(activePlaytestGameIdRef.current);
    setShowWinConditions(true);
  }, [triggerGuidedWrongTap]);

  const handleSkipTurns = useCallback(() => {
    cancelRivalPlayback();
    setRivalAlertQueue([]);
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

  const selectedYieldDescription = useMemo(() => {
    if (!selectedHex || !selectedDef) return '';
    const playerBrushDmg = gameState.playerTraits.includes('antibiotic_surge')
      ? CONFIG.antibioticSurgeBrushDamage
      : CONFIG.brushDamage;
    const rivalBrushDmg = gameState.rival.traits.includes('antibiotic_surge')
      ? CONFIG.antibioticSurgeBrushDamage
      : CONFIG.brushDamage;

    if (selectedHex.owner === 'rival') {
      const leeched = isHexLeechedByEnemy(
        gameState.yeastCells,
        'rival',
        selectedHex
      );
      const leechTag = gameState.playerTraits.includes('osmotic_yeast')
        ? 'Leeched (¼)'
        : 'Leeched (½)';
      const parts = formatYieldParts(
        selectedHex,
        gameState.playerTraits,
        gameState.rival.traits,
        gameState.playerMold,
        gameState.rival.mold,
        gameState.yeastCells,
        gameState.enzymes,
        gameState.rival.enzymes
      );
      if (selectedHex.isCapital) {
        return leeched
          ? `${parts.join(', ')} · ${leechTag} · Acts as Brush (${rivalBrushDmg} dmg/turn)`
          : `${parts.join(', ')} · Acts as Brush (${rivalBrushDmg} dmg/turn)`;
      }
      if (selectedHex.district) {
        const distDef = getDistrictDefinition(selectedHex.district);
        const baseText = leeched
          ? parts.length > 0
            ? `${parts.join(', ')} · ${leechTag}`
            : `${leechTag} · No yield`
          : parts.length > 0
            ? parts.join(', ')
            : 'No yield';
        if (distDef.fightsBacteria) {
          return `${baseText} · ${distDef.name} (${rivalBrushDmg} dmg/turn)`;
        }
        return `${baseText} · ${distDef.name}`;
      }
      if (leeched) {
        return parts.length > 0
          ? `${parts.join(', ')} · ${leechTag}`
          : `${leechTag} · No yield`;
      }
      return parts.length > 0 ? parts.join(', ') : 'No yield';
    }
    if (selectedHex.terrain === 'counter') {
      if (selectedHex.owner === 'player') {
        return selectedHex.district
          ? `Bridge · ${getDistrictDefinition(selectedHex.district).name}`
          : 'Bridge · No yield';
      }
      return `No yield · Bridge (+${CONFIG.bridgeExtra} extra Sugar)`;
    }
    const habitableForPlayer = isHabitableForColony(
      'player',
      selectedHex.terrain,
      gameState.playerTraits,
      gameState.playerMold,
      gameState.enzymes
    );
    if (!habitableForPlayer && selectedHex.owner === null) {
      if (selectedHex.terrain === 'butter_plains') {
        return `Needs Lipase (${CONFIG.enzymeCost} Spores)`;
      }
      if (selectedHex.terrain === 'jam_sea') {
        return `Needs Pectinase (${CONFIG.enzymeCost} Spores)`;
      }
      if (selectedHex.terrain === 'salt_field') {
        return `Needs Halotolerance (${CONFIG.enzymeCost} Spores)`;
      }
      if (selectedHex.terrain === 'burnt_lands') {
        return hasFireWaker(gameState.rival.mold)
          ? 'Not habitable for you · Neurospora can claim (+1 Sugar, +1 Spores)'
          : 'Only Neurospora can claim (+1 Sugar, +1 Spores)';
      }
      if (selectedHex.terrain === 'crust') {
        if (isAdjacentToColony(gameState.hexes, selectedHex, 'player')) {
          return 'Needs Citric Etch';
        }
        return 'Impassable border';
      }
      return selectedDef.blocks ? 'Impassable border' : 'Not habitable yet';
    }
    if (selectedHex.terrain === 'crust') {
      const crumbSugar =
        CONFIG.terrains.crumb.yield.sugar +
        (gameState.playerTraits.includes('amylase_burst')
          ? CONFIG.amylaseCrumbSugarBonus
          : 0);
      return `Turns into Crumb (+${crumbSugar} Sugar) · +${CONFIG.citricEtchExtraSugarCost} extra Sugar`;
    }
    const playerLeeched =
      selectedHex.owner === 'player' &&
      isHexLeechedByEnemy(gameState.yeastCells, 'player', selectedHex);
    const playerLeechTag = gameState.rival.traits.includes('osmotic_yeast')
      ? 'Leeched (¼)'
      : 'Leeched (½)';
    const parts = formatYieldParts(
      selectedHex,
      gameState.playerTraits,
      gameState.rival.traits,
      gameState.playerMold,
      gameState.rival.mold,
      gameState.yeastCells,
      gameState.enzymes,
      gameState.rival.enzymes
    );
    if (selectedHex.isCapital) {
      return playerLeeched
        ? `${parts.join(', ')} · ${playerLeechTag} · Acts as Brush (${playerBrushDmg} dmg/turn)`
        : `${parts.join(', ')} · Acts as Brush (${playerBrushDmg} dmg/turn)`;
    }
    if (selectedHex.district) {
      const distDef = getDistrictDefinition(selectedHex.district);
      const baseText = playerLeeched
        ? parts.length > 0
          ? `${parts.join(', ')} · ${playerLeechTag}`
          : `${playerLeechTag} · No yield`
        : parts.length > 0
          ? parts.join(', ')
          : 'No yield';
      if (distDef.fightsBacteria) {
        return `${baseText} · ${distDef.name} (${playerBrushDmg} dmg/turn)`;
      }
      return `${baseText} · ${distDef.name}`;
    }
    if (playerLeeched) {
      return parts.length > 0
        ? `${parts.join(', ')} · ${playerLeechTag}`
        : `${playerLeechTag} · No yield`;
    }
    if (selectedHex.terrain === 'flour_dunes') {
      return parts.length > 0
        ? `${parts.join(', ')} · 1 cheaper to claim`
        : 'No yield · 1 cheaper to claim';
    }
    if (parts.length === 0) return 'No yield';
    return parts.join(', ');
  }, [
    selectedHex,
    selectedDef,
    gameState.hexes,
    gameState.playerTraits,
    gameState.rival.traits,
    gameState.playerMold,
    gameState.rival.mold,
    gameState.yeastCells,
    gameState.enzymes,
    gameState.rival.enzymes,
  ]);

  const selectedStatusLabel = useMemo(() => {
    if (!selectedHex || !selectedDef) return '';
    const rName = CONFIG.molds[gameState.rival.mold].name;
    if (selectedHex.owner === 'player') {
      if (selectedHex.isCapital) return 'Your Capital';
      return selectedHex.district
        ? getDistrictDefinition(selectedHex.district).name
        : 'Owned';
    }
    if (selectedHex.owner === 'rival') {
      if (selectedHex.isCapital) return `${rName} Capital`;
      return selectedHex.district
        ? `${rName} · ${getDistrictDefinition(selectedHex.district).name}`
        : rName;
    }
    if (selectedSwarm && selectedNest) return 'Swarm on Nest';
    if (selectedSwarm) return 'Swarm';
    if (selectedNest)
      return selectedNest.awake ? 'Nest · Awake' : 'Nest · Sleeping';
    if (selectedHex.terrain === 'counter') {
      return selectedCanClaim ? 'Bridge · Claimable' : 'Bare counter';
    }
    const habitableForPlayer = isHabitableForColony(
      'player',
      selectedHex.terrain,
      gameState.playerTraits,
      gameState.playerMold,
      gameState.enzymes
    );
    if (!habitableForPlayer) {
      if (getRequiredEnzymeForTerrain(selectedHex.terrain) !== null) {
        return 'Locked';
      }
      return selectedDef.blocks ? 'Blocks' : 'Uninhabitable';
    }
    return selectedCanClaim ? 'Claimable' : 'Unclaimed';
  }, [
    selectedHex,
    selectedDef,
    selectedSwarm,
    selectedNest,
    selectedCanClaim,
    gameState.playerTraits,
    gameState.playerMold,
    gameState.rival.mold,
    gameState.enzymes,
  ]);

  const gameOverSummary = useMemo(() => {
    if (!gameState.isGameOver) return null;
    const isVictory = gameState.winner === 'player';
    const rName = CONFIG.molds[gameState.rival.mold].name;
    let reasonText = '';

    if (gameState.gameOverReason === 'capture') {
      reasonText = isVictory
        ? `Capital capture — you took ${rName}'s Capital on turn ${gameState.turn}.`
        : `Capital capture — ${rName} took your Capital on turn ${gameState.turn}.`;
    } else if (gameState.gameOverReason === 'domination') {
      const targetPct = Math.round(
        getMapTypeDefinition(gameState.mapType).dominationFraction * 100
      );
      const winnerHexes = isVictory
        ? habitableControl.playerHabitable
        : habitableControl.rivalHabitable;
      const total = Math.max(1, habitableControl.totalHabitable);
      const actualPct = Math.round((winnerHexes / total) * 100);
      reasonText = isVictory
        ? `Domination — you held ${winnerHexes}/${total} food hexes (${actualPct}%, target ${targetPct}%) on turn ${gameState.turn}.`
        : `Domination — ${rName} held ${winnerHexes}/${total} food hexes (${actualPct}%, target ${targetPct}%) on turn ${gameState.turn}.`;
    } else if (gameState.gameOverReason === 'consumed') {
      reasonText = isVictory
        ? `Bacteria consumed ${rName}'s Capital on turn ${gameState.turn}.`
        : `Bacteria consumed your Capital on turn ${gameState.turn}.`;
    } else {
      const pScore = playerScoreBreakdown.total;
      const rScore = rivalScoreBreakdown.total;
      if (pScore === rScore) {
        reasonText = `Time up at turn ${CONFIG.turnLimit} — tied at Score ${pScore} (tie goes to you).`;
      } else if (isVictory) {
        reasonText = `Time up at turn ${CONFIG.turnLimit} — you led Score ${pScore} to ${rScore}.`;
      } else {
        reasonText = `Time up at turn ${CONFIG.turnLimit} — ${rName} led Score ${rScore} to ${pScore}.`;
      }
    }

    return {
      title: isVictory ? 'Victory' : 'Defeat',
      isVictory,
      reasonText,
    };
  }, [gameState, habitableControl, playerScoreBreakdown, rivalScoreBreakdown]);

  const seedChanged = seedDraft.trim() !== String(gameState.seed);
  const netMoisture = turnIncome.moisture - nextUpkeep - playerDryDrain;
  const turnsUntilZeroMoisture =
    netMoisture < 0
      ? gameState.resources.moisture <= 0
        ? 1
        : Math.ceil(gameState.resources.moisture / Math.abs(netMoisture))
      : null;
  const showDroughtSoonWarning =
    !gameState.isDrought &&
    !gameState.isGameOver &&
    turnsUntilZeroMoisture !== null &&
    turnsUntilZeroMoisture <= 3;

  // Contextual tutorial tips (only evaluate AFTER the 7-step guided tutorial finishes)
  useEffect(() => {
    if (
      CONFIG.playtestMinimal ||
      screen !== 'playing' ||
      !tutorialEnabled ||
      tutorial.skipped ||
      guidedStep !== null ||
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
    guidedStep,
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
    setGuidedStep(null);
    setSelectedKey(null);
    setTutorial((prev) => ({
      ...prev,
      skipped: true,
      activeTip: null,
      queue: [],
    }));
  }, [isFirstGame]);

  const handleToggleEvolve = useCallback(() => {
    if (guidedStepRef.current !== null) {
      triggerGuidedWrongTap();
      return;
    }
    const nextOpen = !showEvolve;
    setShowEvolve(nextOpen);
    if (nextOpen) {
      setTutorial((prev) =>
        prev.activeTip === 8
          ? activateFromQueue(prev, gameStateRef.current.turn)
          : prev
      );
    }
  }, [showEvolve, triggerGuidedWrongTap]);

  const visibleTutorialTip: TutorialTipId | null =
    screen === 'playing' &&
    tutorialEnabled &&
    !tutorial.skipped &&
    guidedStep === null &&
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

  const playerSharePct =
    habitableControl.totalHabitable > 0
      ? (habitableControl.playerHabitable / habitableControl.totalHabitable) * 100
      : 0;
  const rivalSharePct =
    habitableControl.totalHabitable > 0
      ? (habitableControl.rivalHabitable / habitableControl.totalHabitable) * 100
      : 0;

  const isGuidedLocked =
    screen === 'playing' &&
    guidedStep !== null &&
    !showMatchBanner &&
    !gameState.isGameOver;

  const isEndTurnEnabledInTutorial =
    guidedStep === null ||
    guidedStep === 3 ||
    (guidedStep === 6 && step6Phase === 'end_turn');

  // Map hex keys highlighted by either the guided tutorial, the End Turn nudge, or contextual tips
  const tutorialHighlightKeys = useMemo(() => {
    if (screen !== 'playing' || gameState.isGameOver || isRivalTurn) {
      return EMPTY_KEY_SET;
    }
    if (guidedStep === 1 && step1TargetKey) {
      return new Set([step1TargetKey]);
    }
    if (guidedStep === 2 || guidedStep === 5) {
      return affordableClaimableKeys;
    }
    if (guidedStep === 4 && step4TargetKey) {
      return new Set([step4TargetKey]);
    }
    if (nudgeHighlightActive) {
      return affordableClaimableKeys;
    }
    // Non-locking target highlights for contextual tips after Step 7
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
    guidedStep,
    step1TargetKey,
    step4TargetKey,
    affordableClaimableKeys,
    nudgeHighlightActive,
    visibleTutorialTip,
    conquerableKeys,
    spreadableYeastKeys,
  ]);

  const guidedStepInfo: GuidedStepInfo | null = useMemo(() => {
    if (
      screen !== 'playing' ||
      guidedStep === null ||
      showMatchBanner ||
      isRivalTurn ||
      gameState.isGameOver ||
      showOnboardingCards ||
      showHowToGuide
    ) {
      return null;
    }

    const sortNearest = (keys: Set<string>, limit: number): AxialCoord[] => {
      const list: Array<{ coord: AxialCoord; dist: number }> = [];
      for (const k of keys) {
        const h = gameState.hexes.get(k);
        if (!h) continue;
        list.push({
          coord: { q: h.q, r: h.r },
          dist: hexDistance(h, gameState.playerCapitalCoord),
        });
      }
      list.sort((a, b) => a.dist - b.dist);
      return list.slice(0, limit).map((item) => item.coord);
    };

    let targetHexKey: string | null = null;
    let targetHexCoords: AxialCoord[] = [];
    let hexSelected = false;
    let targetDomRef: React.RefObject<HTMLElement | null> | undefined;

    if (guidedStep === 1) {
      targetHexKey = step1TargetKey;
      const h = step1TargetKey ? gameState.hexes.get(step1TargetKey) : null;
      if (h) targetHexCoords = [{ q: h.q, r: h.r }];
      hexSelected =
        selectedKey !== null &&
        affordableClaimableKeys.has(selectedKey) &&
        selectedCanClaim;
      if (hexSelected) targetDomRef = claimBtnRef;
    } else if (guidedStep === 2 || guidedStep === 5) {
      targetHexCoords = sortNearest(affordableClaimableKeys, 6);
      hexSelected =
        selectedKey !== null &&
        affordableClaimableKeys.has(selectedKey) &&
        selectedCanClaim;
      if (hexSelected) targetDomRef = claimBtnRef;
    } else if (guidedStep === 3) {
      targetDomRef = endTurnBtnRef;
    } else if (guidedStep === 4) {
      targetHexKey = step4TargetKey;
      const h = step4TargetKey ? gameState.hexes.get(step4TargetKey) : null;
      if (h) targetHexCoords = [{ q: h.q, r: h.r }];
      hexSelected = selectedKey !== null && selectedCanBuild;
      if (hexSelected) targetDomRef = buildGridRef;
    } else if (guidedStep === 6) {
      targetDomRef =
        step6Phase === 'end_turn' ? endTurnBtnRef : dominationBarRef;
    }

    return {
      step: guidedStep,
      step6Phase,
      step2ClaimsDone,
      targetHexKey,
      targetHexCoords,
      targetDomRef,
      hexSelected,
      isFirstGame,
      isTouchDevice,
      shakeToken: guidedShakeToken,
      wrongTapsOnStep: guidedWrongTapsOnStep,
      stepProgressKey: `${guidedStep}:${step6Phase}:${step2ClaimsDone}:${ownedCount}`,
    };
  }, [
    screen,
    guidedStep,
    step6Phase,
    step2ClaimsDone,
    ownedCount,
    showMatchBanner,
    isRivalTurn,
    gameState.isGameOver,
    gameState.hexes,
    gameState.playerCapitalCoord,
    showOnboardingCards,
    showHowToGuide,
    step1TargetKey,
    step4TargetKey,
    affordableClaimableKeys,
    selectedKey,
    selectedCanClaim,
    selectedCanBuild,
    isFirstGame,
    isTouchDevice,
    guidedShakeToken,
    guidedWrongTapsOnStep,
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

  const renderUploadToast = () => {
    if (!uploadToast) return null;
    return (
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-4 right-4 z-50 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-xl backdrop-blur-md ${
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
          onStart={handleStartFromStartScreen}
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
        {renderUploadToast()}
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
    <div className="relative h-dvh w-screen overflow-hidden bg-[#0b0d12] font-sans text-slate-100">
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
        claimableKeys={claimableKeys}
        conquerableKeys={conquerableKeys}
        settlingKeys={settlingKeys}
        damagedKeys={damagedKeys}
        wornLevels={wornLevels}
        conquestBadges={conquestBadges}
        pressureHighlightKeys={pressureHighlightKeys}
        spreadYeastKeys={spreadYeastMode ? spreadableYeastKeys : EMPTY_KEY_SET}
        spreadYeastStrain={activeYeastStrain}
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
          guidedStep === 2 ||
          guidedStep === 5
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
        <div
          ref={topBarRef}
          className="pointer-events-auto border-b border-white/10 bg-[#0e121b]/92 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2 sm:px-5 sm:py-2.5">
            <div className="grid grid-cols-3 gap-x-3 text-[11px] sm:flex sm:items-center sm:gap-x-6 sm:text-sm">
              <div
                ref={sugarRef}
                className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5 whitespace-nowrap"
              >
                <span className="text-[10px] text-slate-400 sm:text-xs">Sugar</span>
                <span className="font-mono font-semibold tabular-nums text-amber-200">
                  {gameState.resources.sugar}{' '}
                  <span className="font-normal text-amber-200/70">
                    (+{turnIncome.sugar}
                    {playerYeastUpkeep > 0
                      ? ` −${playerYeastUpkeep} yeast`
                      : ''}
                    )
                  </span>
                </span>
              </div>

              <div
                ref={moistureRef}
                className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5"
              >
                <span className="text-[10px] text-slate-400 sm:text-xs whitespace-nowrap">
                  Moisture
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                    gameState.isDrought || netMoisture < 0
                      ? 'text-amber-300'
                      : 'text-sky-300'
                  }`}
                >
                  {gameState.resources.moisture}{' '}
                  <span className="font-normal text-slate-400">
                    (+{turnIncome.moisture}/-{nextUpkeep})
                  </span>
                </span>
                {playerDryDrain > 0 && (
                  <span className="font-sans text-[10px] font-semibold leading-tight text-sky-400 sm:text-xs sm:whitespace-nowrap">
                    −{playerDryDrain} Moisture/turn (Dry yeast)
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5 whitespace-nowrap">
                <span className="text-[10px] text-slate-400 sm:text-xs">Spores</span>
                <span
                  className="font-mono font-semibold tabular-nums"
                  style={{ color: playerMoldDef.textColor }}
                >
                  {gameState.resources.spores}{' '}
                  <span className="font-normal opacity-70">
                    (+{turnIncome.spores})
                  </span>
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="flex flex-col items-end sm:flex-row sm:items-baseline sm:gap-1">
                <span className="text-[10px] text-slate-400 sm:hidden">Turn</span>
                <div className="font-mono text-xs font-semibold tabular-nums text-slate-100 whitespace-nowrap sm:text-sm">
                  <span className="hidden sm:inline">Turn </span>
                  {gameState.turn} / {CONFIG.turnLimit}
                </div>
              </div>
              {!CONFIG.playtestMinimal && (
                <button
                  type="button"
                  onClick={() => {
                    if (isGuidedLocked) {
                      triggerGuidedWrongTap();
                      return;
                    }
                    setShowEvolve(false);
                    setShowSaves(false);
                    setShowFieldGuide(true);
                  }}
                  aria-disabled={isGuidedLocked || undefined}
                  aria-label="Open Field Guide"
                  title="Field Guide"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/18 bg-white/8 text-xs font-bold text-slate-100 transition-colors active:scale-95 ${
                    isGuidedLocked
                      ? 'cursor-not-allowed opacity-40'
                      : 'hover:border-white/35 hover:bg-white/15'
                  }`}
                >
                  ?
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isGuidedLocked) {
                    triggerGuidedWrongTap();
                    return;
                  }
                  setShowEvolve(false);
                  setShowSaves(true);
                }}
                disabled={isRivalTurn}
                aria-disabled={isGuidedLocked || undefined}
                className={`rounded border border-white/14 bg-white/6 px-2 py-1 text-[11px] font-semibold text-slate-200 transition-colors disabled:opacity-40 whitespace-nowrap ${
                  isGuidedLocked
                    ? 'cursor-not-allowed opacity-40'
                    : 'hover:border-white/30 hover:bg-white/12 hover:text-white'
                }`}
              >
                Menu
              </button>
              {devMode && !showDebug && (
                <button
                  type="button"
                  onClick={() => setShowDebug(true)}
                  className="rounded border border-white/12 px-2 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:border-white/25 hover:text-slate-200 whitespace-nowrap"
                >
                  Debug
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Always-visible Race Bar under top HUD — animated on change, clickable for win conditions */}
        {(() => {
          const dominationPercent = Math.round(
            currentMapDominationFraction * 100
          );
          const dominationGoalHexes = Math.ceil(
            habitableControl.totalHabitable * currentMapDominationFraction
          );
          const isStep6Pulse =
            guidedStep === 6 && step6Phase === 'watch_rival';
          return (
            <button
              ref={dominationBarRef}
              type="button"
              onClick={handleRaceBarClick}
              aria-label={`Territory race: You ${habitableControl.playerHabitable}, Rival ${habitableControl.rivalHabitable}, Goal ${dominationPercent}%. ${isTouchDevice ? 'Tap' : 'Click'} for win conditions.`}
              className={`pointer-events-auto block w-full border-b border-white/10 bg-[#0c1018]/92 text-left backdrop-blur-sm transition-colors hover:bg-[#111726]/95 ${
                isStep6Pulse ? 'race-bar-pulse' : ''
              }`}
            >
              <div className="mx-auto flex max-w-4xl items-center px-3 py-1.5 sm:px-5">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] leading-snug text-slate-300 sm:text-xs">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span
                        key={`you-${raceBarPopToken}`}
                        className={`inline-flex items-center gap-1 whitespace-nowrap ${
                          raceBarPopToken > 0 ? 'race-count-pop' : ''
                        }`}
                      >
                        <span
                          className="font-semibold"
                          style={{ color: playerMoldDef.textColor }}
                        >
                          You
                        </span>{' '}
                        <span className="font-mono font-bold tabular-nums text-white">
                          {habitableControl.playerHabitable}
                        </span>
                      </span>
                      {playerOverextended && (
                        <span className="rounded border border-amber-400/45 bg-amber-500/18 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-200">
                          Overextended: borders 1 easier to take
                        </span>
                      )}
                      <span className="text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span
                        key={`rival-${raceBarPopToken}`}
                        className={`inline-flex items-center gap-1 whitespace-nowrap ${
                          raceBarPopToken > 0 ? 'race-count-pop' : ''
                        }`}
                      >
                        <span
                          className="font-semibold"
                          style={{ color: rivalMoldDef.textColor }}
                        >
                          Rival
                        </span>{' '}
                        <span className="font-mono font-bold tabular-nums text-white">
                          {habitableControl.rivalHabitable}
                        </span>
                      </span>
                      {rivalOverextended && (
                        <span className="rounded border border-amber-400/45 bg-amber-500/18 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-200">
                          Overextended
                        </span>
                      )}
                      <span className="text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span className="whitespace-nowrap text-slate-300">
                        Goal{' '}
                        <span className="font-mono font-semibold tabular-nums text-white">
                          {dominationPercent}%
                        </span>
                        <span className="hidden text-slate-500 sm:inline">
                          {' '}
                          ({dominationGoalHexes})
                        </span>
                      </span>
                    </div>

                    <span className="inline-flex items-baseline gap-1 text-[10px] text-slate-400 sm:text-[11px]">
                      <span>Score</span>
                      <span
                        className="font-mono font-semibold tabular-nums"
                        style={{ color: playerMoldDef.textColor }}
                      >
                        {playerScoreBreakdown.total}
                      </span>
                      <span className="text-slate-600">vs</span>
                      <span
                        className="font-mono font-semibold tabular-nums"
                        style={{ color: rivalMoldDef.textColor }}
                      >
                        {rivalScoreBreakdown.total}
                      </span>
                    </span>
                  </div>

                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="absolute inset-y-0 left-0 transition-all duration-300"
                      style={{
                        width: `${playerSharePct}%`,
                        backgroundColor: playerMoldDef.color,
                      }}
                    />
                    <div
                      className="absolute inset-y-0 right-0 transition-all duration-300"
                      style={{
                        width: `${rivalSharePct}%`,
                        backgroundColor: rivalMoldDef.color,
                      }}
                    />
                    {/* Domination goal marker */}
                    <div
                      className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white/90 shadow-sm"
                      style={{ left: `${currentMapDominationFraction * 100}%` }}
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>
            </button>
          );
        })()}

        {/* Drought Soon Warning */}
        {showDroughtSoonWarning && (
          <div
            role="status"
            className="pointer-events-auto border-b border-amber-400/30 bg-amber-950/85 px-3 py-1 text-center text-xs font-medium text-amber-200 backdrop-blur-sm"
          >
            Drought soon: claims will cost double.
          </div>
        )}

        {/* DROUGHT Banner */}
        {gameState.isDrought && !gameState.isGameOver && (
          <div
            role="status"
            className="pointer-events-auto border-b border-amber-400/35 bg-amber-950/92 px-3 py-1.5 text-center text-xs font-medium text-amber-200 backdrop-blur-sm sm:text-sm"
          >
            <span className="font-bold text-amber-100">
              Drought – claims cost double and you can lose hexes. Kill the dry yeast or build Dew Taps.
            </span>
            {gameState.lastDroughtLostKey && (
              <span className="ml-2 text-amber-300/90">· 1 outer hex lost</span>
            )}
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

        {/* Rival alert banner at the top of the map */}
        {activeRivalAlert && !gameState.isGameOver && (
          <div className="pointer-events-none flex justify-center px-3 pt-2">
            <button
              type="button"
              onClick={() => handleTapRivalAlert(activeRivalAlert)}
              className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-lg border px-3.5 py-2 text-left text-xs font-bold tracking-wide shadow-xl backdrop-blur-md transition-transform sm:text-sm ${
                activeRivalAlert.coord || activeRivalAlert.isSummary
                  ? 'cursor-pointer hover:brightness-110 active:scale-[0.98]'
                  : 'cursor-default'
              }`}
              style={{
                backgroundColor: rivalMoldDef.color,
                color: rivalMoldDef.contrastText,
                borderColor: 'rgba(255, 255, 255, 0.28)',
                boxShadow: `0 10px 26px -8px ${rivalMoldDef.color}88`,
              }}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor: rivalMoldDef.contrastText,
                  opacity: 0.75,
                }}
                aria-hidden="true"
              />
              <span className="min-w-0 truncate">{activeRivalAlert.text}</span>
              {activeRivalAlert.coord && (
                <span
                  className="ml-1 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.16)',
                  }}
                >
                  Locate
                </span>
              )}
            </button>
          </div>
        )}

        {/* Top banner while choosing a border hex & strain for Spread Yeast */}
        {spreadYeastMode && !gameState.isGameOver && (
          <div className="pointer-events-none flex justify-center px-3 pt-2">
            <div className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-2xl border border-[#f3e2b3]/40 bg-[#101624]/95 px-3 py-2 text-xs font-medium text-slate-100 shadow-lg backdrop-blur-md">
              <div className="flex flex-wrap items-stretch justify-center gap-1.5">
                <button
                  type="button"
                  disabled={spreadableLeechKeys.size === 0}
                  onClick={() => setSelectedYeastStrain('leech')}
                  className={`flex flex-col items-start rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                    spreadableLeechKeys.size === 0
                      ? 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
                      : activeYeastStrain === 'leech'
                        ? 'border-[#f3e2b3] bg-[#f3e2b3] text-[#17120a]'
                        : 'border-white/15 bg-[#0b101b] text-slate-200 hover:border-[#f3e2b3]/50 hover:text-white'
                  }`}
                >
                  <span className="text-[11px] font-bold">Leech (attack)</span>
                  <span
                    className={`text-[10px] ${
                      activeYeastStrain === 'leech' && spreadableLeechKeys.size > 0
                        ? 'text-[#3a2c14]'
                        : 'text-slate-400'
                    }`}
                  >
                    {playerHasOsmoticYeast
                      ? 'Enemy border · ¼ yield & helps conquer · 4 turns'
                      : 'Enemy border · ½ yield & helps conquer · 4 turns'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={spreadableBiofilmKeys.size === 0}
                  onClick={() => setSelectedYeastStrain('biofilm')}
                  className={`flex flex-col items-start rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                    spreadableBiofilmKeys.size === 0
                      ? 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
                      : activeYeastStrain === 'biofilm'
                        ? 'border-teal-300 bg-teal-300 text-slate-950'
                        : 'border-white/15 bg-[#0b101b] text-teal-100/90 hover:border-teal-300/50 hover:text-white'
                  }`}
                >
                  <span className="text-[11px] font-bold">Biofilm (defend)</span>
                  <span
                    className={`text-[10px] ${
                      activeYeastStrain === 'biofilm' && spreadableBiofilmKeys.size > 0
                        ? 'text-teal-950/80'
                        : 'text-slate-400'
                    }`}
                  >
                    Your border · blocks conquest · 3 turns
                  </span>
                </button>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span>
                  {isTouchDevice ? 'Tap' : 'Click'}{' '}
                  {activeYeastStrain === 'biofilm'
                    ? 'your non-Capital border hex'
                    : 'an enemy border hex'}{' '}
                  (Free · {CONFIG.yeastUpkeepCost} Sugar/turn upkeep)
                </span>
                <button
                  type="button"
                  onClick={() => setSpreadYeastMode(false)}
                  className="font-bold text-slate-200 underline decoration-white/30 underline-offset-2 transition-colors hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Short happy toast when completing a guided tutorial step */}
        {guidedToast && !gameState.isGameOver && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none flex justify-center px-3 pt-2"
          >
            <div
              className="rounded-xl border px-3.5 py-1.5 text-xs font-bold shadow-xl backdrop-blur-md sm:text-[13px]"
              style={{
                borderColor: `${playerMoldDef.color}88`,
                backgroundColor: '#101827f2',
                color: playerMoldDef.textColor,
              }}
            >
              {guidedToast}
            </div>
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
                Claim {cost} Sugar
              </span>
            </div>
          );
        })()}

      {/* Bottom HUD + Selection panel (floating next to selected hex on wide screens >= 768px) */}
      {!gameState.isGameOver && (() => {
        const selectedHexCard =
          selectedHex && selectedDef ? (
            <div className="pointer-events-auto flex flex-col gap-2.5 rounded-xl border border-white/14 bg-[#111622]/95 px-3.5 py-3 shadow-2xl backdrop-blur-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className="mt-0.5 h-9 w-9 shrink-0 rounded-lg border border-black/35 shadow-inner"
                      style={{
                        backgroundColor: selectedDef.color,
                        boxShadow:
                          selectedHex.owner === 'player'
                            ? `inset 0 0 0 2px ${playerMoldDef.color}`
                            : selectedHex.owner === 'rival'
                              ? `inset 0 0 0 2px ${rivalMoldDef.color}`
                              : undefined,
                      }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm font-semibold leading-snug text-white">
                        <span>{selectedDef.name}</span>
                        <span className="text-slate-500" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            selectedSwarm || selectedNest
                              ? 'text-lime-300'
                              : selectedHex.owner === null
                                ? selectedCanClaim
                                  ? 'text-slate-200'
                                  : 'text-slate-400'
                                : ''
                          }`}
                          style={
                            selectedSwarm || selectedNest
                              ? undefined
                              : selectedHex.owner === 'player'
                                ? { color: playerMoldDef.textColor }
                                : selectedHex.owner === 'rival'
                                  ? { color: rivalMoldDef.textColor }
                                  : undefined
                          }
                        >
                          {selectedStatusLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs leading-snug text-slate-300">
                        {selectedHex.owner === null &&
                          lockedFoodKeys.has(selectedHex.key) && (
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="shrink-0 text-amber-300"
                              aria-hidden="true"
                            >
                              <rect x="4" y="11" width="16" height="10" rx="2" />
                              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                            </svg>
                          )}
                        <span>{selectedYieldDescription}</span>
                      </p>
                      {(selectedSwarm || selectedNest) && (
                        <p className="mt-0.5 font-mono text-[11px] leading-snug tabular-nums text-lime-200/90">
                          {selectedSwarm &&
                            `Swarm ${selectedSwarm.hp}/${selectedSwarm.maxHp} HP`}
                          {selectedSwarm && selectedNest ? ' · ' : ''}
                          {selectedNest &&
                            `Nest ${selectedNest.hp}/${selectedNest.maxHp} HP (${selectedNest.awake ? 'Awake' : 'Sleeping'})`}
                          {!selectedCanAttack ? ' · Out of range' : ''}
                        </p>
                      )}
                      {selectedIsAirborneClaim && (
                        <p
                          className="mt-0.5 text-[11px] leading-snug opacity-90"
                          style={{ color: playerMoldDef.textColor }}
                        >
                          Airborne Conidia · distance 2 (+{CONFIG.airborneExtraSugarCost} Sugar)
                        </p>
                      )}
                      {selectedHex.owner === 'player' &&
                        isHexDamagedBy(gameState, selectedHex, 'rival') && (
                          <p className="mt-0.5 text-[11px] leading-snug text-orange-300/95">
                            Damaged: 1 more hit from the rival will take this hex.
                          </p>
                        )}
                      {selectedIsRivalHex && selectedConquestBreakdown && (
                        <>
                          <p
                            className={`mt-1 text-xs leading-snug ${
                              selectedConquestBreakdown.canConquerWithSugar
                                ? 'text-emerald-300/95'
                                : 'text-amber-200/95'
                            }`}
                          >
                            {selectedConquestBreakdown.blockedReason
                              ? selectedConquestBreakdown.blockedReason
                              : `Support ${selectedConquestBreakdown.support}/${selectedConquestBreakdown.needed} (${selectedConquestBreakdown.attackerNeighbors} neighbours${selectedConquestBreakdown.pressure > 0 ? `, +${selectedConquestBreakdown.pressure} pressure` : ''}${selectedConquestBreakdown.yeastBonus > 0 ? `, +${selectedConquestBreakdown.yeastBonus} yeast` : ''})`}
                          </p>
                          {selectedConquestBreakdown.settlingExtra > 0 && (
                            <p className="mt-0.5 text-[11px] leading-snug text-amber-300/90">
                              Settling: just conquered, +{selectedConquestBreakdown.settlingExtra} support needed this turn.
                            </p>
                          )}
                          {selectedConquestBreakdown.wornLevel > 0 && (
                            <p className="mt-0.5 text-[11px] font-semibold leading-snug text-amber-200/95">
                              Worn hex ×{formatWornMultiplier(selectedConquestBreakdown.wornMultiplier)}
                            </p>
                          )}
                          {selectedConquestBreakdown.isCladosporiumTwoHit && (
                            <p className="mt-0.5 text-[11px] leading-snug text-orange-300/95">
                              {selectedConquestBreakdown.isDamagedByAttacker
                                ? 'Damaged: 1 more hit will conquer this hex.'
                                : 'Fortress: takes 2 hits to conquer (first hit damages it).'}
                            </p>
                          )}
                          {getNeurosporaMomentumSteps(gameState, 'player') > 0 && (
                            <p className="mt-0.5 text-[11px] leading-snug text-orange-300/90">
                              Momentum: −{getNeurosporaMomentumSteps(gameState, 'player') * 10}% conquest cost
                            </p>
                          )}
                        </>
                      )}
                      {(() => {
                        const wornN = getHexWornLevel(selectedHex, gameState.turn);
                        if (wornN <= 0) return null;
                        return (
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-300/90">
                            {!selectedIsRivalHex
                              ? `Worn hex ×${formatWornMultiplier(getHexWornMultiplier(wornN))} · `
                              : ''}
                            Worn: fought over recently. Conquest costs +50% per recent flip. Resets after 3 quiet turns.
                          </p>
                        );
                      })()}
                    </div>
                  </div>

                  {selectedCanClaim && selectedClaimCost !== null ? (
                    <button
                      ref={claimBtnRef}
                      type="button"
                      onClick={handleClaimSelected}
                      disabled={!canAffordSelectedClaim || isRivalTurn}
                      className={`flex min-h-[44px] shrink-0 flex-col items-center justify-center rounded-lg px-4 py-1.5 text-xs font-bold tracking-wide transition-all active:scale-[0.97] whitespace-nowrap ${
                        canAffordSelectedClaim && !isRivalTurn
                          ? 'hover:brightness-110'
                          : 'cursor-not-allowed border border-white/12 bg-white/6 text-slate-400'
                      }`}
                      style={
                        canAffordSelectedClaim && !isRivalTurn
                          ? {
                              backgroundColor: playerMoldDef.color,
                              color: playerMoldDef.contrastText,
                            }
                          : undefined
                      }
                    >
                      <span>CLAIM</span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums opacity-90">
                        {selectedClaimCost} Sugar
                      </span>
                    </button>
                  ) : selectedCanConquer && selectedConquestCost !== null ? (
                    <button
                      type="button"
                      onClick={handleConquerSelected}
                      disabled={!canAffordSelectedConquest || isRivalTurn}
                      className={`flex min-h-[44px] shrink-0 flex-col items-center justify-center rounded-lg px-4 py-1.5 text-xs font-bold tracking-wide transition-all active:scale-[0.97] whitespace-nowrap ${
                        canAffordSelectedConquest && !isRivalTurn
                          ? 'hover:brightness-110'
                          : 'cursor-not-allowed border border-white/12 bg-white/6 text-slate-400'
                      }`}
                      style={
                        canAffordSelectedConquest && !isRivalTurn
                          ? {
                              backgroundColor: rivalMoldDef.color,
                              color: rivalMoldDef.contrastText,
                            }
                          : undefined
                      }
                    >
                      <span>
                        {selectedConquestBreakdown?.isCladosporiumTwoHit &&
                        !selectedConquestBreakdown.isDamagedByAttacker
                          ? 'HIT (1/2)'
                          : 'CONQUER'}
                      </span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums opacity-95">
                        {selectedConquestCost} Sugar
                      </span>
                    </button>
                  ) : selectedCanAttack ? (
                    <button
                      type="button"
                      onClick={handleAttackSelected}
                      disabled={!canAffordAttack || isRivalTurn}
                      className={`flex min-h-[44px] shrink-0 flex-col items-center justify-center rounded-lg px-4 py-1.5 text-xs font-bold tracking-wide transition-transform active:scale-[0.97] whitespace-nowrap ${
                        canAffordAttack && !isRivalTurn
                          ? 'bg-rose-500 text-white hover:bg-rose-400'
                          : 'cursor-not-allowed border border-white/12 bg-white/6 text-slate-400'
                      }`}
                    >
                      <span>ATTACK</span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums opacity-95">
                        {playerBacteriaAttackCost} Sugar · {CONFIG.attackDamage} dmg
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedKey(null)}
                      aria-label="Close selection"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm text-slate-400 transition-colors hover:bg-white/8 hover:text-slate-200"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Compact info strip for a Yeast cell on the selected hex (+ ATTACK button for reachable enemy yeast) */}
                {selectedYeast && (() => {
                  const yeastOwnerDef =
                    selectedYeast.owner === 'player'
                      ? playerMoldDef
                      : rivalMoldDef;
                  const ownerLabel =
                    selectedYeast.owner === 'player'
                      ? 'Your Yeast'
                      : `${rivalMoldDef.name} Yeast`;
                  const isDry = selectedYeast.strain === 'dry';
                  const isBiofilm = selectedYeast.strain === 'biofilm';
                  const maxLife = getYeastMaxLifespan(selectedYeast.strain);
                  const turnsLeft =
                    typeof selectedYeast.turnsLeft === 'number' && selectedYeast.turnsLeft > 0
                      ? selectedYeast.turnsLeft
                      : maxLife;
                  const isBiofilmLastTurn = isBiofilm && turnsLeft === 1;
                  const isBlocked = isYeastBlocked(
                    gameState.yeastCells,
                    selectedYeast
                  );
                  const ownerHasStrongLeech = hasColonyTrait(
                    gameState,
                    selectedYeast.owner,
                    'osmotic_yeast'
                  );
                  const touchesPlayer =
                    selectedYeast.owner === 'rival' &&
                    isYeastReachableByColony(
                      gameState.hexes,
                      selectedYeast,
                      'player'
                    );
                  return (
                    <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-extrabold text-[#101620]"
                            style={{
                              backgroundColor: isBiofilm
                                ? CONFIG.colors.yeastBiofilmFill
                                : isDry
                                  ? CONFIG.colors.yeastDryFill
                                  : CONFIG.colors.yeastFill,
                              boxShadow: `0 0 0 2px ${yeastOwnerDef.color}, 0 0 0 3.5px ${
                                isBiofilm
                                  ? CONFIG.colors.yeastBiofilmRing
                                  : isDry
                                    ? CONFIG.colors.yeastDryRing
                                    : CONFIG.colors.yeastLeechRing
                              }`,
                            }}
                            aria-hidden="true"
                          >
                            {isBiofilm ? 'B' : isDry ? 'D' : 'L'}
                          </span>
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-xs font-semibold text-white">
                            <span style={{ color: yeastOwnerDef.textColor }}>
                              {ownerLabel}
                            </span>
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span
                              className={
                                isBiofilm
                                  ? 'text-teal-300'
                                  : isDry
                                    ? 'text-sky-300'
                                    : 'text-rose-300'
                              }
                            >
                              {isBiofilm ? 'BIOFILM' : isDry ? 'DRY' : 'LEECH'}
                            </span>
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-200">
                              {selectedYeast.hp}/{selectedYeast.maxHp} HP
                            </span>
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-200">
                              {turnsLeft}/{maxLife} {turnsLeft === 1 ? 'turn' : 'turns'}
                            </span>
                            {isBiofilmLastTurn && (
                              <>
                                <span className="text-slate-500" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-semibold text-amber-300">
                                  Open next turn
                                </span>
                              </>
                            )}
                            {isBlocked && (
                              <>
                                <span className="text-slate-500" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-semibold text-rose-300">
                                  Blocked (−1 extra turn)
                                </span>
                              </>
                            )}
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[11px] font-normal tabular-nums text-slate-300">
                              {CONFIG.yeastUpkeepCost} Sugar/turn ·{' '}
                              {isBiofilm
                                ? 'Blocks conquest'
                                : isDry
                                  ? `−${CONFIG.yeastDryDrain} Moisture/enemy hex`
                                  : ownerHasStrongLeech
                                    ? '¼ yield & easier to conquer'
                                    : '½ yield & easier to conquer'}
                            </span>
                          </div>
                        </div>
                        {touchesPlayer && (
                          <button
                            type="button"
                            onClick={handleKillSelectedYeast}
                            disabled={!selectedCanKillEnemyYeast || isRivalTurn}
                            className={`flex min-h-[34px] shrink-0 flex-col items-center justify-center rounded-lg px-2.5 py-1 text-[11px] font-bold tracking-wide transition-all active:scale-[0.97] whitespace-nowrap ${
                              selectedCanKillEnemyYeast && !isRivalTurn
                                ? 'bg-rose-500 text-white hover:bg-rose-400'
                                : 'cursor-not-allowed border border-white/12 bg-white/6 text-slate-400'
                            }`}
                          >
                            <span>ATTACK YEAST</span>
                            <span className="font-mono text-[10px] font-semibold tabular-nums opacity-95">
                              {playerYeastAttackCost} Sugar · {playerYeastAttackDamage} dmg
                            </span>
                          </button>
                        )}
                      </div>
                      {isBiofilm && !CONFIG.playtestMinimal && (
                        <p className="text-[11px] italic text-teal-200/80">
                          Yeasts build a sticky biofilm that shields them, then break it up and spread.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* BUILD buttons on an owned empty non-Capital hex */}
                {selectedCanBuild && (
                  <div
                    ref={buildGridRef}
                    className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5"
                  >
                    {DISTRICT_ORDER.map((distType) => {
                      const distDef = getDistrictDefinition(distType);
                      const cost = getDistrictCost(
                        distType,
                        gameState.districtsBuiltCount
                      );
                      const canBuildThis =
                        canBuildSpecificDistrictForColony(
                          gameState,
                          'player',
                          selectedHex.key,
                          distType
                        ) && !isRivalTurn;
                      const yieldObj = getDistrictYield(
                        distType,
                        selectedHex.terrain,
                        gameState.playerTraits
                      );
                      const isBonus =
                        distDef.bonusTerrain === selectedHex.terrain;
                      const brushDmg = gameState.playerTraits.includes(
                        'antibiotic_surge'
                      )
                        ? CONFIG.antibioticSurgeBrushDamage
                        : CONFIG.brushDamage;

                      let effectText = '';
                      if (distDef.fightsBacteria) {
                        effectText = `${brushDmg} dmg/turn`;
                      } else if (yieldObj.sugar > 0) {
                        effectText = `+${yieldObj.sugar} Sugar`;
                      } else if (yieldObj.moisture > 0) {
                        effectText = `+${yieldObj.moisture} Moisture`;
                      } else if (yieldObj.spores > 0) {
                        effectText = `+${yieldObj.spores} Spores`;
                      }

                      return (
                        <button
                          key={distType}
                          type="button"
                          onClick={() => handleBuildDistrict(distType)}
                          disabled={!canBuildThis}
                          className={`flex min-h-[44px] flex-col items-start justify-center rounded-lg border px-2.5 py-1.5 text-left transition-all active:scale-[0.98] ${
                            canBuildThis
                              ? 'hover:brightness-115'
                              : 'cursor-not-allowed border-white/8 bg-white/4 opacity-50'
                          }`}
                          style={
                            canBuildThis
                              ? {
                                  borderColor: `${playerMoldDef.color}59`,
                                  backgroundColor: `${playerMoldDef.color}1a`,
                                }
                              : undefined
                          }
                        >
                          <div className="flex w-full items-baseline justify-between gap-1">
                            <span className="text-xs font-semibold leading-tight text-white">
                              {distDef.name}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-amber-200">
                              {cost}S
                            </span>
                          </div>
                          <span
                            className={`text-[11px] leading-snug ${
                              isBonus ? 'font-semibold' : 'text-slate-300'
                            }`}
                            style={
                              isBonus
                                ? { color: playerMoldDef.textColor }
                                : undefined
                            }
                          >
                            {effectText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null;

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
              className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <div className="mx-auto flex w-full max-w-md flex-col gap-2">
                {(!isWideScreen || !floatingCardPos) && selectedHexCard}

            {/* Expandable event log history (shows rival alerts with rival-coloured dot) */}
            {showLogHistory && logHistory.length > 0 && (
              <div className="pointer-events-auto max-h-40 overflow-y-auto rounded-lg border border-white/12 bg-[#0e131e]/95 px-2.5 py-2 shadow-xl backdrop-blur-md">
                <div className="mb-1 flex items-center justify-between border-b border-white/8 pb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Event Log
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLogHistory(false)}
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    Close
                  </button>
                </div>
                <div className="flex flex-col gap-1">
                  {[...logHistory].reverse().map((entry) => {
                    const clickable = Boolean(entry.coord && entry.key);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        disabled={!clickable}
                        onClick={() => {
                          if (!entry.coord || !entry.key) return;
                          setFocusTarget((prev) => ({
                            coord: { q: entry.coord!.q, r: entry.coord!.r },
                            token: (prev?.token ?? 0) + 1,
                          }));
                          setAlertPulse((prev) => ({
                            key: entry.key!,
                            color: rivalMoldDef.color,
                            token: (prev?.token ?? 0) + 1,
                          }));
                        }}
                        className={`flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-[11px] leading-snug ${
                          clickable
                            ? 'cursor-pointer text-slate-100 hover:bg-white/8'
                            : 'cursor-default text-slate-300'
                        }`}
                      >
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                          T{entry.turn}
                        </span>
                        {entry.isRivalAlert && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: rivalMoldDef.color }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate">
                          {entry.text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* One log line above END TURN */}
            {(() => {
              const latestLogEntry =
                logHistory.length > 0
                  ? logHistory[logHistory.length - 1]
                  : null;
              const displayText =
                gameState.lastEvent ?? latestLogEntry?.text ?? null;
              if (!displayText) return null;
              const showRivalDot =
                latestLogEntry !== null &&
                latestLogEntry.isRivalAlert &&
                latestLogEntry.text === displayText;
              return (
                <button
                  type="button"
                  role="status"
                  aria-live="polite"
                  onClick={() => {
                    if (isGuidedLocked) {
                      triggerGuidedWrongTap();
                      return;
                    }
                    if (logHistory.length > 0) {
                      setShowLogHistory((v) => !v);
                    }
                  }}
                  className="pointer-events-auto flex w-full items-center justify-center gap-2 truncate rounded-lg border border-white/10 bg-[#0e131e]/88 px-3 py-1.5 text-center text-xs text-slate-200 backdrop-blur-sm transition-colors hover:border-white/20"
                >
                  {showRivalDot && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: rivalMoldDef.color }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 truncate">{displayText}</span>
                </button>
              );
            })()}

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                ref={yeastBtnRef}
                type="button"
                onClick={handleToggleSpreadYeast}
                disabled={
                  !isGuidedLocked &&
                  (isRivalTurn ||
                    (!spreadYeastMode && !hasAnySpreadableYeast))
                }
                aria-disabled={isGuidedLocked || undefined}
                title={
                  spreadYeastMode
                    ? 'Cancel placing Yeast'
                    : `Place Yeast (Free · ${CONFIG.yeastUpkeepCost} Sugar/turn upkeep · ${playerYeastCount}/${playerMaxYeastAlive} alive)`
                }
                className={`flex h-12 shrink-0 flex-col items-center justify-center rounded-xl border px-3 text-xs font-bold tracking-wider transition-all active:scale-[0.98] whitespace-nowrap ${
                  isGuidedLocked ||
                  isRivalTurn ||
                  (!spreadYeastMode && !hasAnySpreadableYeast)
                    ? 'cursor-not-allowed border-white/10 bg-[#121722]/70 text-slate-500 opacity-55'
                    : spreadYeastMode
                      ? 'border-[#f3e2b3] bg-[#f3e2b3]/22 text-[#f3e2b3]'
                      : 'border-[#f3e2b3]/45 bg-[#161a24]/94 text-[#f3e2b3] hover:border-[#f3e2b3]/75 hover:bg-[#1e2330]'
                }`}
              >
                <span>{spreadYeastMode ? 'CANCEL' : 'YEAST'}</span>
                <span className="font-mono text-[10px] font-semibold tabular-nums opacity-85">
                  Free · {playerYeastCount}/{playerMaxYeastAlive}
                </span>
              </button>

              {playerHasFerment && (
                <button
                  type="button"
                  onClick={handleFerment}
                  disabled={!isGuidedLocked && (isRivalTurn || !playerCanFerment)}
                  aria-disabled={isGuidedLocked || undefined}
                  title={
                    gameState.playerFermentedThisTurn
                      ? 'Already fermented this turn'
                      : `Turn ${CONFIG.fermentSugarCost} Sugar into +${CONFIG.fermentSporeGain} Spores (once per turn)`
                  }
                  className={`flex h-12 shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 text-xs font-bold tracking-wider transition-all active:scale-[0.98] whitespace-nowrap ${
                    isGuidedLocked || isRivalTurn || !playerCanFerment
                      ? 'cursor-not-allowed border-white/10 bg-[#121722]/70 text-slate-500 opacity-55'
                      : 'border-amber-400/55 bg-[#1b1812]/94 text-amber-300 hover:border-amber-300/85 hover:bg-[#262016]'
                  }`}
                >
                  <span>FERMENT</span>
                  <span className="font-mono text-[10px] font-semibold tabular-nums opacity-85">
                    {gameState.playerFermentedThisTurn
                      ? 'Done'
                      : `${CONFIG.fermentSugarCost}S→+${CONFIG.fermentSporeGain}Sp`}
                  </span>
                </button>
              )}

              <button
                ref={endTurnBtnRef}
                type="button"
                onClick={handleEndTurn}
                disabled={isRivalTurn}
                aria-disabled={!isEndTurnEnabledInTutorial || undefined}
                className={`flex h-12 flex-1 items-center justify-center rounded-xl text-sm font-bold tracking-wider shadow-lg transition-all active:scale-[0.985] ${
                  isRivalTurn
                    ? 'cursor-wait border'
                    : !isEndTurnEnabledInTutorial
                      ? 'cursor-not-allowed opacity-45'
                      : 'hover:brightness-110'
                }`}
                style={
                  isRivalTurn
                    ? {
                        borderColor: `${rivalMoldDef.color}66`,
                        backgroundColor: `${rivalMoldDef.color}38`,
                        color: rivalMoldDef.textColor,
                      }
                    : {
                        backgroundColor: playerMoldDef.color,
                        color: playerMoldDef.contrastText,
                        boxShadow: `0 10px 24px -8px ${playerMoldDef.color}55`,
                      }
                }
              >
                {isRivalTurn
                  ? `${rivalMoldDef.name.toUpperCase()} ACTING...`
                  : 'END TURN'}
              </button>

              <button
                ref={evolveBtnRef}
                type="button"
                onClick={handleToggleEvolve}
                disabled={!isGuidedLocked && isRivalTurn}
                aria-disabled={isGuidedLocked || undefined}
                className={`relative flex h-12 shrink-0 items-center justify-center rounded-xl border px-3.5 text-xs font-bold tracking-wider transition-all active:scale-[0.98] whitespace-nowrap ${
                  isGuidedLocked || isRivalTurn
                    ? 'cursor-not-allowed border-white/10 bg-[#121722]/70 text-slate-500 opacity-55'
                    : showEvolve || hasAffordableTrait
                      ? 'hover:brightness-115'
                      : 'border-white/16 bg-[#121722]/94 text-slate-200 hover:border-white/30 hover:text-white'
                }`}
                style={
                  !isGuidedLocked && !isRivalTurn && showEvolve
                    ? {
                        borderColor: playerMoldDef.color,
                        backgroundColor: `${playerMoldDef.color}36`,
                        color: playerMoldDef.textColor,
                      }
                    : !isGuidedLocked && !isRivalTurn && hasAffordableTrait
                      ? {
                          borderColor: `${playerMoldDef.color}99`,
                          backgroundColor: '#121a28f2',
                          color: playerMoldDef.textColor,
                        }
                      : undefined
                }
              >
                EVOLVE
                {hasAffordableTrait && !isRivalTurn && !isGuidedLocked && (
                  <span
                    className="absolute right-2 top-2 h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: playerMoldDef.color,
                      boxShadow: `0 0 8px ${playerMoldDef.color}`,
                    }}
                    aria-label="Trait affordable"
                  />
                )}
              </button>
            </div>
          </div>
        </div>
          </>
        );
      })()}

      {/* Gated 7-Step Interactive Tutorial Overlay (first game / tutorial on) */}
      {guidedStepInfo && (
        <GuidedTutorialOverlay
          info={guidedStepInfo}
          moldDef={playerMoldDef}
          headerRef={headerRef}
          projectCoordRef={projectCoordRef}
          onWrongTap={triggerGuidedWrongTap}
          onContinueStep6={handleContinueStep6}
          onFinishStep7={handleFinishStep7}
          onSkipTutorial={handleSkipTutorial}
          onShowMe={handleGuidedShowMe}
          onSkipStep={handleGuidedSkipStep}
        />
      )}

      {/* Flying Sugar income animation after Tutorial Step 3 */}
      {sugarFlightAmount !== null && (
        <SugarIncomeFlight amount={sugarFlightAmount} targetRef={sugarRef} />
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
        playerSpores={gameState.resources.spores}
        rivalSpores={gameState.rival.resources.spores}
        turn={gameState.turn}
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
          isRivalThinking={isRivalTurn}
          previewTrait={previewTrait}
          previewSummary={traitPreviewData.summary}
          onSelectPreviewTrait={setPreviewTrait}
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
            onReturnToMenu={handleChangeMold}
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
            onClose={() => setShowSaves(false)}
          />
        </Suspense>
      )}

      {renderGameLogModal()}
      {renderUploadToast()}

      {/* Victory / Defeat Endgame Panel */}
      {gameState.isGameOver && gameOverSummary && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="game-over-title"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0d12]/78 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/14 bg-[#121722] p-6 shadow-2xl">
            <h2
              id="game-over-title"
              className="text-2xl font-bold tracking-tight"
              style={{
                color: gameOverSummary.isVictory
                  ? playerMoldDef.textColor
                  : rivalMoldDef.textColor,
              }}
            >
              {gameOverSummary.title}
            </h2>
            <p className="mt-1.5 text-sm leading-snug text-slate-300">
              {gameOverSummary.reasonText}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-4 border-y border-white/10 py-4">
              <div>
                <div
                  className="text-xs font-semibold"
                  style={{ color: playerMoldDef.textColor }}
                >
                  You · {playerMoldDef.name}
                </div>
                <div className="mt-2">
                  <div className="text-[11px] text-slate-400">Score</div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-white">
                    {playerScoreBreakdown.total}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] leading-snug tabular-nums text-slate-300">
                    Spores {playerScoreBreakdown.spores} + Land {playerScoreBreakdown.land} = {playerScoreBreakdown.total}
                  </div>
                </div>
                <div className="mt-2.5">
                  <div className="text-[11px] text-slate-400">Hexes</div>
                  <div className="font-mono text-base font-semibold tabular-nums text-slate-200">
                    {ownedCount}
                  </div>
                </div>
              </div>

              <div className="border-l border-white/10 pl-4">
                <div
                  className="text-xs font-semibold"
                  style={{ color: rivalMoldDef.textColor }}
                >
                  {rivalMoldDef.name}
                </div>
                <div className="mt-2">
                  <div className="text-[11px] text-slate-400">Score</div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-white">
                    {rivalScoreBreakdown.total}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] leading-snug tabular-nums text-slate-300">
                    Spores {rivalScoreBreakdown.spores} + Land {rivalScoreBreakdown.land} = {rivalScoreBreakdown.total}
                  </div>
                </div>
                <div className="mt-2.5">
                  <div className="text-[11px] text-slate-400">Hexes</div>
                  <div className="font-mono text-base font-semibold tabular-nums text-slate-200">
                    {rivalOwnedCount}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleStartMatch}
                className="flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.985]"
                style={{
                  backgroundColor: playerMoldDef.color,
                  color: playerMoldDef.contrastText,
                }}
              >
                Play again
              </button>
              <div
                className={`grid gap-2 ${
                  CONFIG.playtestMinimal ? 'grid-cols-1' : 'grid-cols-2'
                }`}
              >
                {!CONFIG.playtestMinimal && (
                  <button
                    type="button"
                    onClick={() => setShowFeedback(true)}
                    className="flex h-11 items-center justify-center rounded-xl border border-white/16 bg-white/6 text-sm font-semibold text-slate-100 transition-colors hover:border-white/30 hover:bg-white/10 active:scale-[0.985]"
                  >
                    Feedback
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleChangeMold}
                  className="flex h-11 items-center justify-center rounded-xl border border-white/16 bg-white/6 text-sm font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white active:scale-[0.985]"
                >
                  Change mold
                </button>
              </div>
            </div>
          </div>
        </div>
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
