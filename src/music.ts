/**
 * MoldX music: electrodes in the colony.
 *
 * People who play music with real mushrooms clip electrodes to the fruit body or the mycelium. The
 * voltage between them drifts slowly, and on top of the drift come spikes, clustered into short
 * trains. A synthesiser turns the drift into pitch and the spikes into notes; the musician only
 * picks the scale and the sound. This file does the same with an imagined signal: every electrode
 * has its own drift and its own trains, and the state of the colony on the board moves them.
 *
 * No files and no loops, so it never repeats. Everything is scheduled a little ahead of time.
 */
import type { MoldId } from './rules';

/** What the electrodes feel. All values are 0..1. */
export interface ColonyPulse {
  mold: MoldId;
  /** How far the colony is towards its land goal: more electrodes, denser trains. */
  growth: number;
  /** How much of the border touches the rival: a second, strange colony is heard. */
  tension: number;
  /** Drought: the wet echo dries up and the tone gets thin. */
  dry: number;
}

/** The "patch": the part a human picks. */
export type MusicPatch = 'moss' | 'modular' | 'lab';

const D3 = 146.83;

/** Every mold keeps the same root as the sound effects (D), so a move never clashes with the music. */
const SCALES: Record<MoldId, readonly number[]> = {
  penicillium: [0, 3, 5, 7, 10],
  neurospora: [0, 2, 4, 7, 9],
  fusarium: [0, 3, 5, 7, 9],
  aspergillus: [0, 2, 5, 7, 10],
  rhizopus: [0, 2, 4, 7, 11],
  cladosporium: [0, 2, 3, 7, 10],
};

/** The rival's own scale: same root, two sour notes. Eerie next to any of the scales above. */
const RIVAL_SCALE: readonly number[] = [0, 1, 5, 7, 8];

interface PatchSettings {
  /** Seconds between two spikes of one train. */
  gap: [number, number];
  /** Seconds of rest between trains, before the colony grows. */
  rest: [number, number];
  echo: number;
  echoTime: number;
  bed: number;
  level: number;
}

const PATCHES: Record<MusicPatch, PatchSettings> = {
  moss: { gap: [0.24, 0.62], rest: [2.6, 6.5], echo: 0.5, echoTime: 0.42, bed: 1, level: 0.55 },
  modular: { gap: [0.14, 0.42], rest: [1.6, 4.5], echo: 0.34, echoTime: 0.29, bed: 0.55, level: 0.68 },
  lab: { gap: [0.5, 1.5], rest: [3.5, 9], echo: 0.62, echoTime: 0.67, bed: 1.5, level: 0.4 },
};

interface Channel {
  input: AudioNode;
  wet: AudioParam;
}

/** One electrode pair: where its voltage is, and where it stands in its train. */
interface Electrode {
  octave: number;
  out: Channel;
  volt: number;
  aim: number;
  spikesLeft: number;
  trainLength: number;
  next: number;
  lastHz: number;
  rival: boolean;
}

export interface MusicEngine {
  /** Schedules everything that starts before `until` (context time). */
  schedule(until: number, pulse: ColonyPulse): void;
}

type Rng = () => number;

