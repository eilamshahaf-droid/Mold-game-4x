import {
  ColonyId,
  DifficultyId,
  DistrictType,
  GameState,
  MapTypeId,
  MoldId,
  TraitId,
  calculateTurnIncomeForColony,
  countColonyHexes,
  countColonyYeastCells,
  isColonyOverextended,
} from './rules';
import { BUILD_VERSION_SHORT } from './testerTools';

export const GAME_LOG_STORAGE_KEY = 'mold_city_game_log_v1';
export const MAX_LOGGED_GAMES = 30;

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
  turns: GameLogTurnRow[];
  finished: boolean;
  winner?: ColonyId | 'draw';
  reason?: string;
  endTurn?: number;
  endedAt?: string;
}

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

export function loadGameLog(): GameLogEntry[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(GAME_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as GameLogEntry[];
  } catch {
    return [];
  }
}

function saveGameLog(entries: GameLogEntry[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const trimmed =
      entries.length > MAX_LOGGED_GAMES
        ? entries.slice(entries.length - MAX_LOGGED_GAMES)
        : entries;
    storage.setItem(GAME_LOG_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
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

function buildColonySnapshot(
  state: GameState,
  colony: ColonyId
): ColonyTurnSnapshot {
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
    turns: [],
    finished: false,
  };

  const entries = loadGameLog();
  entries.push(entry);
  saveGameLog(entries);
  return id;
}

export function appendGameLogTurn(
  gameId: string,
  stateAfterTurn: GameState,
  completedTurn: number,
  playerTurnSeconds: number,
  playerActions: PlayerTurnActions
): void {
  const entries = loadGameLog();
  const idx = entries.findIndex((e) => e.id === gameId);
  if (idx === -1) return;

  const entry = entries[idx];
  const roundedSeconds = Math.max(0, Math.round(playerTurnSeconds * 10) / 10);
  const row: GameLogTurnRow = {
    turn: completedTurn,
    seconds: roundedSeconds,
    player: buildColonySnapshot(stateAfterTurn, 'player'),
    rival: buildColonySnapshot(stateAfterTurn, 'rival'),
    playerActions: { ...playerActions },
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

export function finalizeGameLogEntry(gameId: string, state: GameState): void {
  if (!state.isGameOver) return;
  const entries = loadGameLog();
  const idx = entries.findIndex((e) => e.id === gameId);
  if (idx === -1) return;

  const entry = entries[idx];
  entry.finished = true;
  entry.winner = state.winner ?? 'draw';
  entry.reason = state.gameOverReason ?? 'Match ended';
  entry.endTurn = state.turn;
  entry.endedAt = new Date().toISOString();

  entries[idx] = entry;
  saveGameLog(entries);
}

export function getGameLogJson(): string {
  return JSON.stringify(loadGameLog(), null, 2);
}

export function downloadGameLogJson(): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const json = getGameLogJson();
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'mold_city_games.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
