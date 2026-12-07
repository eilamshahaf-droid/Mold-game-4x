import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertPulseTarget, CameraFocusTarget, HexCanvas } from './HexCanvas';
import { FeedbackModal } from './FeedbackModal';
import { FieldGuide } from './FieldGuide';
import { SaveModal } from './SaveModal';
import { RivalChoice, StartScreen } from './StartScreen';
import {
  CoordProjector,
  TutorialAnchorSpec,
  TutorialTipCard,
  TutorialTipId,
} from './Tutorial';
import { WelcomeModal } from './WelcomeModal';
import {
  getInitialDevMode,
  hasSeenWelcome,
  markWelcomeSeen,
  persistDevMode,
} from './testerTools';
import { generateMap, generateRandomSeed } from './mapgen';
import { advanceTurnsInstant, planRivalTurnActions } from './ai';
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
  DIFFICULTY_ORDER,
  DISTRICT_ORDER,
  DifficultyId,
  DistrictType,
  GameState,
  HEX_DIRECTIONS,
  MAP_TYPE_ORDER,
  MOLD_ORDER,
  MapTypeId,
  MoldId,
  TIER1_TRAIT_ORDER,
  TIER2_TRAIT_ORDER,
  TRAIT_CATEGORY_ORDER,
  TraitCategory,
  TraitId,
  YeastMode,
  addDebugSugar,
  applyRivalStartOfTurn,
  attackBacteria,
  buildDistrict,
  buyTrait,
  calculateTurnIncome,
  canAttackHex,
  canBuildDistrictOnHex,
  canBuildSpecificDistrictForColony,
  canClaimHex,
  canConquerHexForColony,
  canRaiseYeast,
  canWakeYeast,
  claimHex,
  clearYeastTarget,
  conquerHex,
  countColonyHexes,
  countColonyYeastCells,
  countNeighborOwners,
  countOwnedHexes,
  createInitialGameState,
  debugSpawnAllSwarms,
  finishTurnAfterRival,
  formatYieldParts,
  getClaimCostForHex,
  getClaimableHexKeys,
  getConquerableHexKeysForColony,
  getConquestCostForColony,
  getDistrictCost,
  getDistrictDefinition,
  getDistrictYield,
  getHabitableControlSummary,
  getMapTypeDefinition,
  getMaxConquestsPerTurn,
  getMoldDefinition,
  getNestAtKey,
  getNextUpkeep,
  getRequiredConquestMargin,
  getRequiredConquestMarginForHex,
  getSwarmAtKey,
  getTerrainDefinition,
  getTraitDefinition,
  getTraitStatusInfo,
  getValidYeastTargetKeys,
  getYeastAtKey,
  getYeastReachableHexKeys,
  getYeastTurnsLeft,
  hasAnyAffordableTrait,
  hasColonyStarter,
  hasFireWaker,
  hexDistance,
  hexKey,
  isAdjacentToColony,
  isColonyWithinDistance,
  isHabitableForColony,
  isHexInColonyAntibioticRange,
  isHexLeechedByEnemy,
  isYeastOutsideTerritory,
  moveYeastCell,
  raiseYeast,
  resolveRivalMold,
  setYeastArrivalMode,
  setYeastMode,
  setYeastTarget,
  wakeYeastCell,
} from './rules';

