import {
  CONFIG,
  GameState,
  countColonyHexes,
  getDifficultyDefinition,
  getMapTypeDefinition,
  getMoldDefinition,
} from './rules';

export const BUILD_VERSION_LABEL = 'Mold City · test build 0.10';
export const BUILD_VERSION_SHORT = '0.10';

const DEV_MODE_STORAGE_KEY = 'mold_city_dev_mode_v1';
const WELCOME_SEEN_STORAGE_KEY = 'mold_city_welcome_seen_v1';
const REDUCE_EFFECTS_STORAGE_KEY = 'mold_city_reduce_effects_v1';

export function getInitialReduceEffects(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(REDUCE_EFFECTS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistReduceEffects(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REDUCE_EFFECTS_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function getInitialDevMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const devParam = params.get('dev');
    if (devParam === '1') {
      try {
        window.localStorage.setItem(DEV_MODE_STORAGE_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      return true;
    }
    if (devParam === '0') {
      try {
        window.localStorage.setItem(DEV_MODE_STORAGE_KEY, '0');
      } catch {
        // Ignore storage errors
      }
      return false;
    }
    return window.localStorage.getItem(DEV_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistDevMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEV_MODE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function hasSeenWelcome(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(WELCOME_SEEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markWelcomeSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WELCOME_SEEN_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below when Clipboard API is restricted in an iframe
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export interface FeedbackReportParams {
  note: string;
  gameState: GameState;
  logLines: string[];
}

export function buildFeedbackReport({
  note,
  gameState,
  logLines,
}: FeedbackReportParams): string {
  const playerMold = getMoldDefinition(gameState.playerMold);
  const rivalMold = getMoldDefinition(gameState.rival.mold);
  const mapDef = getMapTypeDefinition(gameState.mapType);
  const diffDef = getDifficultyDefinition(gameState.difficulty);
  const playerHexes = countColonyHexes(gameState.hexes, 'player');
  const rivalHexes = countColonyHexes(gameState.hexes, 'rival');

  const recentLogs = logLines.slice(-10);
  const trimmedNote = note.trim() || '(no comment)';

  const lines: string[] = [
    '=== Mold City Feedback ===',
    trimmedNote,
    '',
    `Build: ${BUILD_VERSION_LABEL}`,
    `Seed: ${gameState.seed}`,
    `Map: ${mapDef.label} (${gameState.mapType})`,
    `Molds: You = ${playerMold.name} vs Rival = ${rivalMold.name}`,
    `Difficulty: ${diffDef.label}`,
    `Turn: ${gameState.turn} / ${CONFIG.turnLimit}${
      gameState.isGameOver
        ? ` (Game over: ${gameState.gameOverReason ?? 'finished'}, winner: ${
            gameState.winner ?? 'none'
          })`
        : ''
    }`,
    `Player (${playerMold.name}): ${playerHexes} hexes | Sugar ${gameState.resources.sugar}, Moisture ${gameState.resources.moisture}, Spores ${gameState.resources.spores}`,
    `Rival (${rivalMold.name}): ${rivalHexes} hexes | Sugar ${gameState.rival.resources.sugar}, Moisture ${gameState.rival.resources.moisture}, Spores ${gameState.rival.resources.spores}`,
    '',
    'Last 10 log lines:',
    ...(recentLogs.length > 0
      ? recentLogs.map((entry, idx) => `${idx + 1}. ${entry}`)
      : ['(none)']),
  ];

  return lines.join('\n');
}
