/**
 * The colony body.
 *
 * Both molds are drawn as ONE continuous mat instead of per-hex tints: round patches of mold are
 * scattered on a world-anchored grid, kept wherever a signed "how deep inside the colony am I"
 * field is positive, and drawn as unions (dark ground line, pale rim, body, texture). Patches that
 * fall just outside the mat stay alone and become the loose satellite dots around the margin.
 *
 * Everything is deterministic in world space, so any rectangle can be redrawn on its own and match
 * its surroundings pixel for pixel.
 */
import {
  CONFIG,
  ColonyId,
  HEX_DIRECTIONS,
  HexTile,
  MoldId,
  TerrainType,
  TraitId,
} from './rules';
import { SQRT3, UNIT_CORNERS, axialToPixel, createFeatureRng, hashHexSeed } from './drawTerrain';

const SIZE = CONFIG.hexSize;
const APOTHEM = (SIZE * SQRT3) / 2;
const TAU = Math.PI * 2;

/** How much further Invasive Hyphae pushes the front into enemy hexes. */
export const INVADE_PUSH = 2.2;

export interface MoldSkin {
  /** Dark ground line that seats the mat on any terrain. */
  outline: string;
  /** Pale edge of the mat and of every satellite dot. */
  rim: string;
  body: string;
  /** Young growth just inside the rim. */
  young: string;
  deep: string;
  light: string;
  accent: string;
  /** "r, g, b" of the pale rim for soft glows. */
  glowRgb: string;
}

export const MOLD_SKINS: Record<MoldId, MoldSkin> = {
  penicillium: {
    outline: '#052b2e',
    rim: '#e6fff4',
    body: '#21ab9b',
    young: '#76d9c4',
    deep: '#0a7175',
    light: '#7cf0da',
    accent: '#f6a723',
    glowRgb: '150, 255, 232',
  },
  neurospora: {
    outline: '#431302',
    rim: '#ffe4bf',
    body: '#e0631b',
    young: '#f59a52',
    deep: '#a83407',
    light: '#ffb167',
    accent: '#ffd9a0',
    glowRgb: '255, 176, 104',
  },
  fusarium: {
    outline: '#27062f',
    rim: '#ffd6ef',
    body: '#a53193',
    young: '#cf68b4',
    deep: '#5f1667',
    light: '#f58ad0',
    accent: '#ffc2e6',
    glowRgb: '246, 140, 212',
  },
  aspergillus: {
    outline: '#0b080a',
    rim: '#f1cb76',
    body: '#2f2724',
    young: '#6a5236',
    deep: '#18151c',
    light: '#6b553a',
    accent: '#f2b632',
    glowRgb: '246, 198, 92',
  },
  rhizopus: {
    outline: '#14233a',
    rim: '#ffffff',
    body: '#a3b5c5',
    young: '#c9d8e4',
    deep: '#6d849c',
    light: '#eef5fa',
    accent: '#161c28',
    glowRgb: '206, 230, 250',
  },
  cladosporium: {
    outline: '#080618',
    rim: '#c3baff',
    body: '#342d70',
    young: '#6f63c9',
    deep: '#191540',
    light: '#8d80f2',
    accent: '#d9d3ff',
    glowRgb: '152, 138, 255',
  },
};

const RIVAL_SHADE: Record<MoldId, number> = {
  penicillium: 0.2,
  neurospora: 0.18,
  fusarium: 0.16,
  aspergillus: 0.05,
  rhizopus: 0.12,
  cladosporium: 0.08,
};

// ---------------------------------------------------------------------------------------------
// Noise + hashing
// ---------------------------------------------------------------------------------------------

function hash2(ix: number, iy: number, salt: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, salt: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, salt);
  const b = hash2(ix + 1, iy, salt);
  const c = hash2(ix, iy + 1, salt);
  const d = hash2(ix + 1, iy + 1, salt);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Large lobes with a little finer bite on top, about -1..1. */
function lobeNoise(x: number, y: number): number {
  const n = valueNoise(x / 43, y / 43, 17) * 0.76 + valueNoise(x / 16, y / 16, 29) * 0.24;
  return Math.max(-1, Math.min(1, (n - 0.5) * 3.1));
}

// ---------------------------------------------------------------------------------------------
// Colony field
// ---------------------------------------------------------------------------------------------

const enum Cell {
  Blocked = 0,
  Free = 1,
  Player = 2,
  Rival = 3,
}

export interface ColonyGrid {
  span: number;
  cells: Uint8Array;
}

const EDGE_NX = HEX_DIRECTIONS.map((_, i) => (UNIT_CORNERS[i].x + UNIT_CORNERS[(i + 1) % 6].x) / SQRT3);
const EDGE_NY = HEX_DIRECTIONS.map((_, i) => (UNIT_CORNERS[i].y + UNIT_CORNERS[(i + 1) % 6].y) / SQRT3);

export function buildColonyGrid(hexes: Map<string, HexTile>): ColonyGrid {
  let max = 0;
  for (const h of hexes.values()) {
    max = Math.max(max, Math.abs(h.q), Math.abs(h.r));
  }
  const span = max * 2 + 5;
  const off = max + 2;
  const cells = new Uint8Array(span * span);
  for (const h of hexes.values()) {
    let v: Cell = Cell.Free;
    // Mold never creeps over crust, toast, the open counter or the edge of the board
    if (h.terrain === 'counter') v = Cell.Blocked;
    else if (h.owner === 'player') v = Cell.Player;
    else if (h.owner === 'rival') v = Cell.Rival;
    else if (h.terrain === 'crust' || h.terrain === 'burnt_lands' || h.terrain === 'morsel') {
      v = Cell.Blocked;
    }
    cells[(h.r + off) * span + h.q + off] = v;
  }
  return { span, cells };
}

/** Signed depth inside a colony (world px). Returns -99 where the colony must never draw. */
export type DepthField = (x: number, y: number) => number;

export function colonyDepthField(
  grid: ColonyGrid,
  colony: ColonyId,
  enemyPush: number
): DepthField {
  const { span, cells } = grid;
  const off = (span - 1) / 2;
  const own = colony === 'player' ? Cell.Player : Cell.Rival;
  const enemy = colony === 'player' ? Cell.Rival : Cell.Player;
  const side = colony === 'player' ? 1 : -1;
  const at = (q: number, r: number) => {
    const c = q + off;
    const w = r + off;
    return c < 0 || w < 0 || c >= span || w >= span ? Cell.Blocked : cells[w * span + c];
  };

  return (x, y) => {
    const fq = ((SQRT3 / 3) * x - y / 3) / SIZE;
    const fr = ((2 / 3) * y) / SIZE;
    let q = Math.round(fq);
    let r = Math.round(fr);
    const s = Math.round(-fq - fr);
    const dq = Math.abs(q - fq);
    const dr = Math.abs(r - fr);
    const ds = Math.abs(s + fq + fr);
    if (dq > dr && dq > ds) q = -r - s;
    else if (dr > ds) r = -q - s;

    const v = at(q, r);
    if (v === Cell.Blocked) return -99;
    const lx = x - SIZE * SQRT3 * (q + r / 2);
    const ly = y - SIZE * 1.5 * r;
    let noise = 2;
    let depth = v === own ? 60 : -99;

    for (let i = 0; i < 6; i++) {
      const dir = HEX_DIRECTIONS[i];
      const n = at(q + dir.q, r + dir.r);
      if (v === own ? n === own : n !== own) continue;
      const along = Math.max(0, Math.abs(lx * EDGE_NY[i] - ly * EDGE_NX[i]) - SIZE / 2);
      const across = APOTHEM - (lx * EDGE_NX[i] + ly * EDGE_NY[i]);
      const dist = Math.hypot(across, along);
      if (noise === 2) noise = lobeNoise(x, y);
      if (v === own) {
        const push =
          n === enemy
            ? side * noise * 6.5 - 2.6 + enemyPush
            : n === Cell.Free
              ? noise * 15 - 2.5
              : -3.5 - Math.max(0, noise * 8);
        depth = Math.min(depth, dist + push);
      } else {
        const push = v === enemy ? side * noise * 6.5 - 2.6 + enemyPush : noise * 15 - 2.5;
        depth = Math.max(depth, push - dist);
      }
    }
    return depth;
  };
}

