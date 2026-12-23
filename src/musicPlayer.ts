/**
 * Plays the electrode music (music.ts) live: on/off setting, fades, and what the board feels like
 * right now. It shares the audio context of sound.ts, so "Sound: off" silences it too.
 */
import {
  countColonyHexesTouchingEnemy,
  getMoistureForecast,
  type GameState,
  type MoldId,
} from './rules';
import { createMusicEngine, type ColonyPulse, type MusicEngine, type MusicPatch } from './music';
import { getAudioContext } from './sound';

/** The sound of the electrodes: 'moss' (soft wet bells), 'modular' (bubbling synth), 'lab' (raw, dark). */
const MUSIC_PATCH: MusicPatch = 'moss';

const STORAGE_KEY = 'moldx_music_v1';
const TICK_MS = 400;
/** Browsers slow timers down to one a second when busy, so stay well ahead of that. */
const LOOKAHEAD_S = 1.6;
const FADE_IN_S = 1.2;
const FADE_OUT_S = 0.5;
const DRY_WARNING_TURNS = 3;

let enabled = readEnabled();
let pulse: ColonyPulse | null = null;
let live: { ac: AudioContext; gain: GainNode; engine: MusicEngine } | null = null;
let timer: number | null = null;
let broken = false;

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function isMusicEnabled(): boolean {
  return enabled;
}

export function setMusicEnabled(on: boolean): void {
  enabled = on;
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be unavailable (private mode); the toggle still works for this session
  }
  tick();
}

/** What the electrodes feel now; null fades the music out (a finished game has its own sound). */
export function setMusicPulse(next: ColonyPulse | null): void {
  pulse = next;
  if (timer === null) timer = window.setInterval(tick, TICK_MS);
  tick();
}

function fadeOut(): void {
  if (!live) return;
  const { ac, gain } = live;
  live = null;
  gain.gain.setTargetAtTime(0, ac.currentTime, FADE_OUT_S / 3);
  window.setTimeout(() => gain.disconnect(), FADE_OUT_S * 2000);
}

function tick(): void {
  try {
    const ac = getAudioContext();
    if (!enabled || !pulse || !ac || broken) {
      fadeOut();
      return;
    }
    if (ac.state !== 'running') return;
    if (!live || live.ac !== ac) {
      const gain = ac.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, ac.currentTime, FADE_IN_S / 3);
      gain.connect(ac.destination);
      live = { ac, gain, engine: createMusicEngine(ac, gain, MUSIC_PATCH, ac.currentTime + 0.1) };
    }
    live.engine.schedule(ac.currentTime + LOOKAHEAD_S, pulse);
  } catch {
    // Music must never break a move: give up for this visit
    broken = true;
    live?.gain.disconnect();
    live = null;
  }
}

/** Reads the board the way an electrode would. `landShare`: own land / land needed to win. */
export function getColonyPulse(state: GameState, landShare: number): ColonyPulse {
  const touching = countColonyHexesTouchingEnemy(state.hexes, 'player');
  const { turnsLeft } = getMoistureForecast(state, 'player');
  return {
    mold: state.playerMold,
    growth: Math.min(1, Math.max(0, landShare)),
    tension: Math.min(1, touching / 6),
    dry: state.isDrought ? 1 : turnsLeft <= DRY_WARNING_TURNS ? 0.5 : 0,
  };
}

/** Before the match there is only a spore on a dish: one electrode, in the chosen mold's scale. */
export function getSetupPulse(mold: MoldId): ColonyPulse {
  return { mold, growth: 0.1, tension: 0, dry: 0 };
}
