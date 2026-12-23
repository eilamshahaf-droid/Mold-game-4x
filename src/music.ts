/**
 * MoldX sound: electrodes in the colony.
 *
 * People who play music with real mushrooms clip electrodes to the fruit body or the mycelium. The
 * voltage between them drifts slowly, and on top of the drift come spikes, clustered into short
 * trains. A synthesiser turns the drift into pitch and the spikes into notes; the musician only
 * picks the scale and the sound. This file does the same with an imagined signal.
 *
 * There are no separate sound effects. A move is a stimulus to the tissue: the same instrument
 * answers it, in the mold's scale, on the chord that is sounding, through the same echo. Ending a
 * turn moves the chord, so the player's own moves are the melody and the turns are the harmony.
 *
 * No files and no loops, so it never repeats. The free-running part is scheduled a little ahead.
 */
import {
  countColonyHexesTouchingEnemy,
  getMoistureForecast,
  type GameState,
  type MoldId,
} from './rules';

/** What the electrodes feel. All values are 0..1. */
export interface ColonyPulse {
  mold: MoldId;
  /** How far the colony is towards its land goal: more electrodes, denser trains. */
  growth: number;
  /** How much of the border touches the rival: a second, strange colony is heard. */
  tension: number;
  /** Drought: the echo dries up, the hum gets thin and the wire crackles. */
  dry: number;
}

export type Stimulus =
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

export interface Instrument {
  /** Free-running music: schedules everything that starts before `until` (context time). */
  schedule(until: number, pulse: ColonyPulse): void;
  /** The colony answers a move, now. `withMusic`: the hum and the electrodes react too. */
  stimulate(what: Stimulus, at: number, pulse: ColonyPulse, withMusic: boolean): void;
  /** Lets the hum die away. */
  hush(at: number): void;
}

const ROOT_HZ = 146.83; // D3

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

/** The chord under each turn, as steps of the scale. Under pressure it leaves home more often. */
const CALM_CHORDS = [0, 3, 0, 2, 4, 0, 1, 3];
const TENSE_CHORDS = [0, 4, 1, 4, 2, 1, 3, 4];

/** Free-running notes sit under the answers to the player's moves. */
const FREE_LEVEL = 0.4;
const HUM_LEVEL = 0.02;
const ECHO_S = 0.67;
const TRAIN_GAP_S = [0.5, 1.5] as const;
const TRAIN_REST_S = [3.5, 9] as const;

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
  rival: boolean;
}

interface PingOptions {
  ring?: number;
  rise?: number;
  /** Loudness of the click partial at the start. */
  strike?: number;
  /** Start this many semitones away and slide into the note. */
  from?: number;
  slide?: number;
  /** Leave the note at the end, in semitones. */
  sag?: number;
}

/** `i` counts up the scale from the root, across octaves. Returns semitones. */
function ladder(scale: readonly number[], i: number): number {
  const n = scale.length;
  return scale[((i % n) + n) % n] + 12 * Math.floor(i / n);
}

const hzOf = (semitones: number) => ROOT_HZ * 2 ** (semitones / 12);

