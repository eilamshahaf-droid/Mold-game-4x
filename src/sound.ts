/**
 * MoldX sound: a tiny wet synthesiser. No files, no dependency.
 * Everything is built from three sources: a filtered noise "squelch", a sine "bloop" with a
 * bending pitch (a bubble), and a low thud. Starts only after a user gesture.
 */

export type SoundName =
  | 'claim'
  | 'build'
  | 'conquer'
  | 'loss'
  | 'evolve'
  | 'hit'
  | 'yeast'
  | 'endTurn'
  | 'win'
  | 'lose';

const STORAGE_KEY = 'moldx_sound_v1';
const MASTER_LEVEL = 0.95;

const HAPTICS: Partial<Record<SoundName, number | number[]>> = {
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

let enabled = readEnabled();
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
const bubbleWaves = new WeakMap<BaseAudioContext, PeriodicWave>();
const lastPlayed = new Map<SoundName, number>();

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function isSoundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(on: boolean): void {
  enabled = on;
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be unavailable (private mode); the toggle still works for this session
  }
  if (master && ctx) {
    master.gain.setTargetAtTime(on ? MASTER_LEVEL : 0, ctx.currentTime, 0.015);
  }
}

/** Call from a click/tap handler or a pointerdown listener: browsers block audio before that. */
export function unlockSound(): void {
  if (!enabled) return;
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      master = connectMaster(ctx);
    }
    // Not only 'suspended': iOS parks the context in 'interrupted' after a phone call or a lock screen
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  } catch {
    ctx = null;
    master = null;
  }
}

/** The running audio context for the music; null while sound is off or not unlocked yet. */
export function getAudioContext(): AudioContext | null {
  return enabled ? ctx : null;
}

/** Master gain into a soft limiter, so stacked sounds never clip. */
export function connectMaster(ac: BaseAudioContext): GainNode {
  const gain = ac.createGain();
  gain.gain.value = MASTER_LEVEL;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 6;
  comp.attack.value = 0.004;
  comp.release.value = 0.16;
  gain.connect(comp);
  comp.connect(ac.destination);
  return gain;
}

function getNoise(ac: BaseAudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ac.sampleRate) return noise;
  const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = buf.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < d.length; i++) {
    const white = Math.random() * 2 - 1;
    brown = (brown + 0.06 * white) / 1.06;
    d[i] = white * 0.35 + brown * 2.2;
  }
  noise = buf;
  return buf;
}

/**
 * A sine with a few soft overtones. A phone speaker plays almost nothing under 400 Hz, so a pure
 * low sine disappears there; the overtones carry the bubble and the ear fills in the bass.
 */
function getBubbleWave(ac: BaseAudioContext): PeriodicWave {
  let wave = bubbleWaves.get(ac);
  if (!wave) {
    const partials = new Float32Array([0, 1, 0.6, 0.42, 0.22, 0.1]);
    wave = ac.createPeriodicWave(new Float32Array(partials.length), partials);
    bubbleWaves.set(ac, wave);
  }
  return wave;
}

export function playSound(name: SoundName): void {
  if (!enabled) return;
  const pattern = HAPTICS[name];
  if (pattern !== undefined) {
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Not supported
    }
  }
  unlockSound();
  if (!ctx || !master) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -1000) < 50) return;
  lastPlayed.set(name, now);
  try {
    scheduleSound(ctx, master, name, ctx.currentTime + 0.01);
  } catch {
    // A sound must never break a move
  }
}