/**
 * Remembers depth on a world-anchored 3px lattice. The texture passes ask for the same places many
 * times, and nobody can see a 1.5px error in where a hair starts.
 */
function memoDepth(depth: DepthField, rect: WorldRect): DepthField {
  const cell = 3;
  const x0 = Math.floor(rect.minX / cell) - 4;
  const y0 = Math.floor(rect.minY / cell) - 4;
  const w = Math.ceil(rect.maxX / cell) + 5 - x0;
  const h = Math.ceil(rect.maxY / cell) + 5 - y0;
  const memo = new Float32Array(w * h).fill(1000);
  return (x, y) => {
    const ix = Math.floor(x / cell) - x0;
    const iy = Math.floor(y / cell) - y0;
    if (ix < 0 || iy < 0 || ix >= w || iy >= h) return depth(x, y);
    const i = iy * w + ix;
    if (memo[i] === 1000) memo[i] = depth((ix + x0 + 0.5) * cell, (iy + y0 + 0.5) * cell);
    return memo[i];
  };
}

// ---------------------------------------------------------------------------------------------
// Mat construction
// ---------------------------------------------------------------------------------------------

export interface WorldRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface Mat {
  /** Flat [x, y, r] triples. */
  body: number[];
  margin: number[];
  loose: number[];
}

/** Visits a jittered, world-anchored grid inside a rect. */
function eachPoint(
  rect: WorldRect,
  gap: number,
  jitter: number,
  salt: number,
  visit: (x: number, y: number, rnd: number, ix: number, iy: number) => void
): void {
  const x0 = Math.floor(rect.minX / gap) - 1;
  const x1 = Math.ceil(rect.maxX / gap) + 1;
  const y0 = Math.floor(rect.minY / gap) - 1;
  const y1 = Math.ceil(rect.maxY / gap) + 1;
  for (let iy = y0; iy <= y1; iy++) {
    for (let ix = x0; ix <= x1; ix++) {
      const a = hash2(ix, iy, salt);
      const b = hash2(ix, iy, salt + 1);
      const x = (ix + (iy & 1) * 0.5 + (a - 0.5) * jitter) * gap;
      const y = (iy + (b - 0.5) * jitter) * gap;
      visit(x, y, hash2(ix, iy, salt + 2), ix, iy);
    }
  }
}

function buildMat(rect: WorldRect, depth: DepthField, spores: number): Mat {
  const body: number[] = [];
  const margin: number[] = [];
  const loose: number[] = [];

  eachPoint(rect, 9, 0.7, 101, (x, y, rnd, ix, iy) => {
    const d = depth(x, y);
    if (d < -3) return;
    if (d > 20) {
      if ((ix & 1) === 0 && (iy & 1) === 0) body.push(x, y, 14.5 + rnd * 3);
      return;
    }
    if (d < 0.5) {
      if (rnd > 0.55) margin.push(x, y, 2.2 + (rnd - 0.55) * 4);
      return;
    }
    const r = Math.min(d + 2.6, 6.8 + rnd * 4.2);
    (d < 13 ? margin : body).push(x, y, r);
  });

  // Loose satellites: patches that have not merged yet, gathered in a few places, not an even halo
  eachPoint(rect, 13, 0.85, 211, (x, y, rnd) => {
    const d = depth(x, y);
    if (d < -25 || d > -5.5) return;
    const patch = valueNoise(x / 46, y / 46, 53);
    if (rnd > (patch - 0.3) * 2.4 * spores) return;
    const fade = 1 + (d + 5) / 27;
    const big = hash2(Math.round(x), Math.round(y), 7);
    const r = Math.min(-d - 2.6, (1.3 + big * big * 6) * (0.45 + 0.55 * fade));
    if (r > 0.9) loose.push(x, y, r);
  });

  return { body, margin, loose };
}

/**
 * Over the bare counter there is nothing to eat, so the mold only stretches across it: a knot in
 * the hex and a knobbly strand to every owned neighbour, in the same rim-and-body language.
 */
function pushCounterStrands(margin: number[], hex: HexTile, hexes: Map<string, HexTile>): void {
  const c = axialToPixel(hex.q, hex.r, SIZE);
  const kx = c.x + (hash2(hex.q, hex.r, 611) - 0.5) * 18;
  const ky = c.y + (hash2(hex.q, hex.r, 612) - 0.5) * 18;
  margin.push(kx, ky, 8 + hash2(hex.q, hex.r, 613) * 3);
  for (let k = 0; k < 3; k++) {
    const a = hash2(hex.q, hex.r, 620 + k) * TAU;
    const d = 9 + hash2(hex.q, hex.r, 630 + k) * 18;
    margin.push(kx + Math.cos(a) * d, ky + Math.sin(a) * d, 2 + hash2(hex.q, hex.r, 640 + k) * 3.4);
  }
  for (let i = 0; i < 6; i++) {
    const dir = HEX_DIRECTIONS[i];
    const n = hexes.get(`${hex.q + dir.q},${hex.r + dir.r}`);
    if (!n || n.owner !== hex.owner) continue;
    // Meet the neighbour at a point both hexes agree on
    const lowFirst = hex.q < n.q || (hex.q === n.q && hex.r < n.r);
    const a = lowFirst ? hex : n;
    const b = lowFirst ? n : hex;
    const slide = (hash2(a.q * 31 + b.q, a.r * 31 + b.r, 650) - 0.5) * SIZE * 0.5 * (lowFirst ? 1 : -1);
    const into = n.terrain === 'counter' ? 0 : 12;
    const ex = c.x + EDGE_NX[i] * (APOTHEM + into) - EDGE_NY[i] * slide;
    const ey = c.y + EDGE_NY[i] * (APOTHEM + into) + EDGE_NX[i] * slide;
    const steps = Math.ceil(Math.hypot(ex - kx, ey - ky) / 3.4);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = kx + (ex - kx) * t;
      const y = ky + (ey - ky) * t;
      const w = valueNoise(x / 8, y / 8, 661);
      margin.push(x + (w - 0.5) * 7, y + (valueNoise(x / 9, y / 9, 662) - 0.5) * 7, 2.7 + w * 3);
    }
  }
}

/** Fills the union of many discs in small batches (one giant path is slow on mobile GPUs). */
function fillDiscs(
  ctx: CanvasRenderingContext2D,
  list: readonly number[],
  grow: number
): void {
  const step = 3 * 48;
  for (let s = 0; s < list.length; s += step) {
    const end = Math.min(list.length, s + step);
    ctx.beginPath();
    for (let i = s; i < end; i += 3) {
      const r = list[i + 2] + grow;
      if (r < 0.4) continue;
      ctx.moveTo(list[i] + r, list[i + 1]);
      ctx.arc(list[i], list[i + 1], r, 0, TAU);
    }
    ctx.fill();
  }
}