const TRAIT_CATEGORY_LABELS: Record<TraitCategory, string> = {
  digest: 'Digest',
  defend: 'Defend',
  disperse: 'Disperse',
};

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

    // 2. Built Starter / Built Brush near you / Conquered one of your hexes
    for (const [k, nextHex] of next.hexes.entries()) {
      const prevHex = prev.hexes.get(k);
      if (!prevHex) continue;

      if (prevHex.owner === 'player' && nextHex.owner === 'rival') {
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} conquered one of your hexes`,
          coord: { q: nextHex.q, r: nextHex.r },
          key: nextHex.key,
        });
      }

      if (
        nextHex.owner === 'rival' &&
        prevHex.district !== 'starter' &&
        nextHex.district === 'starter'
      ) {
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} built a Starter`,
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

    // 3. Raised a Yeast Cell
    const prevYeastIds = new Set(prev.yeastCells.map((c) => c.id));
    for (const cell of next.yeastCells) {
      if (cell.owner === 'rival' && !prevYeastIds.has(cell.id)) {
        alerts.push({
          id: nextAlertSeq++,
          text: `${rivalName} raised a Yeast Cell`,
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

  const finalState = states[states.length - 1];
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
  yeastCoord: AxialCoord | null;
  yeastDangerCoord: AxialCoord | null;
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
    yeastCoord: null,
    yeastDangerCoord: null,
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
  const [tutorialEnabled, setTutorialEnabled] = useState<boolean>(
    initialChoices.tutorialEnabled
  );
  const [tutorial, setTutorial] = useState<TutorialMatchState>(() =>
    createInitialTutorialState()
  );

  const [gameState, setGameState] = useState<GameState>(() =>
    startMatchWithOptions(
      generateRandomSeed(),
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
  const [startView, setStartView] = useState<'welcome' | 'setup'>('welcome');
  const [showWelcome, setShowWelcome] = useState<boolean>(false);
  const [welcomeOpenedByPlay, setWelcomeOpenedByPlay] = useState<boolean>(false);
  const [showFieldGuide, setShowFieldGuide] = useState<boolean>(false);
  const [showFeedback, setShowFeedback] = useState<boolean>(false);
  const [logHistory, setLogHistory] = useState<EventLogEntry[]>([]);
  const [showLogHistory, setShowLogHistory] = useState<boolean>(false);
  const [showEvolve, setShowEvolve] = useState<boolean>(false);
  const [showSaves, setShowSaves] = useState<boolean>(false);
  const [savesVersion, setSavesVersion] = useState<number>(0);
  const [isRivalTurn, setIsRivalTurn] = useState<boolean>(false);
  const [showMatchBanner, setShowMatchBanner] = useState<boolean>(false);
  const [rivalAlertQueue, setRivalAlertQueue] = useState<RivalAlertItem[]>([]);
  const [alertPulse, setAlertPulse] = useState<AlertPulseTarget | null>(null);
  const [yeastTargetPickingCellId, setYeastTargetPickingCellId] = useState<
    string | null
  >(null);
  const [seedDraft, setSeedDraft] = useState<string>(() =>
    String(gameState.seed)
  );

  const rivalTimersRef = useRef<number[]>([]);
  const bannerTimerRef = useRef<number | null>(null);
  const rivalCloseToDomAlertedRef = useRef<boolean>(false);
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const lastRecordedLogKeyRef = useRef<string>('');

  const handleToggleDevMode = useCallback((enabled: boolean) => {
    setDevMode(enabled);
    setShowDebug(enabled);
    persistDevMode(enabled);
  }, []);

  const handleLandingPlayPress = useCallback(() => {
    if (!hasSeenWelcome()) {
      setWelcomeOpenedByPlay(true);
      setShowWelcome(true);
    } else {
      setStartView('setup');
    }
  }, []);

  const handleReopenWelcome = useCallback(() => {
    setWelcomeOpenedByPlay(false);
    setShowWelcome(true);
  }, []);

  const handleFinishWelcome = useCallback(() => {
    markWelcomeSeen();
    setShowWelcome(false);
    if (welcomeOpenedByPlay) {
      setWelcomeOpenedByPlay(false);
      setStartView('setup');
    }
  }, [welcomeOpenedByPlay]);

  // Track recent match event log lines for the event log & offline Feedback report
  useEffect(() => {
    if (screen !== 'playing' || !gameState.lastEvent) return;
    const entryKey = `T${gameState.turn}: ${gameState.lastEvent}`;
    if (entryKey === lastRecordedLogKeyRef.current) return;
    lastRecordedLogKeyRef.current = entryKey;
    const eventText = gameState.lastEvent;
    const turnNum = gameState.turn;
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
  const moistureRef = useRef<HTMLDivElement | null>(null);
  const dominationBarRef = useRef<HTMLDivElement | null>(null);
  const bottomHudRef = useRef<HTMLDivElement | null>(null);
  const claimBtnRef = useRef<HTMLButtonElement | null>(null);
  const buildGridRef = useRef<HTMLDivElement | null>(null);
  const endTurnBtnRef = useRef<HTMLButtonElement | null>(null);
  const evolveBtnRef = useRef<HTMLButtonElement | null>(null);
  const yeastModeBtnsRef = useRef<HTMLDivElement | null>(null);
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
    };
  }, []);

  useEffect(() => {
    if (!showEvolve) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowEvolve(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showEvolve]);

  useEffect(() => {
    if (gameState.isGameOver) setShowEvolve(false);
  }, [gameState.isGameOver]);

  const handleSelectPlayerMold = useCallback((mold: MoldId) => {
    setSelectedPlayerMold(mold);
    setRivalChoice((prev) => (prev === mold ? 'random' : prev));
  }, []);

  const handleStartMatch = useCallback(() => {
    cancelRivalPlayback();
    setShowEvolve(false);
    const resolvedRival = resolveRivalMold(selectedPlayerMold, rivalChoice);
    const nextSeed = generateRandomSeed(gameStateRef.current.seed);
    setGameState(
      startMatchWithOptions(
        nextSeed,
        selectedPlayerMold,
        resolvedRival,
        selectedDifficulty,
        selectedMapType
      )
    );
    setTutorial(createInitialTutorialState());
    lastFocusedTipRef.current = null;
    lastRecordedLogKeyRef.current = '';
    rivalCloseToDomAlertedRef.current = false;
    setRivalAlertQueue([]);
    setAlertPulse(null);
    setYeastTargetPickingCellId(null);
    setLogHistory([]);
    setShowLogHistory(false);
    setShowFeedback(false);
    setSeedDraft(String(nextSeed));
    setSelectedKey(null);
    setResetViewToken((n) => n + 1);
    setScreen('playing');
    triggerMatchBanner();
  }, [
    cancelRivalPlayback,
    selectedPlayerMold,
    rivalChoice,
    selectedDifficulty,
    selectedMapType,
    triggerMatchBanner,
  ]);

  const handleChangeMold = useCallback(() => {
    cancelRivalPlayback();
    clearMatchBannerTimer();
    setShowMatchBanner(false);
    setRivalAlertQueue([]);
    setAlertPulse(null);
    setYeastTargetPickingCellId(null);
    setShowLogHistory(false);
    setShowEvolve(false);
    setShowSaves(false);
    setShowFeedback(false);
    setSelectedKey(null);
    setSavesVersion((n) => n + 1);
    setStartView('welcome');
    setScreen('start');
  }, [cancelRivalPlayback, clearMatchBannerTimer]);

  const handleLoadSavedState = useCallback(
    (loaded: GameState, label: string) => {
      cancelRivalPlayback();
      clearMatchBannerTimer();
      setShowMatchBanner(false);
      setRivalAlertQueue([]);
      setAlertPulse(null);
      setYeastTargetPickingCellId(null);
      setShowLogHistory(false);
      setShowEvolve(false);
      setShowSaves(false);
      setShowFeedback(false);
      lastRecordedLogKeyRef.current = '';
      rivalCloseToDomAlertedRef.current = isRivalCloseToDomination(loaded);
      setLogHistory([]);
      setGameState({ ...loaded, lastEvent: `Loaded: ${label}` });
      setSeedDraft(String(loaded.seed));
      setSelectedKey(null);
      setTutorial(
        loaded.turn > 1
          ? { ...createInitialTutorialState(), skipped: true }
          : createInitialTutorialState()
      );
      lastFocusedTipRef.current = null;
      setResetViewToken((n) => n + 1);
      setScreen('playing');
    },
    [cancelRivalPlayback, clearMatchBannerTimer]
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
        gameState.yeastCells
      ),
    [
      gameState.hexes,
      gameState.playerTraits,
      gameState.playerMold,
      gameState.yeastCells,
    ]
  );
  const playerYeastCount = useMemo(
    () => countColonyYeastCells(gameState.yeastCells, 'player'),
    [gameState.yeastCells]
  );
  const playerHasStarter = useMemo(
    () => hasColonyStarter(gameState.hexes, 'player'),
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
  const conquerableKeys = useMemo(
    () => getConquerableHexKeysForColony(gameState, 'player'),
    [gameState]
  );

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

  const yeastMoveKeys = useMemo(() => {
    if (
      !selectedYeast ||
      selectedYeast.owner !== 'player' ||
      selectedYeast.movedThisTurn ||
      isRivalTurn ||
      gameState.isGameOver
    ) {
      return new Set<string>();
    }
    return getYeastReachableHexKeys(gameState, selectedYeast.id);
  }, [gameState, selectedYeast, isRivalTurn]);

  const yeastTargetValidKeys = useMemo(() => {
    if (
      !yeastTargetPickingCellId ||
      isRivalTurn ||
      gameState.isGameOver
    ) {
      return EMPTY_KEY_SET;
    }
    return getValidYeastTargetKeys(gameState, yeastTargetPickingCellId);
  }, [gameState, yeastTargetPickingCellId, isRivalTurn]);

  // Exit target-picking mode if selection moves away from that cell or rival turn starts
  useEffect(() => {
    if (!yeastTargetPickingCellId) return;
    if (
      isRivalTurn ||
      gameState.isGameOver ||
      !selectedYeast ||
      selectedYeast.owner !== 'player' ||
      selectedYeast.id !== yeastTargetPickingCellId
    ) {
      setYeastTargetPickingCellId(null);
    }
  }, [yeastTargetPickingCellId, selectedYeast, isRivalTurn, gameState.isGameOver]);

  // Allow Escape to cancel yeast target picking
  useEffect(() => {
    if (!yeastTargetPickingCellId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setYeastTargetPickingCellId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [yeastTargetPickingCellId]);

  const selectedCanClaim = selectedHex
    ? canClaimHex(gameState, selectedHex.key)
    : false;

  const selectedCanBuild = selectedHex
    ? canBuildDistrictOnHex(gameState, selectedHex.key)
    : false;

  const selectedIsPlayerStarter =
    selectedHex?.owner === 'player' && selectedHex.district === 'starter';

  const selectedCanRaiseYeast = selectedHex
    ? canRaiseYeast(gameState, selectedHex.key)
    : false;

  const selectedCanAttack = selectedHex
    ? canAttackHex(gameState, selectedHex.key)
    : false;

  const selectedIsRivalHex = selectedHex?.owner === 'rival';

  const selectedNeighborCounts = useMemo(() => {
    if (!selectedHex || !selectedIsRivalHex) return null;
    return countNeighborOwners(gameState.hexes, selectedHex);
  }, [gameState.hexes, selectedHex, selectedIsRivalHex]);

  const baseRivalConquestMargin = useMemo(
    () => getRequiredConquestMargin(gameState, 'rival'),
    [gameState]
  );

  const rivalConquestMargin = useMemo(() => {
    if (!selectedHex || !selectedIsRivalHex) return baseRivalConquestMargin;
    return getRequiredConquestMarginForHex(
      gameState,
      'player',
      'rival',
      selectedHex
    );
  }, [gameState, selectedHex, selectedIsRivalHex, baseRivalConquestMargin]);

  const selectedHasLeechDiscount =
    selectedIsRivalHex && rivalConquestMargin < baseRivalConquestMargin;

  const selectedHasMoreNeighbors =
    selectedNeighborCounts !== null &&
    selectedNeighborCounts.player >=
      selectedNeighborCounts.rival + rivalConquestMargin;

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
    selectedHex && selectedIsRivalHex && selectedHasMoreNeighbors
      ? getConquestCostForColony(
          'player',
          selectedHex.terrain,
          ownedCount,
          gameState.isDrought,
          gameState.playerTraits,
          gameState.rival.traits,
          gameState.playerMold
        )
      : null;

  const canAffordSelectedClaim =
    selectedClaimCost !== null &&
    gameState.resources.sugar >= selectedClaimCost;

  const canAffordSelectedConquest =
    selectedConquestCost !== null &&
    gameState.resources.sugar >= selectedConquestCost;

  const canAffordAttack = gameState.resources.sugar >= CONFIG.attackCost;

  // Debug "New map" keeps the current match's molds, difficulty and map type
  const handleNewMap = useCallback(() => {
    cancelRivalPlayback();
    setShowEvolve(false);
    setRivalAlertQueue([]);
    setAlertPulse(null);
    setYeastTargetPickingCellId(null);
    setShowLogHistory(false);
    rivalCloseToDomAlertedRef.current = false;
    lastRecordedLogKeyRef.current = '';
    setLogHistory([]);
    const curr = gameStateRef.current;
    const nextSeed = generateRandomSeed(curr.seed);
    setGameState(
      startMatchWithOptions(
        nextSeed,
        curr.playerMold,
        curr.rival.mold,
        curr.difficulty,
        curr.mapType
      )
    );
    setTutorial(createInitialTutorialState());
    lastFocusedTipRef.current = null;
    setSeedDraft(String(nextSeed));
    setSelectedKey(null);
    setResetViewToken((n) => n + 1);
  }, [cancelRivalPlayback]);

  const handleLoadSeed = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      cancelRivalPlayback();
      setShowEvolve(false);
      setRivalAlertQueue([]);
      setAlertPulse(null);
      setYeastTargetPickingCellId(null);
      setShowLogHistory(false);
      rivalCloseToDomAlertedRef.current = false;
      lastRecordedLogKeyRef.current = '';
      setLogHistory([]);
      const curr = gameStateRef.current;
      const parsed = Number.parseInt(seedDraft.trim(), 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setSeedDraft(String(curr.seed));
        return;
      }
      setGameState(
        startMatchWithOptions(
          parsed,
          curr.playerMold,
          curr.rival.mold,
          curr.difficulty,
          curr.mapType
        )
      );
      setTutorial(createInitialTutorialState());
      lastFocusedTipRef.current = null;
      setSeedDraft(String(parsed));
      setSelectedKey(null);
      setResetViewToken((n) => n + 1);
    },
    [seedDraft, cancelRivalPlayback]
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
    const current = gameStateRef.current;
    const next = claimHex(current, selectedKey);
    if (next === current) return;
    setGameState(next);

    // Tutorial: first claim finishes Tip 3 and triggers Tip 4
    setTutorial((prev) => {
      if (prev.hasClaimed) return prev;
      const updated: TutorialMatchState = { ...prev, hasClaimed: true };
      if (!tutorialEnabled || prev.skipped || prev.hasBuilt) {
        return prev.activeTip === 3
          ? activateFromQueue(updated, next.turn)
          : updated;
      }
      if (prev.activeTip === 3) {
        const shownTips = prev.shownTips.includes(4)
          ? prev.shownTips
          : [...prev.shownTips, 4 as TutorialTipId];
        return {
          ...updated,
          activeTip: 4,
          shownTips,
          queue: prev.queue.filter((id) => id !== 4),
          tip4ShownTurn: next.turn,
        };
      }
      if (!prev.shownTips.includes(4) && prev.shownTips.includes(2)) {
        if (prev.activeTip === null) {
          return {
            ...updated,
            activeTip: 4,
            shownTips: [...prev.shownTips, 4 as TutorialTipId],
            queue: prev.queue.filter((id) => id !== 4),
            tip4ShownTurn: next.turn,
          };
        }
        if (!prev.queue.includes(4)) {
          return { ...updated, queue: [4, ...prev.queue] };
        }
      }
      return updated;
    });
  }, [selectedKey, isRivalTurn, tutorialEnabled]);

  const handleConquerSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn) return;
    setGameState((prev) => conquerHex(prev, selectedKey));
  }, [selectedKey, isRivalTurn]);

  const handleBuildDistrict = useCallback(
    (district: DistrictType) => {
      if (!selectedKey || isRivalTurn) return;
      const current = gameStateRef.current;
      const next = buildDistrict(current, selectedKey, district);
      if (next === current) return;
      setGameState(next);

      // Tutorial: first district finishes Tip 4 and triggers Tip 5 (END TURN)
      setTutorial((prev) => {
        if (prev.hasBuilt) return prev;
        const updated: TutorialMatchState = { ...prev, hasBuilt: true };
        if (!tutorialEnabled || prev.skipped || prev.shownTips.includes(5)) {
          return prev.activeTip === 4
            ? activateFromQueue(updated, next.turn)
            : updated;
        }
        if (prev.activeTip === 4 || prev.activeTip === null) {
          return {
            ...updated,
            activeTip: 5,
            shownTips: [...prev.shownTips, 5 as TutorialTipId],
            queue: prev.queue.filter((id) => id !== 5),
          };
        }
        if (!prev.queue.includes(5)) {
          return { ...updated, queue: [5, ...prev.queue] };
        }
        return updated;
      });
    },
    [selectedKey, isRivalTurn, tutorialEnabled]
  );

  const handleAttackSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn) return;
    setGameState((prev) => attackBacteria(prev, selectedKey));
  }, [selectedKey, isRivalTurn]);

  const handleRaiseYeastSelected = useCallback(() => {
    if (!selectedKey || isRivalTurn) return;
    setGameState((prev) => raiseYeast(prev, selectedKey));
  }, [selectedKey, isRivalTurn]);

  const handleSetSelectedYeastMode = useCallback(
    (mode: YeastMode) => {
      if (!selectedYeast || selectedYeast.owner !== 'player' || isRivalTurn) {
        return;
      }
      setGameState((prev) => setYeastMode(prev, selectedYeast.id, mode));
    },
    [selectedYeast, isRivalTurn]
  );

  const handleWakeSelectedYeast = useCallback(() => {
    if (
      !selectedYeast ||
      selectedYeast.owner !== 'player' ||
      !selectedYeast.dormant ||
      isRivalTurn
    ) {
      return;
    }
    setGameState((prev) =>
      wakeYeastCell(prev, selectedYeast.id, selectedYeast.mode)
    );
  }, [selectedYeast, isRivalTurn]);

  const handleTogglePickYeastTarget = useCallback(() => {
    if (!selectedYeast || selectedYeast.owner !== 'player' || isRivalTurn) {
      return;
    }
    setYeastTargetPickingCellId((prev) =>
      prev === selectedYeast.id ? null : selectedYeast.id
    );
  }, [selectedYeast, isRivalTurn]);

  const handleClearSelectedYeastTarget = useCallback(() => {
    if (!selectedYeast || selectedYeast.owner !== 'player' || isRivalTurn) {
      return;
    }
    setYeastTargetPickingCellId(null);
    setGameState((prev) => clearYeastTarget(prev, selectedYeast.id));
  }, [selectedYeast, isRivalTurn]);

  const handleSetSelectedYeastArrivalMode = useCallback(
    (mode: YeastMode) => {
      if (!selectedYeast || selectedYeast.owner !== 'player' || isRivalTurn) {
        return;
      }
      setGameState((prev) => setYeastArrivalMode(prev, selectedYeast.id, mode));
    },
    [selectedYeast, isRivalTurn]
  );

  const handleSelectHex = useCallback(
    (key: string | null) => {
      if (yeastTargetPickingCellId && !isRivalTurn) {
        if (key !== null && yeastTargetValidKeys.has(key)) {
          setGameState((prev) =>
            setYeastTarget(prev, yeastTargetPickingCellId, key)
          );
          setYeastTargetPickingCellId(null);
          return;
        }
        setYeastTargetPickingCellId(null);
        setSelectedKey(key);
        return;
      }

      if (
        key !== null &&
        !isRivalTurn &&
        selectedYeast &&
        selectedYeast.owner === 'player' &&
        yeastMoveKeys.has(key)
      ) {
        const current = gameStateRef.current;
        const next = moveYeastCell(current, selectedYeast.id, key);
        if (next !== current) {
          setYeastTargetPickingCellId(null);
          setGameState(next);
          setSelectedKey(key);
          return;
        }
      }
      setSelectedKey(key);
    },
    [
      yeastTargetPickingCellId,
      yeastTargetValidKeys,
      isRivalTurn,
      selectedYeast,
      yeastMoveKeys,
    ]
  );

  const handleTapRivalAlert = useCallback(
    (alert: RivalAlertItem) => {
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
    []
  );

  const handleBuyTrait = useCallback(
    (trait: TraitId) => {
      if (isRivalTurn) return;
      setGameState((prev) => buyTrait(prev, trait));
    },
    [isRivalTurn]
  );

  const handleEndTurn = useCallback(() => {
    const current = gameStateRef.current;
    if (current.isGameOver || isRivalTurn) return;

    // Auto-dismiss Tip 5 ("Out of Sugar? END TURN...") once player ends turn
    setTutorial((prev) =>
      prev.activeTip === 5 ? activateFromQueue(prev, current.turn) : prev
    );

    cancelRivalPlayback();
    setShowEvolve(false);
    setYeastTargetPickingCellId(null);
    setIsRivalTurn(true);

    // 1. Rival's income, upkeep, and drought first
    const afterRivalStart = applyRivalStartOfTurn(current);
    // 2. Plan all discrete rival AI actions so they animate one by one (~150 ms each)
    const rivalSteps = planRivalTurnActions(afterRivalStart);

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
          (ev !== null && ev.startsWith(`${rivalName} evolved `))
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
        const finished = finishTurnAfterRival(finalRivalState);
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
      }
      rivalTimersRef.current = [];
      setIsRivalTurn(false);
    }, finishDelay);
    timers.push(finishTid);

    rivalTimersRef.current = timers;
  }, [isRivalTurn, cancelRivalPlayback]);

  const handleSkipTurns = useCallback(() => {
    cancelRivalPlayback();
    setRivalAlertQueue([]);
    setYeastTargetPickingCellId(null);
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
      const parts = formatYieldParts(
        selectedHex,
        gameState.playerTraits,
        gameState.rival.traits,
        gameState.playerMold,
        gameState.rival.mold,
        gameState.yeastCells
      );
      if (selectedHex.isCapital) {
        return leeched
          ? `${parts.join(', ')} · Leeched (½) · Acts as Brush (${rivalBrushDmg} dmg/turn)`
          : `${parts.join(', ')} · Acts as Brush (${rivalBrushDmg} dmg/turn)`;
      }
      if (selectedHex.district) {
        const distDef = getDistrictDefinition(selectedHex.district);
        const baseText = leeched
          ? parts.length > 0
            ? `${parts.join(', ')} · Leeched (½)`
            : 'Leeched (½) · No yield'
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
          ? `${parts.join(', ')} · Leeched (½)`
          : 'Leeched (½) · No yield';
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
      gameState.playerMold
    );
    if (!habitableForPlayer) {
      if (selectedHex.terrain === 'jam_sea') {
        return 'Needs Glycerol Core';
      }
      if (selectedHex.terrain === 'salt_field') {
        return 'Needs Salt Pump';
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
    const parts = formatYieldParts(
      selectedHex,
      gameState.playerTraits,
      gameState.rival.traits,
      gameState.playerMold,
      gameState.rival.mold,
      gameState.yeastCells
    );
    if (selectedHex.isCapital) {
      return playerLeeched
        ? `${parts.join(', ')} · Leeched (½) · Acts as Brush (${playerBrushDmg} dmg/turn)`
        : `${parts.join(', ')} · Acts as Brush (${playerBrushDmg} dmg/turn)`;
    }
    if (selectedHex.district) {
      const distDef = getDistrictDefinition(selectedHex.district);
      const baseText = playerLeeched
        ? parts.length > 0
          ? `${parts.join(', ')} · Leeched (½)`
          : 'Leeched (½) · No yield'
        : parts.length > 0
          ? parts.join(', ')
          : 'No yield';
      if (distDef.fightsBacteria) {
        return `${baseText} · ${distDef.name} (${playerBrushDmg} dmg/turn)`;
      }
      if (selectedHex.district === 'starter') {
        return `${baseText} · Starter (Y) · Raises Yeast (${playerYeastCount}/${CONFIG.yeastMaxAlive})`;
      }
      return `${baseText} · ${distDef.name}`;
    }
    if (playerLeeched) {
      return parts.length > 0
        ? `${parts.join(', ')} · Leeched (½)`
        : 'Leeched (½) · No yield';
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
    playerYeastCount,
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
      gameState.playerMold
    );
    if (!habitableForPlayer) {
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
      const pSpores = gameState.resources.spores;
      const rSpores = gameState.rival.resources.spores;
      if (pSpores === rSpores) {
        reasonText = `Time up at turn ${CONFIG.turnLimit} — tied at ${pSpores} Spores (tie goes to you).`;
      } else if (isVictory) {
        reasonText = `Time up at turn ${CONFIG.turnLimit} — you led ${pSpores} to ${rSpores} Spores.`;
      } else {
        reasonText = `Time up at turn ${CONFIG.turnLimit} — ${rName} led ${rSpores} to ${pSpores} Spores.`;
      }
    }

    return {
      title: isVictory ? 'Victory' : 'Defeat',
      isVictory,
      reasonText,
    };
  }, [gameState, habitableControl]);

  const seedChanged = seedDraft.trim() !== String(gameState.seed);
  const netMoisture = turnIncome.moisture - nextUpkeep;

  // Tutorial trigger evaluation (runs when player has control during an active match)
  useEffect(() => {
    if (
      screen !== 'playing' ||
      !tutorialEnabled ||
      tutorial.skipped ||
      showMatchBanner ||
      isRivalTurn ||
      gameState.isGameOver ||
      showEvolve ||
      showSaves ||
      showFieldGuide ||
      showFeedback ||
      showWelcome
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

      // Tip 11: First time player reaches 15 hexes (Starter unlock)
      if (ownedCount >= CONFIG.yeastUnlockHexes && !next.shownTips.includes(11)) {
        return showNow(11);
      }

      // Tip 12: First time player raises a yeast cell
      const firstPlayerYeast = gameState.yeastCells.find(
        (c) => c.owner === 'player'
      );
      if (firstPlayerYeast && !next.shownTips.includes(12)) {
        return showNow(12, {
          yeastCoord: { q: firstPlayerYeast.q, r: firstPlayerYeast.r },
        });
      }

      // Tip 13: First time player opens the yeast mode buttons (selects their own yeast cell)
      if (
        selectedYeast &&
        selectedYeast.owner === 'player' &&
        !next.shownTips.includes(13)
      ) {
        return showNow(13);
      }

      // Tip 14: First time a player yeast cell enters rival antibiotic range
      const endangeredYeast = gameState.yeastCells.find(
        (c) =>
          c.owner === 'player' &&
          isHexInColonyAntibioticRange(gameState, 'rival', c)
      );
      if (endangeredYeast && !next.shownTips.includes(14)) {
        return showNow(14, {
          yeastDangerCoord: { q: endangeredYeast.q, r: endangeredYeast.r },
        });
      }

      return changed ? next : prev;
    });
  }, [
    screen,
    tutorialEnabled,
    tutorial.skipped,
    tutorial.activeTip,
    showMatchBanner,
    isRivalTurn,
    gameState,
    showEvolve,
    showSaves,
    showFieldGuide,
    showFeedback,
    showWelcome,
    turnIncome.moisture,
    nextUpkeep,
    hasAffordableTrait,
    ownedCount,
    selectedYeast,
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
    setTutorial((prev) => ({
      ...prev,
      skipped: true,
      activeTip: null,
      queue: [],
    }));
  }, []);

  const handleToggleEvolve = useCallback(() => {
    const nextOpen = !showEvolve;
    setShowEvolve(nextOpen);
    if (nextOpen) {
      setTutorial((prev) =>
        prev.activeTip === 8
          ? activateFromQueue(prev, gameStateRef.current.turn)
          : prev
      );
    }
  }, [showEvolve]);

  const visibleTutorialTip: TutorialTipId | null =
    screen === 'playing' &&
    tutorialEnabled &&
    !tutorial.skipped &&
    !showMatchBanner &&
    !showEvolve &&
    !showSaves &&
    !showFieldGuide &&
    !showFeedback &&
    !showWelcome &&
    !isRivalTurn &&
    !gameState.isGameOver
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
      case 12: {
        const liveCell = gameState.yeastCells.find((c) => c.owner === 'player');
        return {
          kind: 'map',
          mapCoord: liveCell
            ? { q: liveCell.q, r: liveCell.r }
            : tutorial.yeastCoord ?? gameState.playerCapitalCoord,
          preferredSide: 'top',
        };
      }
      case 13:
        if (selectedYeast && selectedYeast.owner === 'player') {
          return {
            kind: 'dom',
            domRef: yeastModeBtnsRef,
            preferredSide: 'top',
          };
        }
        return {
          kind: 'map',
          mapCoord:
            gameState.yeastCells.find((c) => c.owner === 'player') ??
            tutorial.yeastCoord ??
            gameState.playerCapitalCoord,
          preferredSide: 'top',
        };
      case 14: {
        const endangeredCell = gameState.yeastCells.find(
          (c) =>
            c.owner === 'player' &&
            isHexInColonyAntibioticRange(gameState, 'rival', c)
        );
        return {
          kind: 'map',
          mapCoord: endangeredCell
            ? { q: endangeredCell.q, r: endangeredCell.r }
            : tutorial.yeastDangerCoord ?? gameState.playerCapitalCoord,
          preferredSide: 'top',
        };
      }
    }
  }, [
    visibleTutorialTip,
    gameState,
    claimableKeys,
    selectedCanClaim,
    selectedCanBuild,
    selectedYeast,
    tutorial.swarmId,
    tutorial.swarmCoord,
    tutorial.frontlineCoord,
    tutorial.yeastCoord,
    tutorial.yeastDangerCoord,
  ]);

  const playerSharePct =
    habitableControl.totalHabitable > 0
      ? (habitableControl.playerHabitable / habitableControl.totalHabitable) * 100
      : 0;
  const rivalSharePct =
    habitableControl.totalHabitable > 0
      ? (habitableControl.rivalHabitable / habitableControl.totalHabitable) * 100
      : 0;

  if (screen === 'start') {
    const startMoldDef = getMoldDefinition(selectedPlayerMold);
    return (
      <>
        <StartScreen
          playerMold={selectedPlayerMold}
          rivalChoice={rivalChoice}
          difficulty={selectedDifficulty}
          mapType={selectedMapType}
          tutorialEnabled={tutorialEnabled}
          devMode={devMode}
          autosave={startScreenAutosave}
          hasAnySaves={startScreenHasSaves}
          view={startView}
          onChangeView={setStartView}
          onPlayPress={handleLandingPlayPress}
          onSelectPlayerMold={handleSelectPlayerMold}
          onSelectRivalChoice={setRivalChoice}
          onSelectDifficulty={setSelectedDifficulty}
          onSelectMapType={setSelectedMapType}
          onToggleTutorial={setTutorialEnabled}
          onToggleDevMode={handleToggleDevMode}
          onOpenFieldGuide={() => setShowFieldGuide(true)}
          onContinue={handleContinueAutosave}
          onOpenSaves={() => setShowSaves(true)}
          onStart={handleStartMatch}
        />
        <SaveModal
          open={showSaves}
          mode="start"
          currentState={null}
          accentColor={startMoldDef.color}
          accentTextColor={startMoldDef.textColor}
          accentContrastText={startMoldDef.contrastText}
          onLoadState={handleLoadSavedState}
          onSavesChanged={() => setSavesVersion((n) => n + 1)}
          onClose={() => setShowSaves(false)}
        />
        <FieldGuide
          open={showFieldGuide}
          playerMold={selectedPlayerMold}
          currentMapType={selectedMapType}
          onReopenWelcome={handleReopenWelcome}
          onClose={() => setShowFieldGuide(false)}
        />
        <WelcomeModal
          open={showWelcome}
          accentColor={startMoldDef.color}
          accentTextColor={startMoldDef.textColor}
          accentContrastText={startMoldDef.contrastText}
          onFinish={handleFinishWelcome}
        />
      </>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#0b0d12] font-sans text-slate-100">
      <HexCanvas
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
        claimableKeys={claimableKeys}
        conquerableKeys={conquerableKeys}
        yeastMoveKeys={yeastTargetPickingCellId ? EMPTY_KEY_SET : yeastMoveKeys}
        yeastTargetValidKeys={yeastTargetValidKeys}
        selectedKey={selectedKey}
        turnEffects={gameState.lastTurnEffects}
        lastEvolutionEvent={gameState.lastEvolutionEvent}
        resetViewToken={resetViewToken}
        focusTarget={focusTarget}
        alertPulse={alertPulse}
        brighterClaimablePulse={visibleTutorialTip === 3}
        projectCoordRef={projectCoordRef}
        onSelectHex={handleSelectHex}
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
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5 whitespace-nowrap">
                <span className="text-[10px] text-slate-400 sm:text-xs">Sugar</span>
                <span className="font-mono font-semibold tabular-nums text-amber-200">
                  {gameState.resources.sugar}{' '}
                  <span className="font-normal text-amber-200/70">
                    (+{turnIncome.sugar})
                  </span>
                </span>
              </div>

              <div
                ref={moistureRef}
                className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5 whitespace-nowrap"
              >
                <span className="text-[10px] text-slate-400 sm:text-xs">Moisture</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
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
              <button
                type="button"
                onClick={() => {
                  setShowEvolve(false);
                  setShowSaves(false);
                  setShowFieldGuide(true);
                }}
                aria-label="Open Field Guide"
                title="Field Guide"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/18 bg-white/8 text-xs font-bold text-slate-100 transition-colors hover:border-white/35 hover:bg-white/15 active:scale-95"
              >
                ?
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEvolve(false);
                  setShowSaves(true);
                }}
                disabled={isRivalTurn}
                className="rounded border border-white/14 bg-white/6 px-2 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white disabled:opacity-40 whitespace-nowrap"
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

        {/* Clear two-row score bar under top bar: Row 1 hexes & domination goal + bar, Row 2 spores tiebreaker */}
        {(() => {
          const dominationGoalHexes = Math.ceil(
            habitableControl.totalHabitable * currentMapDominationFraction
          );
          return (
            <div className="pointer-events-auto border-b border-white/10 bg-[#0c1018]/90 backdrop-blur-sm">
              <div className="mx-auto flex max-w-4xl items-center px-3 py-1.5 sm:px-5">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5 text-[10.5px] leading-snug text-slate-300 sm:text-xs">
                    <span className="whitespace-nowrap">
                      <span
                        className="font-semibold"
                        style={{ color: playerMoldDef.textColor }}
                      >
                        You
                      </span>{' '}
                      <span className="font-mono font-semibold tabular-nums text-slate-100">
                        {habitableControl.playerHabitable}
                      </span>{' '}
                      hexes
                    </span>
                    <span className="text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="whitespace-nowrap">
                      <span
                        className="font-semibold"
                        style={{ color: rivalMoldDef.textColor }}
                      >
                        {rivalMoldDef.name}
                      </span>{' '}
                      <span className="font-mono font-semibold tabular-nums text-slate-100">
                        {habitableControl.rivalHabitable}
                      </span>{' '}
                      hexes
                    </span>
                    <span className="text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="whitespace-nowrap text-slate-400">
                      Goal{' '}
                      <span className="font-mono font-semibold tabular-nums text-slate-200">
                        {dominationGoalHexes}
                      </span>
                    </span>
                  </div>

                  <div
                    ref={dominationBarRef}
                    className="relative h-2 w-full overflow-hidden rounded-full bg-white/10"
                    role="img"
                    aria-label={`Food hex control: You ${habitableControl.playerHabitable}, ${rivalMoldDef.name} ${habitableControl.rivalHabitable}, goal ${dominationGoalHexes}`}
                  >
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
                    {/* Domination mark */}
                    <div
                      className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white/85"
                      style={{ left: `${currentMapDominationFraction * 100}%` }}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-1 text-[10px] leading-tight text-slate-400 sm:text-[11px]">
                    <span>Spores</span>
                    <span
                      className="font-mono font-semibold tabular-nums"
                      style={{ color: playerMoldDef.textColor }}
                    >
                      {gameState.resources.spores}
                    </span>
                    <span className="text-slate-500">vs</span>
                    <span
                      className="font-mono font-semibold tabular-nums"
                      style={{ color: rivalMoldDef.textColor }}
                    >
                      {gameState.rival.resources.spores}
                    </span>
                    <span>(wins if time runs out)</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* DROUGHT Banner */}
        {gameState.isDrought && !gameState.isGameOver && (
          <div
            role="status"
            className="pointer-events-auto border-b border-amber-400/35 bg-amber-950/92 px-3 py-1.5 text-center backdrop-blur-sm"
          >
            <span className="text-xs font-bold tracking-wider text-amber-200 sm:text-sm">
              DROUGHT
            </span>
            <span className="mx-2 text-amber-400/60" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-amber-200/90">
              Claim costs doubled
              {gameState.lastDroughtLostKey ? ' · 1 outer hex lost' : ''}
            </span>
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
      </header>

      {/* Bottom HUD: Selection panel + 1-line event log + large END TURN button */}
      {!gameState.isGameOver && (
        <div
          ref={bottomHudRef}
          className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="mx-auto flex w-full max-w-md flex-col gap-2">
            {selectedHex && selectedDef && (
              <div className="pointer-events-auto flex flex-col gap-2.5 rounded-xl border border-white/14 bg-[#111622]/94 px-3.5 py-3 shadow-2xl backdrop-blur-md">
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
                      <p className="mt-0.5 text-xs leading-snug text-slate-300">
                        {selectedYieldDescription}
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
                      {selectedIsRivalHex && selectedNeighborCounts && (
                        <p className="mt-1 text-xs leading-snug text-amber-200/90">
                          {!selectedHasMoreNeighbors
                            ? rivalConquestMargin > 1
                              ? `Melanin Wall: need ${rivalConquestMargin} more neighbours (you ${selectedNeighborCounts.player}, them ${selectedNeighborCounts.rival})`
                              : rivalConquestMargin === 0
                                ? `Leech active: need equal neighbours (you ${selectedNeighborCounts.player}, them ${selectedNeighborCounts.rival})`
                                : `Need more neighbours (you ${selectedNeighborCounts.player}, them ${selectedNeighborCounts.rival})`
                            : gameState.playerConquestsThisTurn >= playerMaxConquests
                              ? playerMaxConquests > 1
                                ? `Already conquered ${playerMaxConquests} hexes this turn`
                                : 'Already conquered a hex this turn'
                              : `Neighbours: you ${selectedNeighborCounts.player}, them ${selectedNeighborCounts.rival}${selectedHasLeechDiscount ? ' · Leech active' : ''}`}
                        </p>
                      )}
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
                      <span>CONQUER</span>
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
                        {CONFIG.attackCost} Sugar · {CONFIG.attackDamage} dmg
                      </span>
                    </button>
                  ) : selectedIsPlayerStarter ? (
                    <button
                      type="button"
                      onClick={handleRaiseYeastSelected}
                      disabled={!selectedCanRaiseYeast || isRivalTurn}
                      className={`flex min-h-[44px] shrink-0 flex-col items-center justify-center rounded-lg px-3.5 py-1.5 text-xs font-bold tracking-wide transition-all active:scale-[0.97] whitespace-nowrap ${
                        selectedCanRaiseYeast && !isRivalTurn
                          ? 'hover:brightness-110'
                          : 'cursor-not-allowed border border-white/12 bg-white/6 text-slate-400'
                      }`}
                      style={
                        selectedCanRaiseYeast && !isRivalTurn
                          ? {
                              backgroundColor: CONFIG.colors.yeastFill,
                              color: '#1b1710',
                            }
                          : undefined
                      }
                    >
                      <span>RAISE YEAST</span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums opacity-90">
                        {CONFIG.yeastCellCost} Sugar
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

                {/* Yeast Cell info & WAKE / DIGEST / LEECH controls */}
                {selectedYeast && (() => {
                  const isDormant = Boolean(selectedYeast.dormant);
                  const yeastTurnsLeft = getYeastTurnsLeft(
                    gameState.hexes,
                    selectedYeast
                  );
                  const yeastOutside =
                    !isDormant &&
                    isYeastOutsideTerritory(gameState.hexes, selectedYeast);
                  const canWakeSelected =
                    isDormant &&
                    selectedYeast.owner === 'player' &&
                    canWakeYeast(gameState, selectedYeast.id);
                  return (
                    <div className="flex flex-col gap-2 border-t border-white/10 pt-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-extrabold text-[#1b1710] ${
                              isDormant ? 'italic' : ''
                            }`}
                            style={{
                              backgroundColor: isDormant
                                ? '#dfd8c7'
                                : CONFIG.colors.yeastFill,
                              border: yeastOutside
                                ? `2px dashed ${
                                    selectedYeast.owner === 'player'
                                      ? playerMoldDef.color
                                      : rivalMoldDef.color
                                  }`
                                : undefined,
                              boxShadow: `${
                                yeastOutside
                                  ? '0 0 0 1px rgba(11, 13, 18, 0.7)'
                                  : `0 0 0 2px ${
                                      selectedYeast.owner === 'player'
                                        ? playerMoldDef.color
                                        : rivalMoldDef.color
                                    }`
                              }${
                                !isDormant && selectedYeast.mode === 'leech'
                                  ? `, 0 0 0 3.5px ${CONFIG.colors.yeastLeechRing}`
                                  : ''
                              }`,
                            }}
                            aria-hidden="true"
                          >
                            {isDormant ? 'zz' : yeastTurnsLeft}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-1.5 text-xs font-semibold leading-snug text-white">
                              <span
                                style={{
                                  color:
                                    selectedYeast.owner === 'player'
                                      ? playerMoldDef.textColor
                                      : rivalMoldDef.textColor,
                                }}
                              >
                                {selectedYeast.owner === 'player'
                                  ? `Your Yeast (${playerMoldDef.name})`
                                  : `${rivalMoldDef.name} Yeast`}
                              </span>
                              <span className="text-slate-500" aria-hidden="true">
                                ·
                              </span>
                              {isDormant ? (
                                <>
                                  <span className="text-slate-300">Dormant</span>
                                  <span
                                    className="text-slate-500"
                                    aria-hidden="true"
                                  >
                                    ·
                                  </span>
                                  <span className="font-mono text-[11px] font-normal tabular-nums text-slate-300">
                                    {selectedYeast.hp}/{CONFIG.yeastHp} HP
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span
                                    className={
                                      selectedYeast.mode === 'leech'
                                        ? 'text-rose-300'
                                        : 'text-amber-200'
                                    }
                                  >
                                    {selectedYeast.mode === 'leech'
                                      ? 'LEECH'
                                      : 'DIGEST'}
                                  </span>
                                  <span
                                    className="text-slate-500"
                                    aria-hidden="true"
                                  >
                                    ·
                                  </span>
                                  <span className="font-mono text-[11px] font-normal tabular-nums text-slate-300">
                                    {selectedYeast.hp}/{CONFIG.yeastHp} HP ·{' '}
                                    {yeastTurnsLeft}{' '}
                                    {yeastTurnsLeft === 1 ? 'turn' : 'turns'} left
                                  </span>
                                </>
                              )}
                              {selectedYeast.targetKey && (
                                <span
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                                  style={{
                                    backgroundColor: `${
                                      selectedYeast.owner === 'player'
                                        ? playerMoldDef.color
                                        : rivalMoldDef.color
                                    }26`,
                                    color:
                                      selectedYeast.owner === 'player'
                                        ? playerMoldDef.textColor
                                        : rivalMoldDef.textColor,
                                  }}
                                >
                                  <svg
                                    viewBox="0 0 12 12"
                                    className="h-2.5 w-2.5"
                                    fill="currentColor"
                                    aria-hidden="true"
                                  >
                                    <rect x="2" y="1.5" width="1.3" height="9" />
                                    <path d="M3.3 1.8 L10.5 4.2 L3.3 6.8 Z" />
                                  </svg>
                                  Travelling
                                </span>
                              )}
                            </div>
                            {selectedYeast.owner === 'player' ? (
                              <p className="text-[11px] leading-snug text-slate-400">
                                {yeastTargetPickingCellId === selectedYeast.id
                                  ? `Tap any highlighted hex within ${CONFIG.yeastOutRange} of your territory`
                                  : selectedYeast.movedThisTurn
                                    ? 'Moved this turn'
                                    : isDormant
                                      ? `Tap a white-outlined hex in your land to move (up to ${CONFIG.yeastMove} steps)`
                                      : `Tap a white-outlined hex to move (up to ${CONFIG.yeastMove} steps)`}
                              </p>
                            ) : (
                              isDormant && (
                                <p className="text-[11px] leading-snug text-slate-400">
                                  Dormant. Doesn&apos;t age.
                                </p>
                              )
                            )}
                          </div>
                        </div>
                      </div>

                      {selectedYeast.owner === 'player' && (
                        <>
                          {isDormant ? (
                            <>
                              <p className="text-[11px] leading-snug text-slate-300">
                                Dormant. Doesn&apos;t age. Wake it to put it to
                                work.
                              </p>
                              <div className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="text-slate-400">
                                    Wake into:
                                  </span>
                                  <div
                                    ref={yeastModeBtnsRef}
                                    className="flex items-center gap-1"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetSelectedYeastMode('digest')
                                      }
                                      disabled={isRivalTurn}
                                      className={`rounded border px-2.5 py-1 text-[11px] font-bold tracking-wide transition-colors disabled:opacity-45 ${
                                        selectedYeast.mode === 'digest'
                                          ? 'border-[#f3e2b3] bg-[#f3e2b3]/20 text-[#f3e2b3]'
                                          : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                                      }`}
                                    >
                                      DIGEST
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetSelectedYeastMode('leech')
                                      }
                                      disabled={isRivalTurn}
                                      className={`rounded border px-2.5 py-1 text-[11px] font-bold tracking-wide transition-colors disabled:opacity-45 ${
                                        selectedYeast.mode === 'leech'
                                          ? 'border-rose-400 bg-rose-500/22 text-rose-200'
                                          : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                                      }`}
                                    >
                                      LEECH
                                    </button>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={handleWakeSelectedYeast}
                                  disabled={!canWakeSelected || isRivalTurn}
                                  className="flex min-h-[40px] w-full items-center justify-center rounded-lg border border-sky-300/60 bg-sky-500/22 px-3 py-1.5 text-xs font-extrabold tracking-wide text-sky-100 transition-all hover:bg-sky-500/32 active:scale-[0.98] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-slate-400"
                                >
                                  WAKE ({CONFIG.yeastWakeMoisture} Moisture)
                                </button>
                                {gameState.isDrought && (
                                  <p className="text-[11px] leading-snug text-amber-300">
                                    Cannot wake during drought.
                                  </p>
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              <div
                                ref={yeastModeBtnsRef}
                                className="grid grid-cols-2 gap-1.5"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSetSelectedYeastMode('digest')
                                  }
                                  disabled={isRivalTurn}
                                  className={`flex min-h-[38px] items-center justify-center rounded-lg border px-2.5 py-1 text-xs font-bold tracking-wide transition-all active:scale-[0.98] ${
                                    selectedYeast.mode === 'digest'
                                      ? 'border-[#f3e2b3] bg-[#f3e2b3]/20 text-[#f3e2b3]'
                                      : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                                  } disabled:opacity-45`}
                                >
                                  DIGEST
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSetSelectedYeastMode('leech')
                                  }
                                  disabled={isRivalTurn}
                                  className={`flex min-h-[38px] items-center justify-center rounded-lg border px-2.5 py-1 text-xs font-bold tracking-wide transition-all active:scale-[0.98] ${
                                    selectedYeast.mode === 'leech'
                                      ? 'border-rose-400 bg-rose-500/22 text-rose-200'
                                      : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                                  } disabled:opacity-45`}
                                >
                                  LEECH
                                </button>
                              </div>
                              <p className="text-[11px] leading-snug text-slate-300">
                                {selectedYeast.mode === 'digest'
                                  ? `On Flour: +${CONFIG.yeastFlourSugar} Sugar. Next to Crust or Burnt: turns one into Crumb every ${CONFIG.yeastDigestTurns} turns.`
                                  : 'Enemy hexes it touches make half. Easier to conquer.'}
                              </p>
                            </>
                          )}

                          {/* Travel target controls */}
                          <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleTogglePickYeastTarget}
                                disabled={isRivalTurn}
                                className={`flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold tracking-wider transition-all active:scale-[0.98] disabled:opacity-45 ${
                                  yeastTargetPickingCellId === selectedYeast.id
                                    ? 'hover:brightness-110'
                                    : 'border-white/14 bg-white/6 text-slate-100 hover:bg-white/12'
                                }`}
                                style={
                                  yeastTargetPickingCellId === selectedYeast.id
                                    ? {
                                        borderColor: playerMoldDef.color,
                                        backgroundColor: `${playerMoldDef.color}2b`,
                                        color: playerMoldDef.textColor,
                                      }
                                    : undefined
                                }
                              >
                                <svg
                                  viewBox="0 0 12 12"
                                  className="h-3 w-3 shrink-0"
                                  fill="currentColor"
                                  aria-hidden="true"
                                >
                                  <rect x="2" y="1.5" width="1.3" height="9" />
                                  <path d="M3.3 1.8 L10.5 4.2 L3.3 6.8 Z" />
                                </svg>
                                {yeastTargetPickingCellId === selectedYeast.id
                                  ? 'CANCEL TARGET'
                                  : 'SET TARGET'}
                              </button>
                              {selectedYeast.targetKey && (
                                <button
                                  type="button"
                                  onClick={handleClearSelectedYeastTarget}
                                  disabled={isRivalTurn}
                                  className="flex min-h-[34px] shrink-0 items-center justify-center rounded-lg border border-white/14 bg-white/5 px-2.5 py-1 text-[11px] font-bold tracking-wider text-slate-300 transition-all hover:bg-white/12 hover:text-white active:scale-[0.98] disabled:opacity-45"
                                >
                                  CLEAR TARGET
                                </button>
                              )}
                            </div>

                            {(() => {
                              const arrivalMode: YeastMode =
                                selectedYeast.arrivalMode ?? selectedYeast.mode;
                              return (
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="text-slate-400">
                                    On arrival:
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetSelectedYeastArrivalMode('digest')
                                      }
                                      disabled={isRivalTurn}
                                      className={`rounded border px-2 py-0.5 text-[10px] font-bold tracking-wide transition-colors disabled:opacity-45 ${
                                        arrivalMode === 'digest'
                                          ? 'border-[#f3e2b3]/80 bg-[#f3e2b3]/20 text-[#f3e2b3]'
                                          : 'border-white/12 bg-white/4 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                                      }`}
                                    >
                                      DIGEST
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetSelectedYeastArrivalMode('leech')
                                      }
                                      disabled={isRivalTurn}
                                      className={`rounded border px-2 py-0.5 text-[10px] font-bold tracking-wide transition-colors disabled:opacity-45 ${
                                        arrivalMode === 'leech'
                                          ? 'border-rose-400/80 bg-rose-500/22 text-rose-200'
                                          : 'border-white/12 bg-white/4 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                                      }`}
                                    >
                                      LEECH
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        </>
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
                      if (distType === 'starter') {
                        if (playerHasStarter) {
                          effectText = 'Already built (max 1)';
                        } else if (ownedCount < CONFIG.yeastUnlockHexes) {
                          effectText = `Unlocks at ${CONFIG.yeastUnlockHexes} hexes (${ownedCount}/${CONFIG.yeastUnlockHexes})`;
                        } else {
                          effectText = 'Raises Yeast cells';
                        }
                      } else if (distDef.fightsBacteria) {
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
                            distType === 'starter' ? 'col-span-2' : ''
                          } ${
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
                              {distType === 'starter'
                                ? `${distDef.name} (Y)`
                                : distDef.name}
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
            )}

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
                ref={endTurnBtnRef}
                type="button"
                onClick={handleEndTurn}
                disabled={isRivalTurn}
                className={`flex h-12 flex-1 items-center justify-center rounded-xl text-sm font-bold tracking-wider shadow-lg transition-all active:scale-[0.985] ${
                  isRivalTurn ? 'cursor-wait border' : 'hover:brightness-110'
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
                disabled={isRivalTurn}
                className={`relative flex h-12 shrink-0 items-center justify-center rounded-xl border px-4 text-xs font-bold tracking-wider transition-all active:scale-[0.98] whitespace-nowrap ${
                  isRivalTurn
                    ? 'cursor-not-allowed border-white/10 bg-[#121722]/70 text-slate-500'
                    : showEvolve || hasAffordableTrait
                      ? 'hover:brightness-115'
                      : 'border-white/16 bg-[#121722]/94 text-slate-200 hover:border-white/30 hover:text-white'
                }`}
                style={
                  !isRivalTurn && showEvolve
                    ? {
                        borderColor: playerMoldDef.color,
                        backgroundColor: `${playerMoldDef.color}36`,
                        color: playerMoldDef.textColor,
                      }
                    : !isRivalTurn && hasAffordableTrait
                      ? {
                          borderColor: `${playerMoldDef.color}99`,
                          backgroundColor: '#121a28f2',
                          color: playerMoldDef.textColor,
                        }
                      : undefined
                }
              >
                EVOLVE
                {hasAffordableTrait && !isRivalTurn && (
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
      )}

      {/* Interactive Tutorial Tip Card (one at a time, never blocks pan/zoom) */}
      {visibleTutorialTip !== null && tutorialAnchor && (
        <TutorialTipCard
          tipId={visibleTutorialTip}
          moldDef={playerMoldDef}
          anchor={tutorialAnchor}
          projectCoordRef={projectCoordRef}
          headerRef={headerRef}
          bottomHudRef={bottomHudRef}
          onGotIt={handleTutorialGotIt}
          onSkipTutorial={handleSkipTutorial}
        />
      )}

      {/* Evolution Traits Modal (3 columns: Digest, Defend, Disperse) */}
      {showEvolve && !gameState.isGameOver && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="evolution-title"
          onClick={() => setShowEvolve(false)}
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0d12]/80 p-2 sm:p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#121722] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div className="flex items-baseline gap-3">
                <h2
                  id="evolution-title"
                  className="text-base font-bold tracking-tight text-white sm:text-lg"
                >
                  Evolution
                </h2>
                <span
                  className="font-mono text-xs font-semibold tabular-nums sm:text-sm"
                  style={{ color: playerMoldDef.textColor }}
                >
                  {gameState.resources.spores} Spores
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowEvolve(false)}
                aria-label="Close evolution panel"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-sm text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto p-2.5 sm:p-4">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {TRAIT_CATEGORY_ORDER.map((category) => {
                  const tier1Traits = TIER1_TRAIT_ORDER.filter(
                    (id) => getTraitDefinition(id).category === category
                  );
                  const tier2Traits = TIER2_TRAIT_ORDER.filter(
                    (id) => getTraitDefinition(id).category === category
                  );

                  const renderTraitCard = (traitId: TraitId) => {
                    const def = getTraitDefinition(traitId);
                    const status = getTraitStatusInfo(
                      gameState,
                      'player',
                      traitId
                    );
                    return (
                      <div
                        key={traitId}
                        className={`flex flex-col justify-between gap-2 rounded-xl border p-2 sm:p-3 ${
                          status.owned
                            ? ''
                            : status.locked
                              ? 'border-white/8 bg-[#121722] opacity-55'
                              : status.affordable
                                ? 'border-white/18 bg-[#171f2e]'
                                : 'border-white/10 bg-[#141a26]'
                        }`}
                        style={
                          status.owned
                            ? {
                                borderColor: `${playerMoldDef.color}73`,
                                backgroundColor: `${playerMoldDef.color}1a`,
                              }
                            : undefined
                        }
                      >
                        <div className="flex flex-col gap-1">
                          <div className="text-xs font-bold leading-snug text-white sm:text-sm">
                            {def.name}
                          </div>
                          <p className="text-[11px] leading-snug text-slate-300 sm:text-xs">
                            {def.effectText}
                          </p>

                          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-mono text-[11px] tabular-nums sm:text-xs">
                            {status.isHalfPrice && !status.owned && (
                              <span className="text-slate-500 line-through">
                                {status.baseCost}
                              </span>
                            )}
                            <span
                              className={`font-semibold ${
                                !status.owned && status.isHalfPrice
                                  ? 'text-emerald-300'
                                  : ''
                              }`}
                              style={
                                status.owned || !status.isHalfPrice
                                  ? {
                                      color: playerMoldDef.textColor,
                                      opacity: status.owned ? 0.8 : 1,
                                    }
                                  : undefined
                              }
                            >
                              {status.currentCost} Spores
                            </span>
                          </div>

                          <p
                            className={`text-[10px] leading-snug sm:text-[11px] ${
                              status.isHalfPrice
                                ? 'text-emerald-300/90'
                                : 'text-slate-400'
                            }`}
                          >
                            Half price: {def.adaptConditionLabel} (
                            {status.progress}/{status.target})
                          </p>
                        </div>

                        <div className="pt-1">
                          {status.owned ? (
                            <div
                              className="flex min-h-[34px] w-full items-center justify-center rounded-lg border px-2 py-1 text-[11px] font-bold tracking-wide sm:text-xs"
                              style={{
                                borderColor: `${playerMoldDef.color}59`,
                                backgroundColor: `${playerMoldDef.color}26`,
                                color: playerMoldDef.textColor,
                              }}
                            >
                              Owned
                            </div>
                          ) : status.locked ? (
                            <div className="flex min-h-[34px] w-full items-center justify-center rounded-lg border border-white/10 bg-white/4 px-1.5 py-1 text-center text-[10px] font-medium leading-tight text-slate-400 sm:text-[11px]">
                              Own {status.unlockTarget} traits to unlock (
                              {status.tier1OwnedCount}/{status.unlockTarget})
                            </div>
                          ) : status.affordable && !isRivalTurn ? (
                            <button
                              type="button"
                              onClick={() => handleBuyTrait(traitId)}
                              className="flex min-h-[34px] w-full items-center justify-center rounded-lg px-2 py-1 text-[11px] font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.98] sm:text-xs"
                              style={{
                                backgroundColor: playerMoldDef.color,
                                color: playerMoldDef.contrastText,
                              }}
                            >
                              BUY
                            </button>
                          ) : (
                            <div className="flex min-h-[34px] w-full items-center justify-center rounded-lg border border-white/10 bg-white/4 px-1.5 py-1 text-center text-[10px] font-medium leading-tight text-slate-400 sm:text-[11px]">
                              Not enough Spores
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  };

                  return (
                    <div
                      key={category}
                      className="flex min-w-0 flex-col gap-2 sm:gap-2.5"
                    >
                      <h3 className="border-b border-white/10 pb-1 text-center text-[11px] font-bold uppercase tracking-wider text-slate-300 sm:text-xs">
                        {TRAIT_CATEGORY_LABELS[category]}
                      </h3>

                      {tier1Traits.map(renderTraitCard)}

                      <div className="my-0.5 flex items-center gap-1.5 py-0.5">
                        <div className="h-px flex-1 bg-white/12" />
                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          TIER 2
                        </span>
                        <div className="h-px flex-1 bg-white/12" />
                      </div>

                      {tier2Traits.map(renderTraitCard)}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Game Menu & Save / Load Modal */}
      <SaveModal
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
        onOpenFieldGuide={() => setShowFieldGuide(true)}
        onClose={() => setShowSaves(false)}
      />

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
                  <div className="text-[11px] text-slate-400">Spores</div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-white">
                    {gameState.resources.spores}
                  </div>
                </div>
                <div className="mt-2.5">
                  <div className="text-[11px] text-slate-400">Hexes</div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-slate-200">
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
                  <div className="text-[11px] text-slate-400">Spores</div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-white">
                    {gameState.rival.resources.spores}
                  </div>
                </div>
                <div className="mt-2.5">
                  <div className="text-[11px] text-slate-400">Hexes</div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-slate-200">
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
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowFeedback(true)}
                  className="flex h-11 items-center justify-center rounded-xl border border-white/16 bg-white/6 text-sm font-semibold text-slate-100 transition-colors hover:border-white/30 hover:bg-white/10 active:scale-[0.985]"
                >
                  Feedback
                </button>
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
      <FieldGuide
        open={showFieldGuide}
        playerMold={gameState.playerMold}
        currentMapType={gameState.mapType}
        onReopenWelcome={handleReopenWelcome}
        onClose={() => setShowFieldGuide(false)}
      />
      <WelcomeModal
        open={showWelcome}
        accentColor={playerMoldDef.color}
        accentTextColor={playerMoldDef.textColor}
        accentContrastText={playerMoldDef.contrastText}
        onFinish={handleFinishWelcome}
      />
      <FeedbackModal
        open={showFeedback}
        gameState={gameState}
        logLines={logHistory.map((e) => `T${e.turn}: ${e.text}`)}
        accentColor={playerMoldDef.color}
        accentContrastText={playerMoldDef.contrastText}
        onClose={() => setShowFeedback(false)}
      />
    </div>
  );
}
