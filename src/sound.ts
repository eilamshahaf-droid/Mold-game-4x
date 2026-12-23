/**
 * MoldX sound, live: the audio context, the on/off settings, haptics, and the clock that keeps the
 * instrument in music.ts fed. Every move and the music go through that one instrument.
 * Starts only after a user gesture.
 */
import { createInstrument, type ColonyPulse, type Instrument, type Stimulus } from './music';

const SOUND_KEY = 'moldx_sound_v1';
const MUSIC_KEY = 'moldx_music_v1';
const TICK_MS = 400;
/** Browsers slow timers down to one a second when busy, so stay well ahead of that. */
const LOOKAHEAD_S = 1.6;

const HAPTICS: Partial<Record<Stimulus, number | number[]>> = {
  claim: 9,
  build: 14,
  conquer: [16, 28, 26],
  loss: [38, 50, 38],
  evolve: [8, 36, 18],
  hit: 14,
  yeast: 10,
  win: [18, 60, 18, 60, 36],
  lose: [60, 80, 60],
};

let soundOn = readSetting(SOUND_KEY);
let musicOn = readSetting(MUSIC_KEY);
let live: { ac: AudioContext; volume: GainNode; instrument: Instrument } | null = null;
/** Sound must never break a move: after a failure it stays off for this visit. */
let broken = false;
let pulse: ColonyPulse = { mold: 'penicillium', growth: 0, tension: 0, dry: 0 };
let musicWanted = false;
let timer: number | null = null;
const lastPlayed = new Map<Stimulus, number>();

function readSetting(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

function writeSetting(key: string, on: boolean): void {
  try {
    window.localStorage.setItem(key, on ? 'on' : 'off');
  } catch {
    // Storage can be unavailable (private mode); the toggle still works for this session
  }
}

export function isSoundEnabled(): boolean {
  return soundOn;
}

export function isMusicEnabled(): boolean {
  return musicOn;
}

export function setSoundEnabled(on: boolean): void {
  soundOn = on;
  writeSetting(SOUND_KEY, on);
  if (live) live.volume.gain.setTargetAtTime(on ? 1 : 0, live.ac.currentTime, 0.03);
  tick();
}

export function setMusicEnabled(on: boolean): void {
  musicOn = on;
  writeSetting(MUSIC_KEY, on);
  if (!on && live) live.instrument.hush(live.ac.currentTime);
  tick();
}

/** What the electrodes feel now. `null`: the match is over, so what still rings may fade. */
export function setMusicPulse(next: ColonyPulse | null): void {
  musicWanted = next !== null;
  if (next) pulse = next;
  if (timer === null) timer = window.setInterval(tick, TICK_MS);
  tick();
}

/** Call from a click/tap handler or a gesture listener: browsers block audio before that. */
export function unlockSound(): void {
  if (!soundOn || broken) return;
  try {
    if (!live) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return;
      const ac = new Ctor();
      const volume = ac.createGain();
      volume.connect(ac.destination);
      live = { ac, volume, instrument: createInstrument(ac, volume, ac.currentTime + 0.1) };
    }
    // Not only 'suspended': iOS parks the context in 'interrupted' after a phone call or a lock screen
    if (live.ac.state !== 'running') void live.ac.resume().catch(() => undefined);
  } catch {
    giveUp();
  }
}

function giveUp(): void {
  broken = true;
  live = null;
}

function tick(): void {
  if (!live || !soundOn || !musicOn || !musicWanted || live.ac.state !== 'running') return;
  try {
    live.instrument.schedule(live.ac.currentTime + LOOKAHEAD_S, pulse);
  } catch {
    giveUp();
  }
}

export function playSound(name: Stimulus): void {
  // The rival may finish its turn while the phone is in a pocket: that must not wake the music
  if (!soundOn || document.hidden) return;
  const pattern = HAPTICS[name];
  if (pattern !== undefined) {
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Not supported
    }
  }
  unlockSound();
  if (!live) return;
  // During a phone call the clock stands still: notes queued now would all burst out together after it
  if (live.ac.state !== 'running' && live.ac.currentTime > 0) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -1000) < 50) return;
  lastPlayed.set(name, now);
  try {
    live.instrument.stimulate(name, live.ac.currentTime + 0.01, pulse, musicOn && musicWanted);
  } catch {
    giveUp();
  }
}

if (typeof window !== 'undefined') {
  const onGesture = () => unlockSound();
  // A finger going down does not count as a gesture for audio on phones; lifting it does
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('pointerup', onGesture, { passive: true });
  window.addEventListener('touchend', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture);
  // Nothing may keep playing from a pocket
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void live?.ac.suspend().catch(() => undefined);
    else if (live) unlockSound();
  });
}