function strokeFuzz(
  ctx: CanvasRenderingContext2D,
  list: readonly number[],
  length: number,
  perDisc: number
): void {
  const step = 3 * 60;
  for (let s = 0; s < list.length; s += step) {
    const end = Math.min(list.length, s + step);
    ctx.beginPath();
    for (let i = s; i < end; i += 3) {
      const x = list[i];
      const y = list[i + 1];
      const r = list[i + 2];
      const a0 = hash2(Math.round(x * 3), Math.round(y * 3), 71) * TAU;
      for (let k = 0; k < perDisc; k++) {
        const a = a0 + (k / perDisc) * TAU;
        const c = Math.cos(a);
        const n = Math.sin(a);
        ctx.moveTo(x + c * r * 0.6, y + n * r * 0.6);
        ctx.lineTo(x + c * (r + length), y + n * (r + length));
      }
    }
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------------------------
// Per-mold surface: one shared language of round patches, one formation per mold
// ---------------------------------------------------------------------------------------------

function softSprite(color: string): HTMLCanvasElement {
  const cached = softSprites.get(color);
  if (cached && cached.width > 0) return cached;
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  // On the CPU like the bake that stamps it, so no stamp has to be read back from the GPU
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g) {
    // A tinted disc whose alpha falls off smoothly; built from the solid colour + a mask
    g.fillStyle = color;
    g.fillRect(0, 0, 48, 48);
    const m = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    m.addColorStop(0, 'rgba(0,0,0,1)');
    m.addColorStop(0.55, 'rgba(0,0,0,0.62)');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = m;
    g.fillRect(0, 0, 48, 48);
  }
  softSprites.set(color, c);
  return c;
}
const softSprites = new Map<string, HTMLCanvasElement>();

function stampSoft(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  r: number,
  alpha: number
): void {
  ctx.globalAlpha = alpha;
  ctx.drawImage(softSprite(color), x - r, y - r, r * 2, r * 2);
}

function discList(
  rect: WorldRect,
  depth: DepthField,
  gap: number,
  salt: number,
  minDepth: number,
  keep: number,
  rMin: number,
  rVar: number
): number[] {
  const out: number[] = [];
  eachPoint(rect, gap, 0.75, salt, (x, y, rnd) => {
    if (rnd > keep) return;
    const d = depth(x, y);
    const r = rMin + (rnd / keep) * rVar;
    if (d < minDepth + r) return;
    out.push(x, y, r);
  });
  return out;
}

/** Broad tone changes shared by every mold: older and deeper inside, younger toward the margin. */
function paintTone(
  ctx: CanvasRenderingContext2D,
  rect: WorldRect,
  depth: DepthField,
  skin: MoldSkin,
  strength: number
): void {
  eachPoint(rect, 26, 0.8, 307, (x, y, rnd) => {
    const d = depth(x, y);
    if (d < 9) return;
    if (rnd < 0.5) stampSoft(ctx, skin.deep, x, y, Math.min(30, d + 12), 0.5 * strength);
    else if (rnd > 0.72) stampSoft(ctx, skin.light, x, y, Math.min(22, d + 6), 0.3 * strength);
  });
  ctx.globalAlpha = 1;
}

function paintSurface(
  ctx: CanvasRenderingContext2D,
  mold: MoldId,
  skin: MoldSkin,
  rect: WorldRect,
  depth: DepthField
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mold === 'penicillium') {
    // Flat, fuzzy powder: broad pale margin, soft blotches, fine dust
    paintTone(ctx, rect, depth, skin, 1);
    ctx.fillStyle = skin.deep;
    ctx.globalAlpha = 0.5;
    fillDiscs(ctx, discList(rect, depth, 8.5, 401, 3, 0.75, 0.6, 1.5), 0);
    ctx.fillStyle = skin.light;
    ctx.globalAlpha = 0.75;
    fillDiscs(ctx, discList(rect, depth, 7, 411, 2, 0.7, 0.5, 1.1), 0);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = skin.rim;
    fillDiscs(ctx, discList(rect, depth, 19, 421, 4, 0.6, 0.5, 0.8), 0);
  } else if (mold === 'aspergillus') {
    // Many round colonies that ran into each other, each still showing its own rings
    paintTone(ctx, rect, depth, skin, 0.7);
    const discs = discList(rect, depth, 19, 431, 0, 0.85, 5.5, 6);
    ctx.fillStyle = skin.outline;
    ctx.globalAlpha = 0.75;
    fillDiscs(ctx, discs, 1.6);
    ctx.fillStyle = '#473a2e';
    ctx.globalAlpha = 1;
    fillDiscs(ctx, discs, 0);
    ctx.fillStyle = '#221c1f';
    fillDiscs(ctx, discs, -2);
    ctx.fillStyle = skin.light;
    ctx.globalAlpha = 0.9;
    fillDiscs(ctx, discs.map((v, i) => (i % 3 === 2 ? Math.max(1.2, v * 0.34) : v)), 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = skin.accent;
    fillDiscs(ctx, discList(rect, depth, 14, 441, 2, 0.5, 0.7, 1.1), 0);
  } else if (mold === 'cladosporium') {
    // Wet beads packed side by side
    const beads = discList(rect, depth, 9.6, 451, -1, 0.94, 2.9, 2.4);
    ctx.fillStyle = skin.deep;
    fillDiscs(ctx, beads, 1.1);
    ctx.fillStyle = '#4a40a0';
    fillDiscs(ctx, beads, 0);
    ctx.fillStyle = '#6a5fd0';
    fillDiscs(ctx, shifted(beads, -0.7, -0.8, 0.62), 0);
    ctx.fillStyle = skin.accent;
    ctx.globalAlpha = 0.85;
    fillDiscs(ctx, shifted(beads, -1.3, -1.5, 0.2), 0);
    ctx.globalAlpha = 1;
  } else if (mold === 'rhizopus') {
    paintTone(ctx, rect, depth, skin, 0.9);
    paintSilkWeb(ctx, rect, depth, skin);
  } else {
    paintTone(ctx, rect, depth, skin, mold === 'fusarium' ? 1.1 : 0.8);
    paintFuzz(ctx, mold, skin, rect, depth);
  }
  ctx.globalAlpha = 1;
}

function shifted(list: readonly number[], dx: number, dy: number, scale: number): number[] {
  const out = new Array<number>(list.length);
  for (let i = 0; i < list.length; i += 3) {
    out[i] = list[i] + dx;
    out[i + 1] = list[i + 1] + dy;
    out[i + 2] = list[i + 2] * scale;
  }
  return out;
}

/** Rhizopus: a silky web, long soft threads over a pale film, dusted with tiny dark spore heads. */
function paintSilkWeb(
  ctx: CanvasRenderingContext2D,
  rect: WorldRect,
  depth: DepthField,
  skin: MoldSkin
): void {
  const web = (gap: number, salt: number, reach: number, keep: number): number[] => {
    const node = (ix: number, iy: number) => ({
      x: (ix + (iy & 1) * 0.5 + (hash2(ix, iy, salt) - 0.5) * 0.8) * gap,
      y: (iy + (hash2(ix, iy, salt + 1) - 0.5) * 0.8) * gap,
    });
    const segs: number[] = [];
    const x0 = Math.floor(rect.minX / gap) - reach;
    const x1 = Math.ceil(rect.maxX / gap) + reach;
    const y0 = Math.floor(rect.minY / gap) - reach;
    const y1 = Math.ceil(rect.maxY / gap) + reach;
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const a = node(ix, iy);
        if (depth(a.x, a.y) < 3) continue;
        for (let k = 0; k < 3; k++) {
          const h = hash2(ix, iy, salt + 10 + k);
          if (h > keep) continue;
          const b = node(ix + (k === 0 ? reach : k === 1 ? 1 : -1), iy + (k === 0 ? 1 : reach));
          if (depth(b.x, b.y) < 3 || depth((a.x + b.x) / 2, (a.y + b.y) / 2) < 5) continue;
          const bend = (h / keep - 0.5) * 0.42;
          segs.push(
            a.x,
            a.y,
            (a.x + b.x) / 2 - (b.y - a.y) * bend,
            (a.y + b.y) / 2 + (b.x - a.x) * bend,
            b.x,
            b.y
          );
        }
      }
    }
    return segs;
  };
  const trace = (segs: number[], oy: number) => {
    for (let s = 0; s < segs.length; s += 6 * 50) {
      ctx.beginPath();
      for (let i = s; i < Math.min(segs.length, s + 6 * 50); i += 6) {
        ctx.moveTo(segs[i], segs[i + 1] + oy);
        ctx.quadraticCurveTo(segs[i + 2], segs[i + 3] + oy, segs[i + 4], segs[i + 5] + oy);
      }
      ctx.stroke();
    }
  };
  const fine = web(9, 501, 2, 0.5);
  const long = web(22, 531, 2, 0.66);
  ctx.strokeStyle = skin.light;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 0.8;
  trace(fine, 0);
  ctx.strokeStyle = '#3c5168';
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 2.6;
  trace(long, 1.3);
  ctx.strokeStyle = '#f6fafd';
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.5;
  trace(long, 0);

  // Dots gather in drifts, like real pin heads
  const dots: number[] = [];
  eachPoint(rect, 8, 0.95, 561, (x, y, rnd) => {
    if (rnd > (valueNoise(x / 34, y / 34, 563) - 0.28) * 0.85 || depth(x, y) < 5) return;
    dots.push(x, y, 0.9 + hash2(Math.round(x * 2), Math.round(y * 2), 5) * 1.1);
  });
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = skin.accent;
  fillDiscs(ctx, dots, 0);
  ctx.globalAlpha = 1;
}