export function createInstrument(
  ac: BaseAudioContext,
  out: AudioNode,
  startAt: number,
  rng: () => number = Math.random
): Instrument {
  const between = ([a, b]: readonly [number, number]) => a + rng() * (b - a);

  // Everything meets in one bus: moves, free notes and hum share one room and one gentle limiter
  const bus = ac.createGain();
  const lows = ac.createBiquadFilter();
  lows.type = 'highpass';
  lows.frequency.value = 70;
  const limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 5;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.25;
  bus.connect(lows);
  lows.connect(limiter);
  limiter.connect(out);

  // Echo: two crossed delays, each pass a little darker, like sound under a wet mat
  const send = ac.createGain();
  send.gain.value = 0.6;
  const delays = [ECHO_S, ECHO_S * 1.5].map((time, i) => {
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

  /** One fixed channel per electrode, so a note costs only its own oscillators. */
  const channel = (pan: number, wetLevel = 1): Channel => {
    const input = ac.createGain();
    const p = ac.createStereoPanner?.();
    if (p) {
      p.pan.value = pan;
      input.connect(p);
    }
    const wet = ac.createGain();
    wet.gain.value = wetLevel;
    (p ?? input).connect(bus);
    (p ?? input).connect(wet);
    wet.connect(send);
    return { input, wet: wet.gain };
  };
  const hand = channel(0, 0.7);
  const humOut = channel(0, 0.25);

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
  }));

  let hums: { fade: AudioParam; until: number }[] = [];
  let nextHum = startAt;
  let nextCrackle = startAt + 2;
  let chordStep = 0;
  /** Claims and conquests in one turn climb the chord, so a busy turn is a rising phrase. */
  let phrase = 0;

  const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate);
  const grains = noise.getChannelData(0);
  for (let i = 0; i < grains.length; i++) grains[i] = rng() * 2 - 1;

  // ---- the sounds of the wire

  /** A spike as measured on a mushroom: a fast rise, a slower fall. */
  const spikeShape = (param: AudioParam, at: number, rise: number, dur: number, level: number) => {
    param.setValueAtTime(0.0001, at);
    param.exponentialRampToValueAtTime(level, at + rise);
    param.exponentialRampToValueAtTime(level * 0.32, at + rise + dur * 0.28);
    param.exponentialRampToValueAtTime(0.0001, at + dur);
  };

  const sine = (hz: number, at: number, dur: number) => {
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(hz, at);
    o.start(at);
    o.stop(at + dur + 0.05);
    return o;
  };

  /** The one voice of the game: a click in the wire, and the tissue rings after it. */
  const ping = (to: Channel, at: number, semitones: number, level: number, o: PingOptions = {}) => {
    const { ring = 2.2, rise = 0.003, strike = 0.35, from = 0, slide = 0.09, sag = 0 } = o;
    const hz = hzOf(semitones);
    const amp = ac.createGain();
    amp.connect(to.input);
    spikeShape(amp.gain, at, rise, ring, level);
    const body = sine(hzOf(semitones + from), at, ring);
    if (from) body.frequency.exponentialRampToValueAtTime(hz, at + slide);
    if (sag) {
      body.frequency.setValueAtTime(hz, at + ring * 0.3);
      body.frequency.exponentialRampToValueAtTime(hzOf(semitones + sag), at + ring * 0.9);
    }
    body.connect(amp);
    if (strike > 0) {
      const short = Math.min(0.5, ring * 0.3);
      const thin = ac.createGain();
      spikeShape(thin.gain, at, 0.002, short, strike);
      sine(hz * 3, at, short).connect(thin);
      thin.connect(amp);
    }
  };

  /** Wet friction, but tuned: noise through a narrow band that sits on a note of the chord. */
  const breath = (to: Channel, at: number, a: number, b: number, dur: number, level: number, q: number) => {
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(hzOf(a), at);
    if (b !== a) f.frequency.exponentialRampToValueAtTime(hzOf(b), at + dur * 0.7);
    const amp = ac.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(level, at + dur * 0.35);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f);
    f.connect(amp);
    amp.connect(to.input);
    src.start(at, rng() * 0.3);
    src.stop(at + dur + 0.05);
  };

  // ---- harmony

  const chordRoot = (pulse: ColonyPulse) =>
    (pulse.tension > 0.4 ? TENSE_CHORDS : CALM_CHORDS)[chordStep % CALM_CHORDS.length];

  /** The sounding chord: its root, the clean fifth or fourth over it, and one colour note. */
  const chord = (pulse: ColonyPulse): number[] => {
    const scale = SCALES[pulse.mold];
    const at = chordRoot(pulse);
    const root = ladder(scale, at);
    const above = scale.map((_, i) => ladder(scale, at + i + 1));
    const open = above.find((s) => s - root === 7) ?? above.find((s) => s - root === 5) ?? above[2];
    const colour =
      above.find((s) => s !== open && (s - root === 3 || s - root === 4)) ??
      above.find((s) => s !== open && s - root >= 2) ??
      above[1];
    return [root, colour, open].sort((a, b) => a - b);
  };
  /** Climbs the chord: 0, 1, 2 are its notes, 3 is the first one an octave up, and so on. */
  const chordNote = (pulse: ColonyPulse, i: number) => chord(pulse)[i % 3] + 12 * Math.floor(i / 3);

  /** The slow voltage under everything: notes of the chord that swell and beat against each other. */
  const playHum = (at: number, pulse: ColonyPulse, attack: number, strength = 1) => {
    const dur = 13 + rng() * 5;
    const [root, colour, open] = chord(pulse);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.4;
    const bright = 560 + pulse.growth * 900 - pulse.dry * 280;
    f.frequency.setValueAtTime(bright * 0.6, at);
    f.frequency.linearRampToValueAtTime(bright, at + attack + dur * 0.2);
    f.frequency.linearRampToValueAtTime(bright * 0.45, at + dur);
    const swell = ac.createGain();
    swell.gain.setValueAtTime(0, at);
    swell.gain.linearRampToValueAtTime(HUM_LEVEL * strength, at + attack);
    swell.gain.setValueAtTime(HUM_LEVEL * strength, at + dur * 0.6);
    swell.gain.linearRampToValueAtTime(0, at + dur);
    // A second gain only for leaving early: cutting into the swell itself would click
    const fade = ac.createGain();
    f.connect(swell);
    swell.connect(fade);
    fade.connect(humOut.input);
    // The top two are quiet, and they are what a phone speaker can play of the hum
    const voices = [
      [root, 1],
      [open, 0.8],
      [colour + 12, 0.55],
      [open + 12, 0.4],
      [root + 24, 0.25],
    ];
    voices.forEach(([semi, level], i) => {
      const g = ac.createGain();
      g.gain.value = level;
      g.connect(f);
      sine(hzOf(semi), at, dur).connect(g);
      sine(hzOf(semi) + 0.35 + i * 0.22 + pulse.tension * 1.4, at, dur).connect(g);
    });
    hums = hums.filter((h) => h.until > at);
    hums.push({ fade: fade.gain, until: at + dur });
    nextHum = at + dur * 0.55;
  };
  const dropHum = (at: number, tau: number) => {
    for (const h of hums) h.fade.setTargetAtTime(0, at, tau);
    hums = [];
  };

  // ---- the free-running electrodes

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
    const semi = 12 * e.octave + ladder(scale, Math.round(e.volt * (scale.length + 1)));
    // Trains swell and fade like a word: strongest in the middle
    const through = 1 - e.spikesLeft / e.trainLength;
    const force = (0.5 + 0.5 * Math.sin(Math.PI * (0.2 + through * 0.75))) * (0.75 + rng() * 0.25);
    e.out.wet.setValueAtTime(1 - pulse.dry * 0.75, at);
    if (e.rival) {
      // The other colony never strikes: it leans in from below and sags away
      const level = 0.075 * FREE_LEVEL * force * (0.5 + pulse.tension * 0.5);
      ping(e.out, at, semi, level, { ring: 1.7, rise: 0.09, strike: 0.5, from: -0.6, slide: 0.2, sag: -0.5 });
    } else {
      ping(e.out, at, semi, 0.095 * FREE_LEVEL * force);
    }
    e.spikesLeft--;
    const crowd = 1 - pulse.growth * 0.35;
    e.next =
      e.spikesLeft > 0
        ? at + between(TRAIN_GAP_S) * (1.25 - Math.sin(Math.PI * through) * 0.5)
        : at + between(TRAIN_REST_S) * crowd * (e.rival ? 1.4 : 1);
  };

  /** Dust in the wire: tiny ticks, each one still on a note of the chord. */
  const crackle = (pulse: ColonyPulse) => {
    const semi = chordNote(pulse, 6 + Math.floor(rng() * 4));
    const level = (0.5 + rng()) * FREE_LEVEL * (0.05 + pulse.dry * 0.07 + pulse.tension * 0.03);
    breath(electrodes[rng() < 0.5 ? 0 : 1].out, nextCrackle, semi, semi, 0.05, level, 9);
    const calm = 1 - Math.max(pulse.dry, pulse.tension * 0.6) * 0.8;
    nextCrackle += rng() < 0.3 ? 0.07 + rng() * 0.12 : (0.5 + rng() * 3) * calm;
  };

  /** After a move the nearest electrode keeps firing for a moment, around the note it was given. */
  const answer = (at: number, spikes: number, pulse: ColonyPulse) => {
    const e = electrodes[0];
    const steps = SCALES[pulse.mold].length;
    e.volt = e.aim = ((chordRoot(pulse) + phrase) % steps) / (steps + 1);
    e.trainLength = spikes + 1;
    e.spikesLeft = spikes;
    e.next = at + 0.55 + rng() * 0.2;
  };

  return {
    schedule(until, pulse) {
      // After a pause (phone locked, tab hidden) carry on from now; do not play the gap at once
      const now = ac.currentTime;
      if (nextHum < now) nextHum = now;
      if (nextCrackle < now) nextCrackle = now;
      for (const e of electrodes) if (e.next < now) e.next = now + rng() * 1.5;
      while (nextHum < until) playHum(nextHum, pulse, 4);
      while (nextCrackle < until) crackle(pulse);
      const electrodesIn = 1 + Math.round(pulse.growth * 3);
      electrodes.forEach((e, i) => {
        while (e.next < until) step(e, e.rival ? pulse.tension > 0.05 : i < electrodesIn, pulse);
      });
    },

    stimulate(what, at, pulse, withMusic) {
      const note = (i: number) => chordNote(pulse, i);
      switch (what) {
        case 'claim': {
          // The tissue reaches a new spot: one clear spike, one step higher than the last
          const semi = note(3 + (phrase % 5));
          ping(hand, at, semi, 0.19, { ring: 1.5, from: -2, slide: 0.05 });
          breath(hand, at, semi, semi, 0.16, 0.16, 7);
          phrase++;
          if (withMusic) answer(at, 2, pulse);
          break;
        }
        case 'build':
          // Something heavy takes root: low, with its chord settling on top
          ping(hand, at, note(0), 0.17, { ring: 2.6, strike: 0.6 });
          ping(hand, at + 0.09, note(2), 0.1);
          ping(hand, at + 0.2, note(5), 0.1, { ring: 1.8 });
          breath(hand, at, note(3), note(3), 0.22, 0.2, 6);
          break;
        case 'conquer':
          // The rival's sour note is pulled into our chord, and the ground gives way under it
          ping(hand, at, note(3 + (phrase % 3)), 0.17, { ring: 2.4, from: 1, slide: 0.32, strike: 0.6 });
          ping(hand, at + 0.02, note(0), 0.2, { ring: 1.4, from: 5, slide: 0.12, strike: 0.2 });
          breath(hand, at, note(2), note(6), 0.5, 0.42, 6);
          ping(hand, at + 0.34, note(5), 0.1, { ring: 2.4 });
          ping(hand, at + 0.46, note(6), 0.08, { ring: 2.6 });
          phrase += 2;
          if (withMusic) answer(at + 0.3, 3, pulse);
          break;
        case 'loss':
          // Three falling notes that sag, and the hum loses its strength for a moment
          [5, 3, 1].forEach((i, n) =>
            ping(hand, at + n * 0.2, note(i), 0.15 - n * 0.015, { ring: 1.7, rise: 0.012, sag: -1, strike: 0.25 })
          );
          breath(hand, at, note(4), note(0), 0.9, 0.3, 7);
          if (withMusic) {
            dropHum(at, 0.35);
            nextHum = at + 1.6;
          }
          break;
        case 'evolve':
          // The electrodes wake one after the other, up through three octaves
          [0, 2, 3, 4, 5, 6, 8].forEach((i, n) =>
            ping(electrodes[n % 2].out, at + n * 0.085, note(i), 0.105 - n * 0.006, { ring: 2.8 })
          );
          breath(hand, at, note(3), note(8), 1.1, 0.16, 10);
          if (withMusic) playHum(at, pulse, 0.9, 1.35);
          break;
        case 'hit':
          // Two dry clicks in the wire
          breath(hand, at, note(6), note(6), 0.06, 0.85, 5);
          breath(hand, at + 0.075, note(8), note(8), 0.05, 0.6, 6);
          ping(hand, at, note(3), 0.16, { ring: 0.45, strike: 0.9 });
          break;
        case 'yeast':
          // A quick bubbling train between neighbours in the chord
          [3, 4, 3, 4, 5].forEach((i, n) => {
            const last = n === 4;
            const ring = last ? 1.3 : 0.3;
            ping(hand, at + n * 0.062, note(i), last ? 0.12 : 0.085, { ring, from: -3, slide: 0.045, strike: 0.15 });
          });
          break;
        case 'endTurn':
          // The turns are the harmony: the old chord leaves, the next one breathes in
          chordStep++;
          phrase = 0;
          ping(hand, at, note(0), 0.13, { ring: 2.8, rise: 0.02, strike: 0.12 });
          ping(hand, at + 0.05, note(2), 0.08, { ring: 2.4, rise: 0.03, strike: 0.12 });
          ping(hand, at + 0.1, note(4), 0.1, { ring: 2.4, rise: 0.04, strike: 0.12 });
          breath(hand, at, note(2), note(3), 0.8, 0.22, 8);
          if (withMusic) {
            dropHum(at, 0.7);
            playHum(at, pulse, 1.6);
          }
          break;
        case 'win':
          // Home chord, every electrode in step, and the hum opens wide
          chordStep = 0;
          dropHum(at, 0.4);
          playHum(at, { ...pulse, growth: 1, tension: 0, dry: 0 }, 1.2, 2.2);
          [0, 2, 3, 4, 5, 6, 7, 8].forEach((i, n) =>
            ping(electrodes[n % 4].out, at + n * 0.16, note(i), 0.13 - n * 0.006, { ring: 3.6 })
          );
          [3, 5, 6].forEach((i) => ping(hand, at + 1.5, note(i), 0.09, { ring: 4.5, rise: 0.02 }));
          break;
        case 'lose':
          // The spikes come slower and lower until the line is flat
          chordStep = 0;
          dropHum(at, 1.2);
          [6, 5, 3, 2, 0].forEach((i, n) =>
            ping(hand, at + n * 0.36 + n * n * 0.05, note(i), 0.16 - n * 0.012, {
              ring: 2.2 + n * 0.3,
              rise: 0.012,
              sag: n === 4 ? -2 : -0.4,
              strike: 0.25,
            })
          );
          breath(hand, at, note(4), note(0), 2, 0.2, 9);
          break;
      }
    },

    hush(at) {
      dropHum(at, 0.6);
      nextHum = at + 0.6;
    },
  };
}

/** Reads the board the way an electrode would. `landShare`: own land / land needed to win. */
export function getColonyPulse(state: GameState, landShare: number): ColonyPulse {
  const touching = countColonyHexesTouchingEnemy(state.hexes, 'player');
  const { turnsLeft } = getMoistureForecast(state, 'player');
  return {
    mold: state.playerMold,
    growth: Math.min(1, Math.max(0, landShare)),
    tension: Math.min(1, touching / 6),
    dry: state.isDrought ? 1 : turnsLeft <= 3 ? 0.5 : 0,
  };
}

/** Before the match there is only a spore on a dish: one electrode, in the chosen mold's scale. */
export function getSetupPulse(mold: MoldId): ColonyPulse {
  return { mold, growth: 0.1, tension: 0, dry: 0 };
}