export function createMusicEngine(
  ac: BaseAudioContext,
  out: AudioNode,
  patchName: MusicPatch,
  startAt: number,
  rng: Rng = Math.random
): MusicEngine {
  const patch = PATCHES[patchName];
  const between = ([a, b]: readonly [number, number]) => a + rng() * (b - a);

  // Echo: two crossed delays, each pass a little darker, like sound under a wet mat
  const bus = ac.createGain();
  bus.gain.value = patch.level;
  const lows = ac.createBiquadFilter();
  lows.type = 'highpass';
  lows.frequency.value = 90;
  bus.connect(lows);
  lows.connect(out);
  const send = ac.createGain();
  send.gain.value = patch.echo;
  const delays = [patch.echoTime, patch.echoTime * 1.5].map((time, i) => {
    const d = ac.createDelay(2);
    d.delayTime.value = time;
    const dark = ac.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 1900 - i * 500;
    const pan = ac.createStereoPanner?.();
    d.connect(dark);
    if (pan) {
      pan.pan.value = i ? 0.55 : -0.55;
      dark.connect(pan);
      pan.connect(bus);
    } else {
      dark.connect(bus);
    }
    return { d, dark };
  });
  send.connect(delays[0].d);
  for (const [from, to] of [[0, 1], [1, 0]] as const) {
    const feedback = ac.createGain();
    feedback.gain.value = 0.46;
    delays[from].dark.connect(feedback);
    feedback.connect(delays[to].d);
  }

  /** One fixed channel per electrode, so a note costs only its own oscillator. */
  const channel = (pan: number): Channel => {
    const input = ac.createGain();
    const p = ac.createStereoPanner?.();
    if (p) {
      p.pan.value = pan;
      input.connect(p);
    }
    const wet = ac.createGain();
    (p ?? input).connect(bus);
    (p ?? input).connect(wet);
    wet.connect(send);
    return { input, wet: wet.gain };
  };
  const bedChannel = channel(0);
  bedChannel.wet.value = 0.25;

  const electrodes: Electrode[] = [
    { octave: 1, out: channel(-0.25), rival: false },
    { octave: 2, out: channel(0.35), rival: false },
    { octave: 0, out: channel(0.1), rival: false },
    { octave: 2, out: channel(-0.5), rival: false },
    { octave: 1, out: channel(0.5), rival: true },
  ].map((e, i) => ({
    ...e,
    volt: rng(),
    aim: rng(),
    spikesLeft: 0,
    trainLength: 0,
    next: startAt + 0.4 + i * 1.3 + rng(),
    lastHz: 0,
  }));
  let nextBed = startAt;

  /** A spike as measured on a mushroom: a fast rise, a slower fall. */
  const spikeShape = (param: AudioParam, at: number, rise: number, dur: number, level: number) => {
    param.setValueAtTime(0.0001, at);
    param.exponentialRampToValueAtTime(level, at + rise);
    param.exponentialRampToValueAtTime(level * 0.32, at + rise + dur * 0.28);
    param.exponentialRampToValueAtTime(0.0001, at + dur);
  };

  const osc = (type: OscillatorType, hz: number, at: number, dur: number) => {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz, at);
    o.start(at);
    o.stop(at + dur + 0.05);
    return o;
  };

  const playSpike = (e: Electrode, at: number, hz: number, force: number, pulse: ColonyPulse) => {
    const amp = ac.createGain();
    amp.connect(e.out.input);
    e.out.wet.setValueAtTime(1 - pulse.dry * 0.75, at);
    if (e.rival) {
      // The other colony: hollow, slightly off pitch, sliding down instead of ringing
      const dur = 0.9;
      const o = osc('square', hz * 1.012, at, dur);
      o.frequency.exponentialRampToValueAtTime(hz * 0.94, at + dur);
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 5;
      f.frequency.setValueAtTime(hz * 4, at);
      f.frequency.exponentialRampToValueAtTime(hz * 1.4, at + dur * 0.7);
      o.connect(f);
      f.connect(amp);
      spikeShape(amp.gain, at, 0.03, dur, 0.09 * force * (0.4 + pulse.tension * 0.6));
      return;
    }
    if (patchName === 'moss') {
      // A soft wet bell: one sine bends another, and the bend dies quickly
      const dur = 1.5 - e.octave * 0.25;
      const carrier = osc('sine', hz, at, dur);
      const mod = osc('sine', hz * 2.01, at, dur);
      const bend = ac.createGain();
      bend.gain.setValueAtTime(hz * (1.5 + force) * (1 - pulse.dry * 0.5), at);
      bend.gain.exponentialRampToValueAtTime(hz * 0.05, at + dur * 0.45);
      mod.connect(bend);
      bend.connect(carrier.frequency);
      carrier.connect(amp);
      spikeShape(amp.gain, at, 0.012, dur, 0.1 * force);
    } else if (patchName === 'modular') {
      // A bubbling filter: the spike opens it, the pitch glides from the last note
      const dur = 0.55;
      const o = osc('sawtooth', e.lastHz || hz, at, dur);
      o.frequency.exponentialRampToValueAtTime(hz, at + 0.07);
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 11;
      f.frequency.setValueAtTime(hz * 1.2, at);
      f.frequency.exponentialRampToValueAtTime(hz * (3 + force * 4), at + 0.05);
      f.frequency.exponentialRampToValueAtTime(hz * 1.1, at + dur * 0.8);
      o.connect(f);
      f.connect(amp);
      spikeShape(amp.gain, at, 0.008, dur, 0.062 * force);
    } else {
      // Raw recording: a click in the wire, and the tissue rings after it
      const dur = 2.2;
      const o = osc('sine', hz, at, dur);
      const o2 = osc('sine', hz * 2.76, at, dur * 0.3);
      const thin = ac.createGain();
      spikeShape(thin.gain, at, 0.002, dur * 0.3, 0.35);
      o2.connect(thin);
      thin.connect(amp);
      o.connect(amp);
      spikeShape(amp.gain, at, 0.003, dur, 0.095 * force);
    }
    e.lastHz = hz;
  };

  /** The slow voltage under everything: two notes that swell and beat against each other. */
  const playBed = (at: number, pulse: ColonyPulse) => {
    const scale = SCALES[pulse.mold];
    const dur = 9 + rng() * 4;
    const degree = rng() < 0.6 ? 0 : 3;
    const notes = [scale[degree], scale[degree] + 7, scale[1 + Math.floor(rng() * 2)] + 12];
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.2;
    const bright = 520 + pulse.growth * 700 - pulse.dry * 260;
    f.frequency.setValueAtTime(bright * 0.6, at);
    f.frequency.linearRampToValueAtTime(bright, at + dur * 0.45);
    f.frequency.linearRampToValueAtTime(bright * 0.5, at + dur);
    const amp = ac.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(0.03 * patch.bed, at + dur * 0.4);
    amp.gain.linearRampToValueAtTime(0, at + dur);
    f.connect(amp);
    notes.forEach((semi, i) => {
      for (const cents of [-5, 6]) {
        const o = osc(patchName === 'lab' ? 'sine' : 'triangle', D3 * 2 ** (semi / 12), at, dur);
        o.detune.value = cents * (i + 1) * 0.7 + (i === 2 ? pulse.tension * 14 : 0);
        o.connect(f);
      }
    });
    amp.connect(bedChannel.input);
    nextBed = at + dur * 0.55;
  };

  const step = (e: Electrode, active: boolean, pulse: ColonyPulse) => {
    const at = e.next;
    if (!active) {
      e.spikesLeft = 0;
      e.next = at + 1 + rng();
      return;
    }
    // The drift walks towards a target and picks a new one now and then
    if (rng() < 0.24) e.aim = rng();
    e.volt += (e.aim - e.volt) * 0.36 + (rng() - 0.5) * 0.34;
    e.volt = Math.min(1, Math.max(0, e.volt));
    if (e.spikesLeft <= 0) {
      e.trainLength = 3 + Math.floor(rng() * 5);
      e.spikesLeft = e.trainLength;
    }
    const scale = e.rival ? RIVAL_SCALE : SCALES[pulse.mold];
    const index = Math.round(e.volt * (scale.length + 1));
    const semi = scale[index % scale.length] + 12 * Math.floor(index / scale.length);
    const hz = D3 * 2 ** (e.octave + semi / 12);
    // Trains swell and fade like a word: strongest in the middle
    const through = 1 - e.spikesLeft / e.trainLength;
    const force = (0.5 + 0.5 * Math.sin(Math.PI * (0.2 + through * 0.75))) * (0.75 + rng() * 0.25);
    playSpike(e, at, hz, force, pulse);
    e.spikesLeft--;
    const crowd = 1 - pulse.growth * 0.35;
    e.next =
      e.spikesLeft > 0
        ? at + between(patch.gap) * (1.25 - Math.sin(Math.PI * through) * 0.5)
        : at + between(patch.rest) * crowd * (e.rival ? 1.4 : 1);
  };

  return {
    schedule(until, pulse) {
      // After a pause (phone locked, tab hidden) carry on from now; do not play the gap at once
      const now = ac.currentTime;
      if (nextBed < now) nextBed = now;
      for (const e of electrodes) if (e.next < now) e.next = now + rng() * 1.5;
      while (nextBed < until) playBed(nextBed, pulse);
      const electrodesIn = 1 + Math.round(pulse.growth * 3);
      electrodes.forEach((e, i) => {
        while (e.next < until) step(e, e.rival ? pulse.tension > 0.05 : i < electrodesIn, pulse);
      });
    },
  };
}