/** Orange and purple molds: a short velvet nap that lies in slow swirls. Purple also bushes up. */
function paintFuzz(
  ctx: CanvasRenderingContext2D,
  mold: MoldId,
  skin: MoldSkin,
  rect: WorldRect,
  depth: DepthField
): void {
  const purple = mold === 'fusarium';
  const trace = (list: number[], dx: number, dy: number) => {
    for (let s = 0; s < list.length; s += 4 * 90) {
      ctx.beginPath();
      for (let i = s; i < Math.min(list.length, s + 4 * 90); i += 4) {
        ctx.moveTo(list[i] + dx, list[i + 1] + dy);
        ctx.lineTo(list[i + 2] + dx, list[i + 3] + dy);
      }
      ctx.stroke();
    }
  };

  const nap: number[] = [];
  const tips: number[] = [];
  eachPoint(rect, purple ? 6.6 : 5.8, 1, 541, (x, y, rnd) => {
    if (depth(x, y) < 4) return;
    const a = valueNoise(x / 85, y / 85, 77) * TAU * 2 + (rnd - 0.5) * 1.1;
    const len = 2.6 + rnd * 2.4;
    const ex = x + Math.cos(a) * len;
    const ey = y + Math.sin(a) * len;
    nap.push(x, y, ex, ey);
    if (rnd > 0.62) tips.push(x + (ex - x) * 0.45, y + (ey - y) * 0.45, ex, ey);
  });
  ctx.strokeStyle = skin.deep;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 1.5;
  trace(nap, 0.7, 0.9);
  ctx.strokeStyle = skin.young;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.2;
  trace(nap, 0, 0);
  ctx.strokeStyle = skin.rim;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.1;
  trace(tips, 0, 0);

  if (purple) {
    // Low velvet bushes: a dark heart with short hairs leaning out of it
    const bushes = discList(rect, depth, 27, 571, 1, 0.66, 5, 6);
    const hairs: number[] = [];
    for (let i = 0; i < bushes.length; i += 3) {
      const [x, y, r] = [bushes[i], bushes[i + 1], bushes[i + 2]];
      const n = Math.round(r * 2.4);
      const a0 = hash2(Math.round(x), Math.round(y), 9) * TAU;
      for (let k = 0; k < n; k++) {
        const a = a0 + (k / n) * TAU;
        hairs.push(
          x + Math.cos(a) * r * 0.6,
          y + Math.sin(a) * r * 0.6,
          x + Math.cos(a + 0.3) * (r + 2.6),
          y + Math.sin(a + 0.3) * (r + 2.6)
        );
      }
    }
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = skin.deep;
    fillDiscs(ctx, bushes, 0.5);
    ctx.strokeStyle = skin.light;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.2;
    trace(hairs, 0, 0);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// Food showing through the mat, and evolution growing in it
// ---------------------------------------------------------------------------------------------

interface FoodSpot {
  x: number;
  y: number;
  r: number;
  rnd: number;
}

/** The one neighbour on the same food this hex shares its opening with, if both pick each other. */
function windowPartner(hex: HexTile, hexes: Map<string, HexTile>): HexTile | null {
  const pick = (h: HexTile): HexTile | null => {
    let best: HexTile | null = null;
    let bestScore = 2;
    for (const dir of HEX_DIRECTIONS) {
      const n = hexes.get(`${h.q + dir.q},${h.r + dir.r}`);
      if (!n || n.owner !== hex.owner || n.terrain !== hex.terrain || isBuilt(n)) continue;
      const score = hash2(h.q + n.q, h.r + n.r, 4031 + Math.abs(h.q - n.q) * 3 + Math.abs(h.r - n.r));
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  };
  const mate = pick(hex);
  return mate && pick(mate)?.key === hex.key ? mate : null;
}

/** Where a hex's food shows. Drifts well away from the centre and varies a lot in size. */
function foodSpot(hex: HexTile, mate: HexTile | null): FoodSpot {
  const c = axialToPixel(hex.q, hex.r, SIZE);
  const rng = createFeatureRng(hashHexSeed(hex, 4021));
  const a = rng() * TAU;
  const d = SIZE * 0.46 * Math.sqrt(rng());
  const big = rng();
  const s = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, r: 5 + big * big * 8, rnd: rng() };
  if (mate) {
    // Both openings lean toward the shared edge and run together
    const m = axialToPixel(mate.q, mate.r, SIZE);
    const pull = 0.24 + big * 0.12;
    s.x = c.x + (m.x - c.x) * pull + (s.x - c.x) * 0.45;
    s.y = c.y + (m.y - c.y) * pull + (s.y - c.y) * 0.45;
    s.r = 6.5 + big * 4.5;
  }
  return s;
}

const isBuilt = (h: HexTile) => h.isCapital || h.district !== null;

/**
 * Collects the openings that keep the food under the mat readable. Neighbours on the same food
 * often share one long opening, so a jam pool reads as a pool and not as a row of dots.
 */
function pushFoodWindows(
  hole: number[],
  spots: FoodSpot[],
  hex: HexTile,
  hexes: Map<string, HexTile>,
  depth: DepthField
): void {
  const c = axialToPixel(hex.q, hex.r, SIZE);
  const rng = createFeatureRng(hashHexSeed(hex, 4022));
  if (isBuilt(hex)) {
    // Buildings stand on eaten bread, with the mat closing in around them
    hole.push(c.x, c.y + 3, 15);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rng() * 0.5;
      const dist = 13 + rng() * 5;
      hole.push(c.x + Math.cos(a) * dist, c.y + 4 + Math.sin(a) * dist * 0.86, 5 + rng() * 5);
    }
    return;
  }
  const mate = windowPartner(hex, hexes);
  const s = foodSpot(hex, mate);
  if (depth(s.x, s.y) < s.r + 5) {
    // Too close to the margin: slide back toward the middle of the hex
    s.x = c.x + (s.x - c.x) * 0.25;
    s.y = c.y + (s.y - c.y) * 0.25;
    s.r = Math.min(s.r, 7);
    if (depth(s.x, s.y) < s.r + 5) return;
  }
  const lean = rng() * TAU;
  hole.push(s.x, s.y, s.r);
  if (!mate) {
    hole.push(s.x + Math.cos(lean) * s.r, s.y + Math.sin(lean) * s.r, s.r * 0.72);
    hole.push(s.x - Math.cos(lean + 0.7) * s.r, s.y - Math.sin(lean + 0.7) * s.r, s.r * 0.55);
  }
  if (rng() < 0.5) {
    const d = s.r + 5 + rng() * 3;
    hole.push(s.x + Math.cos(lean + 1.9) * d, s.y + Math.sin(lean + 1.9) * d, 1.5 + rng() * 1.4);
  }
  if (!mate || s.rnd < 0.5) spots.push(s);

  if (!mate || mate.q < hex.q || (mate.q === hex.q && mate.r < hex.r)) return;
  const t = foodSpot(mate, hex);
  const steps = Math.ceil(Math.hypot(t.x - s.x, t.y - s.y) / 5);
  const px = -(t.y - s.y) / (steps * 5);
  const py = (t.x - s.x) / (steps * 5);
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    const x = s.x + (t.x - s.x) * u;
    const y = s.y + (t.y - s.y) * u;
    const n = valueNoise(x / 10, y / 10, 4035);
    const r = (s.r + (t.r - s.r) * u) * (0.8 + n * 0.55);
    if (depth(x, y) < r + 4) continue;
    hole.push(x + (n - 0.5) * 11, y + (valueNoise(x / 10, y / 10, 4037) - 0.5) * 11, r);
    if (rng() < 0.55) {
      // Uneven bays along the shore keep it from turning into a capsule
      const side = (rng() < 0.5 ? -1 : 1) * (r + rng() * 3.5);
      hole.push(x + px * side, y + py * side, 2 + rng() * 4);
    }
  }
}