/** Schedules one sound on any context (also used offline for level checks). */
export function scheduleSound(
  ac: BaseAudioContext,
  out: AudioNode,
  name: SoundName,
  t: number
): void {
  const jitter = 0.93 + Math.random() * 0.14;

  const envelope = (at: number, attack: number, dur: number, level: number) => {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(out);
    return g;
  };

  // Wet friction: noise through a resonant band that slides
  const squelch = (
    at: number,
    from: number,
    to: number,
    dur: number,
    level: number,
    q = 5
  ) => {
    const src = ac.createBufferSource();
    src.buffer = getNoise(ac);
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from * jitter, t + at);
    f.frequency.exponentialRampToValueAtTime(to * jitter, t + at + dur);
    src.connect(f);
    f.connect(envelope(t + at, Math.min(0.03, dur * 0.3), dur, level * 1.7));
    src.start(t + at, Math.random() * 0.4);
    src.stop(t + at + dur + 0.02);
  };

  // A bubble: sine whose pitch bends as it closes
  const bloop = (
    at: number,
    from: number,
    to: number,
    dur: number,
    level: number,
    type?: OscillatorType
  ) => {
    const o = ac.createOscillator();
    if (type) o.type = type;
    else o.setPeriodicWave(getBubbleWave(ac));
    o.frequency.setValueAtTime(from * jitter, t + at);
    o.frequency.exponentialRampToValueAtTime(to * jitter, t + at + dur * 0.8);
    o.connect(envelope(t + at, 0.008, dur, level));
    o.start(t + at);
    o.stop(t + at + dur + 0.02);
  };

  // Slow breathing tone behind the big moments
  const pad = (at: number, freqs: number[], dur: number, level: number, cutoff: number) => {
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff * 0.35, t + at);
    f.frequency.linearRampToValueAtTime(cutoff, t + at + dur * 0.4);
    f.frequency.linearRampToValueAtTime(cutoff * 0.3, t + at + dur);
    f.connect(envelope(t + at, dur * 0.3, dur, level));
    for (const hz of freqs) {
      for (const cents of [-6, 7]) {
        const o = ac.createOscillator();
        o.type = 'triangle';
        o.frequency.value = hz;
        o.detune.value = cents;
        o.connect(f);
        o.start(t + at);
        o.stop(t + at + dur + 0.05);
      }
    }
  };

  switch (name) {
    case 'claim':
      squelch(0, 560, 1700, 0.13, 0.8);
      bloop(0.035, 230, 470, 0.14, 0.44);
      break;
    case 'build':
      bloop(0, 120, 70, 0.16, 0.5);
      squelch(0.02, 900, 380, 0.16, 0.4, 4);
      bloop(0.09, 260, 430, 0.1, 0.28);
      bloop(0.16, 330, 560, 0.1, 0.24);
      break;
    case 'conquer':
      squelch(0, 240, 1900, 0.24, 1.15, 3);
      bloop(0.02, 150, 52, 0.3, 0.75);
      squelch(0.18, 1500, 480, 0.2, 0.45, 6);
      bloop(0.25, 210, 460, 0.18, 0.5);
      break;
    case 'loss':
      squelch(0, 1000, 180, 0.4, 0.8, 4);
      bloop(0, 340, 120, 0.45, 0.42);
      bloop(0.05, 360, 126, 0.5, 0.3, 'triangle');
      bloop(0.28, 230, 84, 0.45, 0.42);
      break;
    case 'evolve':
      pad(0, [146.8, 220, 293.7], 1.1, 0.1, 1500);
      [0, 0.09, 0.17, 0.26, 0.38].forEach((at, i) =>
        bloop(at, 230 + i * 70, 400 + i * 125, 0.15, 0.24)
      );
      squelch(0.1, 500, 2300, 0.6, 0.2, 7);
      break;
    case 'hit':
      squelch(0, 2300, 700, 0.09, 0.95, 3);
      bloop(0, 260, 120, 0.12, 0.7);
      squelch(0.07, 3000, 1500, 0.06, 0.28, 6);
      break;
    case 'yeast':
      bloop(0, 320, 190, 0.11, 0.42);
      bloop(0.08, 220, 520, 0.14, 0.46);
      squelch(0.06, 700, 1500, 0.12, 0.4, 8);
      break;
    case 'endTurn':
      squelch(0, 380, 900, 0.34, 0.5, 1.4);
      bloop(0.05, 190, 124, 0.26, 0.32);
      break;
    case 'win':
      pad(0, [146.8, 185, 220, 293.7], 2.4, 0.1, 1900);
      [0, 0.16, 0.32, 0.5, 0.72].forEach((at, i) =>
        bloop(at, [220, 277, 330, 440, 587][i] * 0.7, [220, 277, 330, 440, 587][i], 0.3, 0.26)
      );
      squelch(0.5, 400, 2600, 0.9, 0.2, 6);
      break;
    case 'lose':
      pad(0, [146.8, 174.6, 220], 2.3, 0.14, 900);
      bloop(0, 196, 98, 0.8, 0.34);
      bloop(0.45, 147, 62, 1, 0.36);
      squelch(0.2, 800, 140, 1.3, 0.36, 3);
      break;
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
    if (document.hidden) void ctx?.suspend().catch(() => undefined);
    else if (ctx) unlockSound();
  });
}