function cutHoles(ctx: CanvasRenderingContext2D, hole: readonly number[], skin: MoldSkin): void {
  ctx.fillStyle = skin.young;
  fillDiscs(ctx, hole, 2.4);
  ctx.fillStyle = skin.outline;
  fillDiscs(ctx, hole, 1.2);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
  fillDiscs(ctx, hole, 0);
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * Where an enemy leech feeds the mat is dying: drained of colour and bitten through, worst on the
 * side the leech sits on.
 */
function paintDrained(
  ctx: CanvasRenderingContext2D,
  list: readonly HexTile[],
  leeched: ReadonlyMap<string, LeechWound>
): void {
  // Soft overlapping washes, so the wound spreads over several hexes without showing their borders
  ctx.globalCompositeOperation = 'source-atop';
  for (const hex of list) {
    const wound = leeched.get(hex.key);
    if (!wound) continue;
    const c = axialToPixel(hex.q, hex.r, SIZE);
    const rng = createFeatureRng(hashHexSeed(hex, 8103));
    stampSoft(ctx, '#8b8074', c.x, c.y, SIZE * 1.3, 0.64);
    for (let i = 0; i < 4; i++) {
      const x = c.x + wound.dx * 14 + (rng() - 0.5) * SIZE * 1.1;
      const y = c.y + wound.dy * 14 + (rng() - 0.5) * SIZE * 1.1;
      stampSoft(ctx, i & 1 ? '#6e655c' : '#a79b8c', x, y, SIZE * (0.4 + rng() * 0.3), 0.42);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function paintBites(
  ctx: CanvasRenderingContext2D,
  hex: HexTile,
  wound: LeechWound,
  depth: DepthField,
  skin: MoldSkin
): void {
  const c = axialToPixel(hex.q, hex.r, SIZE);
  const rng = createFeatureRng(hashHexSeed(hex, 8101));
  const bites: number[] = [];
  const side = Math.atan2(wound.dy, wound.dx);
  const all = wound.dx === 0 && wound.dy === 0;
  const count = 5 + wound.stacks * 4;
  for (let i = 0; i < count; i++) {
    const a = all ? rng() * TAU : side + (rng() - 0.5) * 2.1;
    const near = 1 - (i / count) * 0.75;
    const d = SIZE * (all ? 0.45 + rng() * 0.4 : 0.32 + near * 0.5);
    const x = c.x + Math.cos(a) * d;
    const y = c.y + Math.sin(a) * d;
    const r = 1.5 + rng() * 4 * near;
    if (depth(x, y) > r) bites.push(x, y, r);
  }
  ctx.fillStyle = skin.outline;
  fillDiscs(ctx, bites, 1.5);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  fillDiscs(ctx, bites, 0);
  ctx.globalCompositeOperation = 'source-over';
}

/** Drops shared sprites; call when the browser threw canvas memory away. */
export function resetMoldSprites(): void {
  softSprites.clear();
  driftCanvas = null;
}

const DRIFT_HALF = 1200;
let driftCanvas: HTMLCanvasElement | null = null;

/** Slow light and dark drift, 3 to 5 hexes wide. Never changes, so it is painted once and tiny. */
function getDrift(): HTMLCanvasElement {
  if (driftCanvas && driftCanvas.width > 0) return driftCanvas;
  const px = 200;
  const c = document.createElement('canvas');
  c.width = px;
  c.height = px;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g) {
    g.scale(px / (DRIFT_HALF * 2), px / (DRIFT_HALF * 2));
    g.translate(DRIFT_HALF, DRIFT_HALF);
    const all = { minX: -DRIFT_HALF, minY: -DRIFT_HALF, maxX: DRIFT_HALF, maxY: DRIFT_HALF };
    eachPoint(all, 118, 0.7, 337, (x, y, rnd) => {
      const r = 100 + rnd * 45;
      if (hash2(Math.round(x), Math.round(y), 3) < 0.52) stampSoft(g, '#160a22', x, y, r, 0.23);
      else stampSoft(g, '#ffe9c4', x, y, r, 0.16);
    });
  }
  driftCanvas = c;
  return c;
}

function paintDrift(ctx: CanvasRenderingContext2D): void {
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 1;
  ctx.drawImage(getDrift(), -DRIFT_HALF, -DRIFT_HALF, DRIFT_HALF * 2, DRIFT_HALF * 2);
  ctx.globalCompositeOperation = 'source-over';
}

/** Wears the mat thin: clearly toward the margin, in loose patches inside, never near buildings. */
function thinMat(
  ctx: CanvasRenderingContext2D,
  rect: WorldRect,
  depth: DepthField,
  dense: ReadonlyArray<{ x: number; y: number }>
): void {
  ctx.globalCompositeOperation = 'destination-out';
  eachPoint(rect, 15, 0.6, 351, (x, y) => {
    const d = depth(x, y);
    if (d < 11) return;
    if (d < 27) {
      stampSoft(ctx, '#000', x, y, 15, 0.24 * (1 - Math.abs(d - 13) / 18));
      return;
    }
    const n = valueNoise(x / 52, y / 52, 353);
    if (n < 0.5) return;
    let guard = 1;
    for (const p of dense) guard = Math.min(guard, (Math.hypot(p.x - x, p.y - y) - 34) / 40);
    if (guard > 0) stampSoft(ctx, '#000', x, y, 17, Math.min(0.2, (n - 0.5) * 0.95) * guard);
  });
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function droplet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  dark: string,
  mid: string
): void {
  disc(ctx, x + 0.6, y + 0.9, r + 0.9, 'rgba(10, 6, 8, 0.5)');
  disc(ctx, x, y, r, dark);
  disc(ctx, x - r * 0.16, y - r * 0.18, r * 0.7, mid);
  disc(ctx, x - r * 0.34, y - r * 0.38, r * 0.26, 'rgba(255, 255, 255, 0.92)');
}

function paintFood(
  ctx: CanvasRenderingContext2D,
  terrain: TerrainType,
  x: number,
  y: number,
  rnd: number,
  traits: readonly TraitId[]
): void {
  switch (terrain) {
    case 'seed_hills': {
      for (let k = 0; k < 2; k++) {
        ctx.save();
        ctx.translate(x + (k ? 4 : -3), y + (k ? 2.5 : -2));
        ctx.rotate(rnd * TAU + k * 1.1);
        ctx.fillStyle = '#4a2f0c';
        ctx.beginPath();
        ctx.ellipse(0.5, 0.8, 5, 2.9, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#e2ac48';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.2, 2.2, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'butter_plains':
      stampSoft(ctx, '#ffe88a', x, y, 10, 0.9);
      ctx.globalAlpha = 1;
      disc(ctx, x - 1.5, y - 1.5, 2.2, 'rgba(255, 253, 228, 0.95)');
      break;
    case 'jam_sea':
      droplet(ctx, x, y, 3.4 + rnd * 1.6, '#7d0f2c', '#d92e57');
      if (traits.includes('osmotolerance')) {
        // Glycerol: clear jelly swelling over the jam
        droplet(ctx, x + 6.5, y - 4, 2.6, '#c4486c', '#ffc3d4');
        droplet(ctx, x - 6, y + 5, 2, '#c4486c', '#ffc3d4');
      }
      break;
    case 'marsh':
      droplet(ctx, x, y, 3.2 + rnd * 1.4, '#134a52', '#6fc3cc');
      break;
    case 'salt_field':
      for (let k = 0; k < 2; k++) {
        ctx.save();
        ctx.translate(x + (k ? 4 : -2), y + (k ? -2 : 2));
        ctx.rotate(rnd * 2 + k);
        const w = k ? 3.2 : 4.6;
        ctx.fillStyle = '#5b7a92';
        ctx.fillRect(-w / 2 + 0.7, -w / 2 + 0.9, w, w);
        ctx.fillStyle = '#f7fcff';
        ctx.fillRect(-w / 2, -w / 2, w, w);
        ctx.restore();
      }
      break;
    case 'flour_dunes':
      stampSoft(ctx, '#fffaf0', x, y, 8, 0.85);
      ctx.globalAlpha = 1;
      break;
    case 'crumb':
      if (traits.includes('amylase_burst')) {
        // Starch turning to sugar: honey pooling in the open pores
        stampSoft(ctx, '#ffb52e', x, y, 11, 0.75);
        ctx.globalAlpha = 1;
        droplet(ctx, x, y, 2.4 + rnd * 1.5, '#b4600b', '#ffc647');
      } else {
        disc(ctx, x, y, 2.6 + rnd * 1.4, 'rgba(104, 68, 34, 0.8)');
        disc(ctx, x - 0.5, y - 0.7, 1.7 + rnd, 'rgba(66, 40, 20, 0.75)');
      }
      break;
    default:
      break;
  }
}

/** Faint shared edges between hexes of one colony, so the grid can still be counted. */
function strokeInnerGrid(
  ctx: CanvasRenderingContext2D,
  list: readonly HexTile[],
  hexes: Map<string, HexTile>
): void {
  ctx.beginPath();
  for (const hex of list) {
    const { x, y } = axialToPixel(hex.q, hex.r, SIZE);
    for (let i = 0; i < 6; i++) {
      const dir = HEX_DIRECTIONS[i];
      const n = hexes.get(`${hex.q + dir.q},${hex.r + dir.r}`);
      if (!n || n.owner !== hex.owner) continue;
      // Each shared edge once
      if (n.q > hex.q || (n.q === hex.q && n.r > hex.r)) {
        const a = UNIT_CORNERS[i];
        const b = UNIT_CORNERS[(i + 1) % 6];
        ctx.moveTo(x + a.x * SIZE, y + a.y * SIZE);
        ctx.lineTo(x + b.x * SIZE, y + b.y * SIZE);
      }
    }
  }
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(8, 8, 14, 0.26)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

// ---------------------------------------------------------------------------------------------
// Evolution: always the same mat, thickened, darkened or budding, never lines laid on top
// ---------------------------------------------------------------------------------------------

/** A knobbly root: overlapping discs along a slowly turning path. */
function pushRoot(
  out: number[],
  x: number,
  y: number,
  angle: number,
  length: number,
  r0: number,
  r1: number,
  salt: number
): { x: number; y: number } {
  let a = angle;
  let px = x;
  let py = y;
  const steps = Math.max(3, Math.round(length / 3));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const h = hash2(Math.round(x * 2) + i, Math.round(y * 2), salt);
    out.push(px, py, (r0 + (r1 - r0) * t) * (0.82 + h * 0.36));
    a += (h - 0.5) * 0.7;
    px += Math.cos(a) * 3;
    py += Math.sin(a) * 3;
  }
  return { x: px, y: py };
}

interface Edge {
  x: number;
  y: number;
  tx: number;
  ty: number;
  out: number;
  seed: number;
}

function outerEdges(
  list: readonly HexTile[],
  hexes: Map<string, HexTile>,
  want: (n: HexTile | undefined, own: ColonyId) => boolean
): Edge[] {
  const edges: Edge[] = [];
  for (const hex of list) {
    const c = axialToPixel(hex.q, hex.r, SIZE);
    for (let i = 0; i < 6; i++) {
      const dir = HEX_DIRECTIONS[i];
      const n = hexes.get(`${hex.q + dir.q},${hex.r + dir.r}`);
      if (!want(n, hex.owner as ColonyId)) continue;
      edges.push({
        x: c.x + EDGE_NX[i] * APOTHEM,
        y: c.y + EDGE_NY[i] * APOTHEM,
        tx: -EDGE_NY[i],
        ty: EDGE_NX[i],
        out: Math.atan2(EDGE_NY[i], EDGE_NX[i]),
        seed: hashHexSeed(hex, 6001 + i),
      });
    }
  }
  return edges;
}

/** Thick glossy black skin around the whole colony. */
function paintMelaninWall(ctx: CanvasRenderingContext2D, mat: Mat, skin: MoldSkin): void {
  ctx.fillStyle = '#08070c';
  fillDiscs(ctx, mat.margin, 6.6);
  ctx.fillStyle = '#4b5164';
  fillDiscs(ctx, shifted(mat.margin, -0.8, -1, 1), 4.7);
  ctx.fillStyle = '#15131b';
  fillDiscs(ctx, mat.margin, 4.2);
  ctx.fillStyle = skin.light;
  fillDiscs(ctx, mat.margin, 1.4);
}

function paintRoots(ctx: CanvasRenderingContext2D, edges: readonly Edge[], skin: MoldSkin, mode: 'invade' | 'apical'): void {
  const roots: number[] = [];
  const tips: number[] = [];
  for (const e of edges) {
    const rng = createFeatureRng(e.seed);
    const count = mode === 'invade' ? (rng() < 0.25 ? 2 : 1) : 2;
    for (let k = 0; k < count; k++) {
      const off = (rng() - 0.5) * SIZE * 0.7;
      const x = e.x + e.tx * off - Math.cos(e.out) * 5;
      const y = e.y + e.ty * off - Math.sin(e.out) * 5;
      const a = e.out + (rng() - 0.5) * 1.1;
      const invade = mode === 'invade';
      const end = pushRoot(roots, x, y, a, invade ? 24 + rng() * 12 : 12 + rng() * 6, invade ? 3.8 : 3, 1.3, 61);
      if (invade && rng() < 0.7) {
        const i = roots.length - 3 * 6;
        pushRoot(roots, roots[i], roots[i + 1], a + (rng() < 0.5 ? 0.9 : -0.9), 11, 2.2, 1, 67);
      }
      tips.push(end.x, end.y, invade ? 1.6 : 2.4);
    }
  }
  ctx.fillStyle = skin.outline;
  fillDiscs(ctx, roots, 1.1);
  fillDiscs(ctx, tips, 1.5);
  ctx.fillStyle = mode === 'invade' ? skin.deep : skin.body;
  fillDiscs(ctx, roots, 0);
  ctx.fillStyle = mode === 'invade' ? skin.light : skin.rim;
  fillDiscs(ctx, tips, 0);
}

/** Cords linking buildings to the Capital: raised ridges of the mold itself, fattest near home. */
export function cordEdges(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  capitalKey: string
): Array<{ from: HexTile; to: HexTile; load: number }> {
  const capital = hexes.get(capitalKey);
  if (!capital || capital.owner !== colony) return [];
  const parent = new Map<string, HexTile>();
  const seen = new Set([capitalKey]);
  const queue = [capital];
  for (let i = 0; i < queue.length; i++) {
    for (const dir of HEX_DIRECTIONS) {
      const n = hexes.get(`${queue[i].q + dir.q},${queue[i].r + dir.r}`);
      if (!n || n.owner !== colony || seen.has(n.key)) continue;
      seen.add(n.key);
      parent.set(n.key, queue[i]);
      queue.push(n);
    }
  }
  const load = new Map<string, { from: HexTile; to: HexTile; load: number }>();
  for (const hex of queue) {
    if (!hex.district) continue;
    let cur = hex;
    for (let from = parent.get(cur.key); from; from = parent.get(cur.key)) {
      const e = load.get(cur.key) ?? { from, to: cur, load: 0 };
      e.load++;
      load.set(cur.key, e);
      cur = from;
    }
  }
  return [...load.values()];
}

function paintCords(
  ctx: CanvasRenderingContext2D,
  cords: ReadonlyArray<{ from: HexTile; to: HexTile; load: number }>,
  skin: MoldSkin
): void {
  const discs: number[] = [];
  for (const { from, to, load } of cords) {
    const a = axialToPixel(from.q, from.r, SIZE);
    const b = axialToPixel(to.q, to.r, SIZE);
    const h = hashHexSeed(to, 1901) / 4294967296;
    const bend = (h - 0.5) * 0.45;
    const mx = (a.x + b.x) / 2 - (b.y - a.y) * bend;
    const my = (a.y + b.y) / 2 + (b.x - a.x) * bend;
    const width = Math.min(5.4, 2.8 + Math.sqrt(load) * 0.75);
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x;
      const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * my + t * t * b.y;
      const n = valueNoise(x / 7, y / 7, 83);
      discs.push(x + (n - 0.5) * 5, y + (valueNoise(x / 7, y / 7, 89) - 0.5) * 5, width * (0.6 + n * 0.75));
    }
  }
  ctx.fillStyle = 'rgba(8, 6, 10, 0.4)';
  fillDiscs(ctx, shifted(discs, 1.6, 2.2, 1), 1.4);
  ctx.fillStyle = skin.outline;
  fillDiscs(ctx, discs, 1.3);
  ctx.fillStyle = skin.young;
  fillDiscs(ctx, discs, 0);
  ctx.fillStyle = skin.rim;
  ctx.globalAlpha = 0.75;
  fillDiscs(ctx, shifted(discs, -0.8, -1, 0.36), 0);
  ctx.globalAlpha = 1;
}

/** Buds sitting just inside the rim: fruiting caps (Fairy Ring) or toxin drops (Mycotoxin). */
function paintRimBuds(
  ctx: CanvasRenderingContext2D,
  edges: readonly Edge[],
  depth: DepthField,
  skin: MoldSkin,
  kind: 'caps' | 'toxin'
): void {
  for (const e of edges) {
    const rng = createFeatureRng(e.seed + (kind === 'caps' ? 11 : 29));
    const n = kind === 'caps' ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const off = ((k + 0.5) / n - 0.5 + (rng() - 0.5) * 0.2) * SIZE * 0.9;
      let x = e.x + e.tx * off;
      let y = e.y + e.ty * off;
      // Slide inward until it sits on the mat
      for (let i = 0; i < 8 && depth(x, y) < 7; i++) {
        x -= Math.cos(e.out) * 2.5;
        y -= Math.sin(e.out) * 2.5;
      }
      if (depth(x, y) < 5) continue;
      if (kind === 'caps') {
        const r = 3.4 + rng() * 2;
        disc(ctx, x + 1.2, y + 1.8, r + 1, 'rgba(8, 6, 10, 0.5)');
        disc(ctx, x, y, r + 0.9, skin.outline);
        disc(ctx, x, y, r, skin.rim);
        disc(ctx, x, y, r * 0.62, skin.light);
        disc(ctx, x - r * 0.1, y - r * 0.1, r * 0.24, skin.deep);
      } else {
        droplet(ctx, x, y, 1.7 + rng() * 1.5, '#4b7d06', '#c8f03c');
      }
    }
  }
}

/** Hyphal Fusion: soft veins running from hex to hex, so the parts visibly feed each other. */
function paintFusion(
  ctx: CanvasRenderingContext2D,
  edges: readonly Edge[],
  skin: MoldSkin
): void {
  const veins: number[] = [];
  for (const e of edges) {
    const h = (e.seed % 1000) / 1000;
    if (h > 0.3) continue;
    // From one hex centre through the middle of the shared edge to the other centre
    const nx = Math.cos(e.out);
    const ny = Math.sin(e.out);
    const sway = (h / 0.3 - 0.5) * 26;
    for (let k = 0; k <= 18; k++) {
      const t = k / 9 - 1;
      const side = Math.sin((t + 1) * Math.PI) * sway;
      const x = e.x + nx * t * APOTHEM + e.tx * side;
      const y = e.y + ny * t * APOTHEM + e.ty * side;
      const n = valueNoise(x / 6, y / 6, 97);
      veins.push(x + (n - 0.5) * 4, y + (valueNoise(x / 6, y / 6, 98) - 0.5) * 4, 1.7 + n * 1.7);
    }
  }
  ctx.fillStyle = skin.deep;
  ctx.globalAlpha = 0.65;
  fillDiscs(ctx, veins, 1.5);
  ctx.globalAlpha = 1;
  ctx.fillStyle = skin.young;
  fillDiscs(ctx, veins, 0);
}

// ---------------------------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------------------------

export interface LeechWound {
  stacks: number;
  /** Direction the leech feeds from, or 0,0. */
  dx: number;
  dy: number;
}

export interface ColonyLook {
  mold: MoldId;
  capitalKey: string;
  traits: readonly TraitId[];
}

function paintGround(ctx: CanvasRenderingContext2D, mat: Mat): void {
  ctx.fillStyle = 'rgba(12, 8, 10, 0.34)';
  fillDiscs(ctx, shifted(mat.margin, 1.8, 2.6, 1), 2.6);
  fillDiscs(ctx, shifted(mat.loose, 1.4, 2, 1), 1.4);
}

function paintEdge(ctx: CanvasRenderingContext2D, mold: MoldId, mat: Mat, walled: boolean): void {
  const skin = MOLD_SKINS[mold];
  const fuzzy = mold === 'neurospora' || mold === 'fusarium';
  ctx.fillStyle = skin.outline;
  fillDiscs(ctx, mat.loose, 2.1);
  if (walled) paintMelaninWall(ctx, mat, skin);
  else fillDiscs(ctx, mat.margin, fuzzy ? 2.6 : 3.2);
  if (fuzzy && !walled) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = skin.rim;
    ctx.lineWidth = 1.3;
    strokeFuzz(ctx, mat.margin, 4.2, 9);
  }
  ctx.fillStyle = skin.rim;
  if (!walled) fillDiscs(ctx, mat.margin, fuzzy ? 1.3 : 2);
  fillDiscs(ctx, mat.loose, 1.1);
}

function paintMat(
  ctx: CanvasRenderingContext2D,
  mold: MoldId,
  mat: Mat,
  rect: WorldRect,
  depth: DepthField
): void {
  paintBase(ctx, mold, mat);
  paintSurface(ctx, mold, MOLD_SKINS[mold], rect, depth);
}

function paintBase(ctx: CanvasRenderingContext2D, mold: MoldId, mat: Mat): void {
  const skin = MOLD_SKINS[mold];
  ctx.fillStyle = skin.body;
  fillDiscs(ctx, mat.loose, 0);
  ctx.fillStyle = skin.young;
  fillDiscs(ctx, mat.margin, 0);
  ctx.fillStyle = skin.body;
  fillDiscs(ctx, mat.margin, -2.6);
  fillDiscs(ctx, mat.body, 0);
}

/** Depth inside a free-standing round patch, for previews. */
export function islandDepthField(cx: number, cy: number, rx: number, ry: number): DepthField {
  return (x, y) => {
    const k = Math.hypot((x - cx) / rx, (y - cy) / ry);
    return (1 - k) * Math.min(rx, ry) + lobeNoise(x, y) * 6;
  };
}

/** Draws one patch of mold from any depth field. */
export function paintPatch(
  ctx: CanvasRenderingContext2D,
  mold: MoldId,
  depth: DepthField,
  rect: WorldRect
): void {
  const mat = buildMat(rect, depth, 1.6);
  paintGround(ctx, mat);
  paintEdge(ctx, mold, mat, false);
  paintMat(ctx, mold, mat, rect, depth);
}

/** Draws the mats of both colonies that touch `rect` (world coordinates) into ctx. */
export function paintColonies(
  ctx: CanvasRenderingContext2D,
  hexes: Map<string, HexTile>,
  looks: Record<ColonyId, ColonyLook>,
  rect: WorldRect,
  leeched?: ReadonlyMap<string, LeechWound>
): void {
  const grid = buildColonyGrid(hexes);
  const reach: WorldRect = {
    minX: rect.minX - 34,
    minY: rect.minY - 34,
    maxX: rect.maxX + 34,
    maxY: rect.maxY + 34,
  };
  const sides = (['rival', 'player'] as const).map((colony) => {
    const { mold, traits } = looks[colony];
    const exact = colonyDepthField(grid, colony, traits.includes('invasive_hyphae') ? INVADE_PUSH : 0);
    const list: HexTile[] = [];
    const strands: number[] = [];
    for (const h of hexes.values()) {
      if (h.owner !== colony) continue;
      const p = axialToPixel(h.q, h.r, SIZE);
      if (
        p.x > reach.minX - SIZE &&
        p.x < reach.maxX + SIZE &&
        p.y > reach.minY - SIZE &&
        p.y < reach.maxY + SIZE
      ) {
        if (h.terrain === 'counter') pushCounterStrands(strands, h, hexes);
        else list.push(h);
      }
    }
    // Work only where this colony lives
    const area = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const h of list) {
      const p = axialToPixel(h.q, h.r, SIZE);
      area.minX = Math.min(area.minX, p.x - SIZE - 32);
      area.minY = Math.min(area.minY, p.y - SIZE - 32);
      area.maxX = Math.max(area.maxX, p.x + SIZE + 32);
      area.maxY = Math.max(area.maxY, p.y + SIZE + 32);
    }
    area.minX = Math.max(area.minX, reach.minX);
    area.minY = Math.max(area.minY, reach.minY);
    area.maxX = Math.min(area.maxX, reach.maxX);
    area.maxY = Math.min(area.maxY, reach.maxY);
    const depth = list.length ? memoDepth(exact, area) : exact;
    const mat = list.length
      ? buildMat(area, exact, traits.includes('airborne_conidia') ? 1.7 : 1)
      : { body: [], margin: [], loose: [] };
    for (const v of strands) mat.margin.push(v);
    return {
      colony,
      mold,
      traits,
      depth,
      area,
      list,
      skin: MOLD_SKINS[mold],
      mat,
    };
  });

  // Ground lines first, for both, so the front between two colonies is one dark trench
  const live = sides.filter((s) => s.list.length > 0 || s.mat.margin.length > 0);
  for (const s of live) paintGround(ctx, s.mat);
  for (const s of live) {
    paintEdge(ctx, s.mold, s.mat, s.traits.includes('melanin_wall'));
    if (s.list.length > 0) paintMat(ctx, s.mold, s.mat, s.area, s.depth);
    else paintBase(ctx, s.mold, s.mat);
    if (s.colony === 'rival') {
      // The rival always sits a step darker, so the two sides differ by value and not only by hue
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(14, 8, 26, ${RIVAL_SHADE[s.mold]})`;
      const a = s.list.length > 0 ? s.area : reach;
      ctx.fillRect(a.minX, a.minY, a.maxX - a.minX, a.maxY - a.minY);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  for (const s of live) {
    if (!s.traits.includes('hyphal_fusion')) continue;
    const inner = outerEdges(s.list, hexes, (n, own) => n?.owner === own && n.terrain !== 'counter');
    paintFusion(ctx, inner, s.skin);
  }
  for (const s of live) {
    const dense = s.list.filter(isBuilt).map((h) => axialToPixel(h.q, h.r, SIZE));
    for (const p of dense) stampSoft(ctx, s.skin.deep, p.x, p.y, 52, 0.55);
    ctx.globalAlpha = 1;
    if (s.list.length > 0) thinMat(ctx, s.area, s.depth, dense);
  }
  paintDrift(ctx);
  for (const s of live) {
    if (leeched) paintDrained(ctx, s.list, leeched);
    const hole: number[] = [];
    const foods: Array<{ terrain: TerrainType; spots: FoodSpot[] }> = [];
    for (const hex of s.list) {
      const wound = leeched?.get(hex.key);
      if (wound) paintBites(ctx, hex, wound, s.depth, s.skin);
      const spots: FoodSpot[] = [];
      pushFoodWindows(hole, spots, hex, hexes, s.depth);
      foods.push({ terrain: hex.terrain, spots });
    }
    cutHoles(ctx, hole, s.skin);
    for (const f of foods) for (const p of f.spots) paintFood(ctx, f.terrain, p.x, p.y, p.rnd, s.traits);
    strokeInnerGrid(ctx, s.list, hexes);
  }
  for (const s of live) {
    const has = (t: TraitId) => s.traits.includes(t);
    const { skin, list, depth } = s;
    const free = (n: HexTile | undefined, own: ColonyId) => n?.owner !== own && n?.terrain !== 'counter';
    if (has('rhizomorph_cords')) {
      paintCords(ctx, cordEdges(hexes, s.colony, looks[s.colony].capitalKey), skin);
    }
    const front = (n: HexTile | undefined, own: ColonyId) => !!n && n.owner !== null && n.owner !== own;
    if (has('invasive_hyphae')) paintRoots(ctx, outerEdges(list, hexes, front), skin, 'invade');
    if (has('apical_growth')) paintRoots(ctx, outerEdges(list, hexes, front), skin, 'apical');
    if (has('mycotoxin')) paintRimBuds(ctx, outerEdges(list, hexes, free), depth, skin, 'toxin');
    if (has('fairy_ring')) paintRimBuds(ctx, outerEdges(list, hexes, free), depth, skin, 'caps');
  }
}
