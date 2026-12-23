import {
  CONFIG,
  HEX_DIRECTIONS,
  HexTile,
  TerrainType,
  hexKey,
} from './rules';

export const SQRT3 = Math.sqrt(3);

// Offscreen canvas world coverage dynamically sized for CONFIG.mapRadius with generous shadow margin.
// Kept safely under 2048x2048 so mobile GPUs allocate a single hardware texture without tiling/OOM.
export const TERRAIN_WORLD_HALF = Math.ceil(
  (CONFIG.mapRadius + 2.2) * SQRT3 * CONFIG.hexSize
);
export const TERRAIN_PIXEL_SCALE = 1.05;
export const TERRAIN_CANVAS_SIZE = Math.round(
  TERRAIN_WORLD_HALF * 2 * TERRAIN_PIXEL_SCALE
);
const STRATEGIC_TERRAIN_PIXEL_SCALE = 0.52;
const STRATEGIC_TERRAIN_CANVAS_SIZE = Math.round(
  TERRAIN_WORLD_HALF * 2 * STRATEGIC_TERRAIN_PIXEL_SCALE
);

/**
 * Releases a temporary offscreen canvas's GPU/RAM backing store immediately.
 */
export function releaseCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // Ignore read-only/mock canvas environments
  }
}

/**
 * Paints a still picture on a CPU canvas. The ground and the mats are thousands of tiny shapes,
 * many under a clip: a GPU canvas redraws the whole clip shape for every one of them, and the
 * board waits for all that before it shows.
 */
export function paintOnCpu(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) paint(ctx);
  return canvas;
}

/** The same for a picture that stays and is drawn every frame: ends up on a normal canvas. */
export function bakeCanvas(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const work = paintOnCpu(width, height, paint);
  ctx.drawImage(work, 0, 0);
  releaseCanvas(work);
  return canvas;
}

// Unit pointy-top hex corners (angles -30, 30, 90, 150, 210, 270 deg)
export const UNIT_CORNERS: ReadonlyArray<{ x: number; y: number }> = Array.from(
  { length: 6 },
  (_, i) => {
    const rad = (Math.PI / 180) * (60 * i - 30);
    return { x: Math.cos(rad), y: Math.sin(rad) };
  }
);

export function axialToPixel(
  q: number,
  r: number,
  size: number = CONFIG.hexSize
): { x: number; y: number } {
  return {
    x: size * (SQRT3 * q + (SQRT3 / 2) * r),
    y: size * (1.5 * r),
  };
}

/**
 * Deterministic 32-bit hash -> PRNG for a hex or feature so textures never shimmer between frames.
 */
export function createFeatureRng(seedInt: number): () => number {
  let a = (seedInt >>> 0) || 1;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashHexSeed(hex: HexTile, salt: number = 0): number {
  const shadeBits = Math.round((hex.shade + 1) * 100000);
  let h =
    (hex.q * 374761393) ^
    (hex.r * 668265263) ^
    (shadeBits * 1442695041) ^
    (salt * 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function hashCoordPairSeed(
  q1: number,
  r1: number,
  q2: number,
  r2: number,
  salt: number
): number {
  // Canonical sort of the two axial coordinates so BOTH hexes produce the exact same seed & curve
  const aFirst = q1 < q2 || (q1 === q2 && r1 <= r2);
  const aq = aFirst ? q1 : q2;
  const ar = aFirst ? r1 : r2;
  const bq = aFirst ? q2 : q1;
  const br = aFirst ? r2 : r1;

  let h =
    Math.imul(aq + 101, 374761393) ^
    Math.imul(ar + 211, 668265263) ^
    Math.imul(bq + 307, 1442695041) ^
    Math.imul(br + 409, 2246822519) ^
    Math.imul(salt, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function computeTerrainSignature(hexes: Map<string, HexTile>): string {
  let acc = hexes.size.toString();
  let onBread = true;
  for (const hex of hexes.values()) if (hex.terrain === 'counter') onBread = false;
  for (const hex of hexes.values()) {
    // Only a Morsel lying on bread is painted differently once it was eaten
    const mark = hex.etchedFromCrust ? 'E' : onBread && hex.morselEaten ? 'M' : '';
    acc += `|${hex.key}:${hex.terrain}:${mark}:${Math.round(hex.shade * 1000)}`;
  }
  return acc;
}

export function traceHexPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const px = cx + UNIT_CORNERS[i].x * radius;
    const py = cy + UNIT_CORNERS[i].y * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Generates a deterministic wobbly curve along the shared edge between hex (q, r) and its
 * neighbor in direction edgeIdx. Seeded from BOTH sorted hex coordinates so adjacent hexes
 * trace the exact same organic boundary with zero gaps or mismatched curves.
 */
export function getSharedWobblyEdgePoints(
  q: number,
  r: number,
  edgeIdx: number,
  size: number,
  subSteps: number = 7,
  amplitude: number = 6.2,
  salt: number = 911
): Array<{ x: number; y: number }> {
  const dir = HEX_DIRECTIONS[edgeIdx];
  const nq = q + dir.q;
  const nr = r + dir.r;

  const { x: cx, y: cy } = axialToPixel(q, r, size);
  const c1 = UNIT_CORNERS[edgeIdx];
  const c2 = UNIT_CORNERS[(edgeIdx + 1) % 6];
  const p1 = { x: cx + c1.x * size, y: cy + c1.y * size };
  const p2 = { x: cx + c2.x * size, y: cy + c2.y * size };

  // Canonical orientation so both sides displace along the exact same normal & parameter t
  const reversed = q > nq || (q === nq && r > nr);
  const start = reversed ? p2 : p1;
  const end = reversed ? p1 : p2;

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const seed = hashCoordPairSeed(q, r, nq, nr, salt);
  const rng = createFeatureRng(seed);

  // Smooth multi-harmonic wave + seeded per-vertex organic jitter, tapered to 0 at shared corners
  const phase1 = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;
  const rawOffsets: number[] = [0];
  for (let s = 1; s < subSteps; s++) {
    const t = s / subSteps;
    const envelope = Math.sin(t * Math.PI);
    const wave =
      Math.sin(t * Math.PI * 2 + phase1) * 0.55 +
      Math.sin(t * Math.PI * 3.5 + phase2) * 0.3 +
      (rng() * 2 - 1) * 0.45;
    rawOffsets.push(wave * amplitude * envelope);
  }
  rawOffsets.push(0);

  // One light smoothing pass so the wobble stays natural and never jagged
  const pts: Array<{ x: number; y: number }> = [];
  for (let s = 0; s <= subSteps; s++) {
    const t = s / subSteps;
    const smoothOff =
      s === 0 || s === subSteps
        ? 0
        : rawOffsets[s - 1] * 0.22 + rawOffsets[s] * 0.56 + rawOffsets[s + 1] * 0.22;
    pts.push({
      x: start.x + dx * t + nx * smoothOff,
      y: start.y + dy * t + ny * smoothOff,
    });
  }

  if (reversed) {
    pts.reverse();
  }
  return pts;
}

/**
 * Traces a smooth curve through an open polyline of points (starts with moveTo unless continuePath=true).
 */
export function traceSmoothPolyline(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<{ x: number; y: number }>,
  ox: number = 0,
  oy: number = 0,
  continuePath: boolean = false
): void {
  if (pts.length < 2) return;
  if (!continuePath) {
    ctx.moveTo(pts[0].x + ox, pts[0].y + oy);
  }
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x + ox, pts[1].y + oy);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) * 0.5 + ox;
    const midY = (pts[i].y + pts[i + 1].y) * 0.5 + oy;
    ctx.quadraticCurveTo(pts[i].x + ox, pts[i].y + oy, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x + ox, last.y + oy);
}

/**
 * Appends a hex polygon subpath whose edges bordering different regions use the exact
 * sorted-pair wobbly curve, while edges bordering same-region hexes expand slightly outward
 * so neighboring same-terrain / same-owner hexes fuse seamlessly with zero internal seam.
 */
export function appendWobblyHexSubpath(
  ctx: CanvasRenderingContext2D,
  hex: HexTile,
  hexes: Map<string, HexTile>,
  isSameRegion: (neighbor: HexTile | undefined) => boolean,
  size: number,
  amplitude: number = 6.2,
  expandPx: number = 0,
  salt: number = 911
): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const perimeter: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < 6; i++) {
    const dir = HEX_DIRECTIONS[i];
    const nb = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
    const same = isSameRegion(nb);

    if (same) {
      // Push internal shared seam slightly into the same-type neighbor to eliminate any 1px crack
      const c1 = UNIT_CORNERS[i];
      const c2 = UNIT_CORNERS[(i + 1) % 6];
      const p1x = cx + c1.x * size;
      const p1y = cy + c1.y * size;
      const p2x = cx + c2.x * size;
      const p2y = cy + c2.y * size;
      const mx = (p1x + p2x) * 0.5;
      const my = (p1y + p2y) * 0.5;
      const outX = mx - cx;
      const outY = my - cy;
      const outLen = Math.hypot(outX, outY) || 1;
      const push = 2.6 + expandPx;
      perimeter.push({ x: p1x, y: p1y });
      perimeter.push({
        x: mx + (outX / outLen) * push,
        y: my + (outY / outLen) * push,
      });
    } else {
      const edgePts = getSharedWobblyEdgePoints(hex.q, hex.r, i, size, 7, amplitude, salt);
      // Push all points slightly outward along radial vector if expandPx != 0
      for (let k = 0; k < edgePts.length - 1; k++) {
        const pt = edgePts[k];
        if (expandPx !== 0) {
          const rx = pt.x - cx;
          const ry = pt.y - cy;
          const rLen = Math.hypot(rx, ry) || 1;
          perimeter.push({
            x: pt.x + (rx / rLen) * expandPx,
            y: pt.y + (ry / rLen) * expandPx,
          });
        } else {
          perimeter.push(pt);
        }
      }
    }
  }

  if (perimeter.length < 3) return;
  ctx.moveTo(perimeter[0].x, perimeter[0].y);
  for (let i = 1; i < perimeter.length; i++) {
    ctx.lineTo(perimeter[i].x, perimeter[i].y);
  }
  ctx.closePath();
}

export function traceWobblyHexPolygon(
  ctx: CanvasRenderingContext2D,
  hex: HexTile,
  hexes: Map<string, HexTile>,
  isSameRegion: (neighbor: HexTile | undefined) => boolean,
  size: number,
  amplitude: number = 6.2,
  expandPx: number = 0,
  salt: number = 911
): void {
  ctx.beginPath();
  appendWobblyHexSubpath(ctx, hex, hexes, isSameRegion, size, amplitude, expandPx, salt);
}

// Distinct, immediately readable base colours and elevation tiers for every terrain
const TERRAIN_BASE_GRADIENTS: Record<TerrainType, readonly [string, string, string]> = {
  crumb: ['#e6ca9e', '#d9b98a', '#c49f6c'],
  seed_hills: ['#ce9c46', '#b8862f', '#8e621c'],
  butter_plains: ['#faefad', '#efd970', '#d8ba4c'],
  marsh: ['#4b8a84', '#386f6a', '#244d4a'],
  flour_dunes: ['#f6f2ea', '#ece6da', '#ddd5c5'],
  jam_sea: ['#b3264b', '#871a38', '#560b20'],
  salt_field: ['#e5f2fa', '#cfe3ef', '#b2cddc'],
  burnt_lands: ['#342f2a', '#231f1b', '#14110f'],
  crust: ['#8b5b34', '#5c3b22', '#331e0f'],
  counter: ['#5d6878', '#525d6d', '#46505e'],
  morsel: ['#5d6878', '#525d6d', '#46505e'],
};

const TERRAIN_BLEND_RGB: Record<TerrainType, string> = {
  crumb: '217, 185, 138',
  seed_hills: '184, 134, 47',
  butter_plains: '239, 217, 112',
  marsh: '56, 111, 106',
  flour_dunes: '236, 230, 218',
  jam_sea: '135, 26, 56',
  salt_field: '207, 227, 239',
  burnt_lands: '35, 31, 27',
  crust: '92, 59, 34',
  counter: '82, 93, 109',
  morsel: '82, 93, 109',
};

const TERRAIN_ELEVATION: Record<TerrainType, number> = {
  counter: -1,
  morsel: -1,
  jam_sea: 0,
  marsh: 0.4,
  crumb: 1,
  butter_plains: 1,
  flour_dunes: 1.05,
  salt_field: 1,
  burnt_lands: 1,
  seed_hills: 2,
  crust: 3,
};

function isCounterSurface(t: TerrainType): boolean {
  return t === 'counter' || t === 'morsel';
}

function isWetTerrain(t: TerrainType): boolean {
  return t === 'jam_sea' || t === 'marsh';
}

function getBurntHubPosition(hex: HexTile, size: number): { x: number; y: number } {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 139));
  return {
    x: cx + (rng() - 0.5) * size * 0.44,
    y: cy + (rng() - 0.5) * size * 0.44,
  };
}

/**
 * Adds soft organic tonal variation across each hex so large regions never look flat.
 */
function drawSoftMottling(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rng: () => number,
  lightRgba: string,
  darkRgba: string,
  count: number = 4
): void {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.85;
    const px = cx + Math.cos(a) * d;
    const py = cy + Math.sin(a) * d;
    const r = size * (0.28 + rng() * 0.42);
    const col = i % 2 === 0 ? lightRgba : darkRgba;
    const g = ctx.createRadialGradient(px, py, r * 0.06, px, py, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ============================================================================
// Multi-layer Natural Terrain Textures (Global light: top-left -> bottom-right)
// ============================================================================

function drawCrumbDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 17));

  drawSoftMottling(
    ctx,
    cx,
    cy,
    size,
    rng,
    'rgba(255, 240, 210, 0.24)',
    'rgba(148, 104, 56, 0.16)',
    4
  );

  // Soft warm sourdough crumb pores of many different sizes, scattered across & near edges
  const poreCount = 16 + Math.floor(rng() * 10);
  for (let i = 0; i < poreCount; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * size * 1.04;
    const px = cx + Math.cos(ang) * dist;
    const py = cy + Math.sin(ang) * dist;
    const isLarge = i < 3;
    const rx = size * (isLarge ? 0.075 + rng() * 0.055 : 0.022 + rng() * 0.045);
    const ry = rx * (0.58 + rng() * 0.36);
    const rot = rng() * Math.PI;

    // Lit lower-right rim catching top-left light inside the bread pocket
    ctx.fillStyle = 'rgba(255, 242, 214, 0.34)';
    ctx.beginPath();
    ctx.ellipse(px + 0.85, py + 0.95, rx * 1.08, ry * 1.08, rot, 0, Math.PI * 2);
    ctx.fill();

    // Recessed warm shadow inside the pore
    ctx.fillStyle = isLarge ? 'rgba(110, 74, 38, 0.42)' : 'rgba(128, 88, 48, 0.34)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();

    if (isLarge) {
      // Deeper top-left inner shadow
      ctx.fillStyle = 'rgba(78, 48, 22, 0.26)';
      ctx.beginPath();
      ctx.ellipse(px - rx * 0.18, py - ry * 0.18, rx * 0.58, ry * 0.58, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle baked crumb grain specks
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 1.02;
    ctx.fillStyle =
      rng() > 0.45 ? 'rgba(255, 246, 226, 0.28)' : 'rgba(118, 80, 42, 0.22)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.65 + rng() * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSeedHillsDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 31));

  // 2-3 soft raised golden-brown rolling hill mounds (lit top-left, shaded bottom-right)
  const moundCount = 2 + Math.floor(rng() * 2);
  for (let m = 0; m < moundCount; m++) {
    const ma = rng() * Math.PI * 2;
    const md = rng() * size * 0.44;
    const mx = cx + Math.cos(ma) * md;
    const my = cy + Math.sin(ma) * md;
    const mr = size * (0.44 + rng() * 0.24);

    // Soft bottom-right hill shade
    const shadeGrad = ctx.createRadialGradient(
      mx + mr * 0.24,
      my + mr * 0.28,
      mr * 0.08,
      mx + mr * 0.18,
      my + mr * 0.2,
      mr
    );
    shadeGrad.addColorStop(0, 'rgba(68, 42, 10, 0.36)');
    shadeGrad.addColorStop(1, 'rgba(68, 42, 10, 0)');
    ctx.fillStyle = shadeGrad;
    ctx.beginPath();
    ctx.arc(mx + mr * 0.14, my + mr * 0.16, mr, 0, Math.PI * 2);
    ctx.fill();

    // Sunlit top-left hill dome
    const domeGrad = ctx.createRadialGradient(
      mx - mr * 0.28,
      my - mr * 0.3,
      mr * 0.05,
      mx,
      my,
      mr * 0.92
    );
    domeGrad.addColorStop(0, 'rgba(238, 192, 98, 0.44)');
    domeGrad.addColorStop(0.58, 'rgba(186, 136, 48, 0.18)');
    domeGrad.addColorStop(1, 'rgba(130, 86, 22, 0)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 0.92, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6-10 seeds per hex, random size & rotation, some half-buried in the mound
  const seedCount = 6 + Math.floor(rng() * 5);
  const seedPalettes = [
    { lit: '#f4dfad', body: '#d6b268', dark: '#8d6628' }, // sesame
    { lit: '#b5925a', body: '#7c5526', dark: '#482b0c' }, // flax
    { lit: '#8d9b6e', body: '#5a6b3e', dark: '#303b1d' }, // pumpkin/pepita
    { lit: '#8f8478', body: '#524942', dark: '#27221e' }, // sunflower/poppy
  ];

  for (let i = 0; i < seedCount; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * size * 0.92;
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist;
    const rx = size * (0.085 + rng() * 0.095);
    const ry = rx * (0.44 + rng() * 0.22);
    const rot = rng() * Math.PI;
    const halfBuried = rng() < 0.36;
    const sp = seedPalettes[Math.floor(rng() * seedPalettes.length)];

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rot);

    // Bottom-right cast shadow in local orientation (compute world offset then rotate back)
    const shX = Math.cos(-rot) * 2.2 - Math.sin(-rot) * 2.6;
    const shY = Math.sin(-rot) * 2.2 + Math.cos(-rot) * 2.6;
    ctx.fillStyle = 'rgba(38, 22, 6, 0.42)';
    ctx.beginPath();
    ctx.ellipse(shX, shY, rx * 1.04, ry * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // Seed body (teardrop/ovoid silhouette)
    const sg = ctx.createLinearGradient(-rx * 0.5, -ry, rx * 0.5, ry);
    sg.addColorStop(0, sp.lit);
    sg.addColorStop(0.55, sp.body);
    sg.addColorStop(1, sp.dark);
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(-rx, 0);
    ctx.quadraticCurveTo(-rx * 0.25, -ry * 1.18, rx, 0);
    ctx.quadraticCurveTo(-rx * 0.25, ry * 1.18, -rx, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle ridge line
    ctx.strokeStyle = 'rgba(255, 245, 220, 0.34)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.65, -ry * 0.16);
    ctx.quadraticCurveTo(0, -ry * 0.32, rx * 0.55, -ry * 0.08);
    ctx.stroke();

    // If half-buried, tuck the lower side under a soft warm dough lip
    if (halfBuried) {
      const buryGrad = ctx.createLinearGradient(0, 0, 0, ry * 1.6);
      buryGrad.addColorStop(0, 'rgba(184, 134, 47, 0.92)');
      buryGrad.addColorStop(1, 'rgba(154, 108, 32, 0)');
      ctx.fillStyle = buryGrad;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.72, rx * 1.15, ry * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawButterPlainsDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 59));

  drawSoftMottling(
    ctx,
    cx,
    cy,
    size,
    rng,
    'rgba(255, 253, 226, 0.32)',
    'rgba(196, 152, 42, 0.14)',
    4
  );

  // 2-3 melted golden butter puddles with soft inner depth & glossy top-left reflection
  const puddleCount = 2 + (rng() > 0.45 ? 1 : 0);
  for (let i = 0; i < puddleCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.78;
    const px = cx + Math.cos(a) * d;
    const py = cy + Math.sin(a) * d;
    const rx = size * (0.18 + rng() * 0.22);
    const ry = rx * (0.52 + rng() * 0.28);
    const rot = -0.35 + (rng() - 0.5) * 0.9;

    const pg = ctx.createRadialGradient(
      px - rx * 0.2,
      py - ry * 0.2,
      rx * 0.08,
      px,
      py,
      rx * 1.08
    );
    pg.addColorStop(0, 'rgba(218, 174, 48, 0.34)');
    pg.addColorStop(0.7, 'rgba(194, 146, 32, 0.26)');
    pg.addColorStop(1, 'rgba(232, 200, 82, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(px, py, rx * 1.08, ry * 1.08, rot, 0, Math.PI * 2);
    ctx.fill();

    // Soft glossy top-left highlight inside the melted puddle
    ctx.fillStyle = 'rgba(255, 254, 240, 0.52)';
    ctx.beginPath();
    ctx.ellipse(
      px - rx * 0.24,
      py - ry * 0.24,
      rx * 0.36,
      ry * 0.22,
      rot - 0.15,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Broad soft buttery sheen highlight from top-left
  const sheenX = cx + (rng() - 0.5) * size * 0.5;
  const sheenY = cy + (rng() - 0.5) * size * 0.5;
  const sg = ctx.createRadialGradient(sheenX, sheenY, 2, sheenX, sheenY, size * 0.55);
  sg.addColorStop(0, 'rgba(255, 255, 242, 0.36)');
  sg.addColorStop(1, 'rgba(255, 250, 210, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sheenX, sheenY, size * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

function drawMarshDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 47));

  drawSoftMottling(
    ctx,
    cx,
    cy,
    size,
    rng,
    'rgba(104, 174, 168, 0.22)',
    'rgba(14, 42, 44, 0.38)',
    5
  );

  // Dark wet water pools with small pale sky reflections
  const poolCount = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < poolCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.72;
    const px = cx + Math.cos(a) * d;
    const py = cy + Math.sin(a) * d;
    const rx = size * (0.2 + rng() * 0.22);
    const ry = rx * (0.55 + rng() * 0.25);
    const rot = rng() * Math.PI;

    ctx.fillStyle = 'rgba(14, 44, 46, 0.36)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();

    // Small glossy wet reflection
    ctx.fillStyle = 'rgba(182, 244, 238, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px - rx * 0.25, py - ry * 0.24, rx * 0.34, ry * 0.14, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bubbles of different sizes (small to medium glossy teal-rimmed marsh bubbles)
  const bubbleCount = 6 + Math.floor(rng() * 6);
  for (let i = 0; i < bubbleCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.94;
    const bx = cx + Math.cos(a) * d;
    const by = cy + Math.sin(a) * d;
    const br = size * (i < 2 ? 0.07 + rng() * 0.05 : 0.025 + rng() * 0.04);

    // Subtle bottom-right drop shadow under bubble
    ctx.fillStyle = 'rgba(8, 24, 26, 0.34)';
    ctx.beginPath();
    ctx.arc(bx + 1.1, by + 1.3, br * 1.05, 0, Math.PI * 2);
    ctx.fill();

    const bg = ctx.createRadialGradient(
      bx - br * 0.35,
      by - br * 0.35,
      br * 0.08,
      bx,
      by,
      br
    );
    bg.addColorStop(0, 'rgba(208, 255, 250, 0.65)');
    bg.addColorStop(0.55, 'rgba(72, 148, 142, 0.34)');
    bg.addColorStop(1, 'rgba(18, 52, 52, 0.62)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();

    // Crisp top-left specular pinpoint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.32, by - br * 0.32, Math.max(0.65, br * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlourDunesDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 71));

  // Soft powdery drifts — strictly gentle organic cushions/clouds (NO straight lines, NO white zig-zags!)
  const driftCount = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < driftCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.82;
    const dx = cx + Math.cos(a) * d;
    const dy = cy + Math.sin(a) * d;
    const rx = size * (0.28 + rng() * 0.32);
    const ry = rx * (0.36 + rng() * 0.22);
    const rot = -0.32 + (rng() - 0.5) * 0.45;

    // Very soft warm shadow under the drift (bottom-right)
    ctx.save();
    ctx.translate(dx + 2.2, dy + 2.8);
    ctx.rotate(rot);
    const sh = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    sh.addColorStop(0, 'rgba(174, 160, 138, 0.20)');
    sh.addColorStop(1, 'rgba(174, 160, 138, 0)');
    ctx.fillStyle = sh;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Faint soft sunlit powder drift pillow (top-left)
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(rot);
    const dg = ctx.createRadialGradient(-rx * 0.18, -ry * 0.18, rx * 0.05, 0, 0, rx);
    dg.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
    dg.addColorStop(0.55, 'rgba(248, 244, 236, 0.16)');
    dg.addColorStop(1, 'rgba(248, 244, 236, 0)');
    ctx.fillStyle = dg;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Fine powdery flour grain speckles across the whole tile
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 1.05;
    const pr = 0.55 + rng() * 1.15;
    ctx.fillStyle =
      rng() > 0.38 ? 'rgba(255, 255, 255, 0.62)' : 'rgba(182, 168, 146, 0.28)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, pr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawJamSeaDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 89));

  drawSoftMottling(
    ctx,
    cx,
    cy,
    size,
    rng,
    'rgba(218, 56, 98, 0.22)',
    'rgba(46, 4, 16, 0.36)',
    4
  );

  // Dark suspended berry pulp clouds
  const pulpCount = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < pulpCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.78;
    ctx.fillStyle = rng() > 0.4 ? 'rgba(58, 6, 20, 0.34)' : 'rgba(128, 16, 46, 0.26)';
    ctx.beginPath();
    ctx.ellipse(
      cx + Math.cos(a) * d,
      cy + Math.sin(a) * d,
      size * (0.14 + rng() * 0.18),
      size * (0.08 + rng() * 0.11),
      rng() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Glossy liquid light streaks catching top-left light
  const streakCount = 2 + Math.floor(rng() * 2);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < streakCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * size * 0.64;
    const sx = cx + Math.cos(a) * d;
    const sy = cy + Math.sin(a) * d;
    const len = size * (0.24 + rng() * 0.24);
    const tilt = -0.45 + (rng() - 0.5) * 0.35;
    ctx.strokeStyle = 'rgba(255, 214, 228, 0.24)';
    ctx.lineWidth = 1.8 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(tilt) * len * 0.5, sy - Math.sin(tilt) * len * 0.5);
    ctx.quadraticCurveTo(
      sx,
      sy - 2.5,
      sx + Math.cos(tilt) * len * 0.5,
      sy + Math.sin(tilt) * len * 0.5
    );
    ctx.stroke();
  }
  ctx.restore();

  // Scattered pale berry seeds suspended in the jam
  const seedCount = 7 + Math.floor(rng() * 6);
  for (let i = 0; i < seedCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.92;
    const sx = cx + Math.cos(a) * d;
    const sy = cy + Math.sin(a) * d;
    const rot = rng() * Math.PI;
    ctx.fillStyle =
      rng() > 0.35 ? 'rgba(242, 198, 138, 0.78)' : 'rgba(186, 122, 86, 0.62)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 1.7 + rng() * 0.65, 1.0 + rng() * 0.35, rot, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSaltFieldDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 107));

  drawSoftMottling(
    ctx,
    cx,
    cy,
    size,
    rng,
    'rgba(255, 255, 255, 0.32)',
    'rgba(128, 164, 190, 0.18)',
    4
  );

  // Sharp faceted salt crystals of different sizes, each with a bottom-right shadow and bright top-left edge
  const crystalCount = 8 + Math.floor(rng() * 6);
  for (let i = 0; i < crystalCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.92;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const w = size * (i < 3 ? 0.12 + rng() * 0.09 : 0.05 + rng() * 0.065);
    const h = w * (0.72 + rng() * 0.45);
    const rot = rng() * Math.PI;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // Sharp cast shadow toward bottom-right
    const shX = Math.cos(-rot) * 2.1 - Math.sin(-rot) * 2.5;
    const shY = Math.sin(-rot) * 2.1 + Math.cos(-rot) * 2.5;
    ctx.fillStyle = 'rgba(72, 108, 136, 0.34)';
    ctx.beginPath();
    ctx.moveTo(shX - w * 0.5, shY - h * 0.42);
    ctx.lineTo(shX + w * 0.48, shY - h * 0.5);
    ctx.lineTo(shX + w * 0.52, shY + h * 0.46);
    ctx.lineTo(shX - w * 0.46, shY + h * 0.5);
    ctx.closePath();
    ctx.fill();

    // Faceted crystal body (lit pale blue-white -> cool shadow facet)
    const cg = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.5, '#d8ecf7');
    cg.addColorStop(1, '#98bdd4');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -h * 0.42);
    ctx.lineTo(w * 0.48, -h * 0.5);
    ctx.lineTo(w * 0.52, h * 0.46);
    ctx.lineTo(-w * 0.46, h * 0.5);
    ctx.closePath();
    ctx.fill();

    // Internal diagonal facet crease
    ctx.strokeStyle = 'rgba(130, 168, 194, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, h * 0.5);
    ctx.lineTo(w * 0.48, -h * 0.5);
    ctx.stroke();

    // Crisp bright top-left specular crystal edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, h * 0.46);
    ctx.lineTo(-w * 0.5, -h * 0.42);
    ctx.lineTo(w * 0.48, -h * 0.5);
    ctx.stroke();

    ctx.restore();
  }
}

function drawBurntLandsDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 131));
  const hub = getBurntHubPosition(hex, size);

  drawSoftMottling(
    ctx,
    cx,
    cy,
    size,
    rng,
    'rgba(74, 62, 54, 0.28)',
    'rgba(8, 6, 4, 0.45)',
    4
  );

  // Subtle charred ash platelets
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * size * 0.92;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(98, 86, 78, 0.25)' : 'rgba(12, 10, 8, 0.45)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.0 + rng() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing orange lava cracks radiating from this hex's fracture hub
  const rayCount = 3 + Math.floor(rng() * 3);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < rayCount; i++) {
    const baseAng = (i / rayCount) * Math.PI * 2 + (rng() - 0.5) * 0.65;
    const len = size * (0.42 + rng() * 0.46);
    const pts: Array<{ x: number; y: number }> = [hub];
    const segs = 4;
    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const perp = (rng() - 0.5) * size * 0.16;
      pts.push({
        x: hub.x + Math.cos(baseAng) * len * t - Math.sin(baseAng) * perp,
        y: hub.y + Math.sin(baseAng) * len * t + Math.cos(baseAng) * perp,
      });
    }

    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = 'rgba(8, 4, 2, 0.9)';
    ctx.lineWidth = 4.2;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(236, 78, 22, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 206, 82, 0.86)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrustDetails(ctx: CanvasRenderingContext2D, hex: HexTile, size: number): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 157));

  // Raised brown crust ridge peaks: bright top-left sunlit crown, deep dark-brown bottom-right slope
  const peakCount = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < peakCount; i++) {
    const px = cx + (rng() - 0.5) * size * 0.56;
    const py = cy + (rng() - 0.5) * size * 0.56;
    const pr = size * (0.34 + rng() * 0.2);

    // Dark shaded lower-right slope
    const shGrad = ctx.createRadialGradient(
      px + pr * 0.28,
      py + pr * 0.34,
      pr * 0.08,
      px + pr * 0.22,
      py + pr * 0.28,
      pr * 1.15
    );
    shGrad.addColorStop(0, 'rgba(24, 12, 5, 0.62)');
    shGrad.addColorStop(1, 'rgba(24, 12, 5, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.arc(px + pr * 0.16, py + pr * 0.2, pr * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Raised baked ridge crest lit from top-left
    const crestGrad = ctx.createRadialGradient(
      px - pr * 0.3,
      py - pr * 0.34,
      pr * 0.05,
      px,
      py,
      pr
    );
    crestGrad.addColorStop(0, '#c88d52');
    crestGrad.addColorStop(0.45, '#86562f');
    crestGrad.addColorStop(0.85, '#4b2d18');
    crestGrad.addColorStop(1, 'rgba(42, 24, 12, 0)');
    ctx.fillStyle = crestGrad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp baked oven cracks across the crust
  ctx.save();
  ctx.lineCap = 'round';
  const crackCount = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < crackCount; i++) {
    const x1 = cx + (rng() - 0.5) * size * 0.72;
    const y1 = cy + (rng() - 0.5) * size * 0.72;
    const ang = rng() * Math.PI * 2;
    const len = size * (0.2 + rng() * 0.26);
    const mx = x1 + Math.cos(ang + 0.22) * len * 0.5;
    const my = y1 + Math.sin(ang + 0.22) * len * 0.5;
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;

    ctx.strokeStyle = 'rgba(24, 12, 4, 0.58)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(226, 174, 114, 0.34)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(x1 - 0.8, y1 - 0.9);
    ctx.quadraticCurveTo(mx - 0.8, my - 0.9, x2 - 0.8, y2 - 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Connects continuous multi-hex features across adjacent same-terrain hexes:
 * - Burnt Lands: glowing orange cracks physically crossing hex edges
 * - Crust: continuous raised brown ridge spines
 * - Seed Hills: bridging seeds across hex borders
 * (NO white lines on Flour or Salt!)
 */
function drawContinuousSameTerrainFeatures(
  ctx: CanvasRenderingContext2D,
  terrain: TerrainType,
  group: readonly HexTile[],
  hexes: Map<string, HexTile>,
  size: number
): void {
  if (
    terrain !== 'burnt_lands' &&
    terrain !== 'crust' &&
    terrain !== 'seed_hills' &&
    terrain !== 'marsh' &&
    terrain !== 'jam_sea'
  ) {
    return;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const hex of group) {
    const p1 = axialToPixel(hex.q, hex.r, size);
    for (const dir of HEX_DIRECTIONS) {
      const nb = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (!nb || nb.terrain !== terrain) continue;
      if (hex.key >= nb.key) continue;

      const p2 = axialToPixel(nb.q, nb.r, size);
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.hypot(dx, dy) || 1;
      const perpX = -dy / dist;
      const perpY = dx / dist;
      const rng = createFeatureRng(hashCoordPairSeed(hex.q, hex.r, nb.q, nb.r, 521));

      if (terrain === 'burnt_lands') {
        const h1 = getBurntHubPosition(hex, size);
        const h2 = getBurntHubPosition(nb, size);
        const pts: Array<{ x: number; y: number }> = [h1];
        const steps = 4;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const jitter = (rng() - 0.5) * size * 0.26;
          pts.push({
            x: h1.x + (h2.x - h1.x) * t + perpX * jitter,
            y: h1.y + (h2.y - h1.y) * t + perpY * jitter,
          });
        }
        pts.push(h2);

        ctx.beginPath();
        pts.forEach((pt, idx) =>
          idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
        );
        ctx.strokeStyle = 'rgba(8, 4, 2, 0.9)';
        ctx.lineWidth = 4.6;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(238, 82, 22, 0.82)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 212, 86, 0.88)';
        ctx.lineWidth = 0.95;
        ctx.stroke();
      } else if (terrain === 'crust') {
        const bend = (rng() - 0.5) * size * 0.24;
        const cpx = midX + perpX * bend;
        const cpy = midY + perpY * bend;

        ctx.strokeStyle = 'rgba(24, 12, 4, 0.52)';
        ctx.lineWidth = size * 0.34;
        ctx.beginPath();
        ctx.moveTo(p1.x + 3.2, p1.y + 4.2);
        ctx.quadraticCurveTo(cpx + 3.2, cpy + 4.2, p2.x + 3.2, p2.y + 4.2);
        ctx.stroke();

        ctx.strokeStyle = '#704929';
        ctx.lineWidth = size * 0.26;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(cpx, cpy, p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(224, 170, 112, 0.44)';
        ctx.lineWidth = size * 0.085;
        ctx.beginPath();
        ctx.moveTo(p1.x - 2.2, p1.y - 2.6);
        ctx.quadraticCurveTo(cpx - 2.2, cpy - 2.6, p2.x - 2.2, p2.y - 2.6);
        ctx.stroke();
      } else if (terrain === 'seed_hills') {
        const grad = ctx.createRadialGradient(midX - 3, midY - 3, size * 0.05, midX, midY, size * 0.48);
        grad.addColorStop(0, 'rgba(232, 184, 88, 0.32)');
        grad.addColorStop(1, 'rgba(148, 102, 26, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(midX, midY, size * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else if (terrain === 'marsh') {
        const bend = (rng() - 0.5) * size * 0.34;
        ctx.strokeStyle = 'rgba(18, 48, 50, 0.32)';
        ctx.lineWidth = size * 0.24;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(midX + perpX * bend, midY + perpY * bend, p2.x, p2.y);
        ctx.stroke();
      } else if (terrain === 'jam_sea') {
        const bend = (rng() - 0.5) * size * 0.36;
        ctx.strokeStyle = 'rgba(60, 6, 20, 0.28)';
        ctx.lineWidth = size * 0.2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(midX + perpX * bend, midY + perpY * bend, p2.x, p2.y);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

/**
 * Counter: cool dark grey-blue kitchen slate (#4b5563–#5b6676) with faint lighter mineral veins,
 * soft reflections, and delicate slate grain.
 */
function drawCounterDetails(
  ctx: CanvasRenderingContext2D,
  hex: HexTile,
  size: number
): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 191));

  // Subtle cool slate tonal clouds
  drawSoftMottling(
    ctx,
    cx,
    cy,
    size,
    rng,
    'rgba(148, 163, 184, 0.12)',
    'rgba(24, 31, 42, 0.16)',
    3
  );

  // Soft polished stone reflection sheen (top-left light drift)
  if (rng() < 0.58) {
    const rx = cx + (rng() - 0.5) * size * 0.48;
    const ry = cy + (rng() - 0.5) * size * 0.48;
    const rr = size * (0.42 + rng() * 0.22);
    const rg = ctx.createRadialGradient(rx, ry, 1, rx, ry, rr);
    rg.addColorStop(0, 'rgba(220, 232, 248, 0.12)');
    rg.addColorStop(0.55, 'rgba(186, 204, 226, 0.05)');
    rg.addColorStop(1, 'rgba(186, 204, 226, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint lighter slate veins running diagonally across the stone
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const veinCount = rng() < 0.55 ? 2 : 1;
  for (let v = 0; v < veinCount; v++) {
    const baseAngle = -0.58 + (rng() - 0.5) * 0.45;
    const span = size * (0.78 + rng() * 0.52);
    const ox = cx + (rng() - 0.5) * size * 0.55;
    const oy = cy + (rng() - 0.5) * size * 0.55;
    const x0 = ox - Math.cos(baseAngle) * span * 0.5;
    const y0 = oy - Math.sin(baseAngle) * span * 0.5;
    const x2 = ox + Math.cos(baseAngle) * span * 0.5;
    const y2 = oy + Math.sin(baseAngle) * span * 0.5;
    const perpX = -Math.sin(baseAngle);
    const perpY = Math.cos(baseAngle);
    const bend = (rng() - 0.5) * size * 0.34;
    const x1 = ox + perpX * bend;
    const y1 = oy + perpY * bend;

    const veinAlpha = v === 0 ? 0.13 + rng() * 0.07 : 0.09 + rng() * 0.05;
    ctx.strokeStyle = `rgba(196, 210, 228, ${veinAlpha.toFixed(3)})`;
    ctx.lineWidth = v === 0 ? 0.75 + rng() * 0.55 : 0.55 + rng() * 0.35;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x1, y1, x2, y2);
    ctx.stroke();

    // Occasional delicate hair-thin mineral fork off the main vein
    if (v === 0 && rng() < 0.55) {
      const forkAngle = baseAngle + (rng() > 0.5 ? 1 : -1) * (0.35 + rng() * 0.35);
      const forkLen = size * (0.24 + rng() * 0.22);
      const fx0 = (x0 + x1 * 2 + x2) * 0.25;
      const fy0 = (y0 + y1 * 2 + y2) * 0.25;
      const fx1 = fx0 + Math.cos(forkAngle) * forkLen;
      const fy1 = fy0 + Math.sin(forkAngle) * forkLen;
      ctx.strokeStyle = `rgba(186, 202, 222, ${(veinAlpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(fx0, fy0);
      ctx.quadraticCurveTo(
        (fx0 + fx1) * 0.5 + (rng() - 0.5) * 4,
        (fy0 + fy1) * 0.5 + (rng() - 0.5) * 4,
        fx1,
        fy1
      );
      ctx.stroke();
    }
  }
  ctx.restore();

  // Fine mineral grain (dark slate flecks and faint quartz pinpoint glints)
  const speckleCount = 12 + Math.floor(rng() * 8);
  for (let i = 0; i < speckleCount; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * size * 0.94;
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist;
    const r = 0.6 + rng() * 1.05;
    const pick = rng();
    if (pick < 0.45) {
      ctx.fillStyle = `rgba(22, 28, 38, ${(0.16 + rng() * 0.14).toFixed(3)})`;
    } else if (pick < 0.78) {
      ctx.fillStyle = `rgba(128, 144, 166, ${(0.14 + rng() * 0.12).toFixed(3)})`;
    } else {
      ctx.fillStyle = `rgba(218, 230, 245, ${(0.16 + rng() * 0.14).toFixed(3)})`;
    }
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Violet spore heads on a bread Morsel: the same colour as the Spores it pays, so it reads as a find. */
function drawMorselSpores(
  ctx: CanvasRenderingContext2D,
  hex: HexTile,
  size: number
): void {
  const { x, y } = axialToPixel(hex.q, hex.r, size);
  const heads: ReadonlyArray<[number, number, number]> = [
    [-0.2, -0.4, 0.13],
    [0.08, -0.5, 0.16],
    [0.32, -0.34, 0.11],
  ];
  ctx.save();
  ctx.lineCap = 'round';
  const glow = ctx.createRadialGradient(x, y - size * 0.2, 0, x, y - size * 0.2, size * 0.85);
  glow.addColorStop(0, 'rgba(196, 150, 255, 0.34)');
  glow.addColorStop(1, 'rgba(196, 150, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - size, y - size * 1.1, size * 2, size * 2);
  for (const [hx, hy, r] of heads) {
    ctx.strokeStyle = '#7a4fc0';
    ctx.lineWidth = size * 0.055;
    ctx.beginPath();
    ctx.moveTo(x + size * 0.05, y);
    ctx.quadraticCurveTo(x + hx * size * 0.5, y + hy * size * 0.6, x + hx * size, y + hy * size);
    ctx.stroke();
    ctx.fillStyle = '#5b3699';
    ctx.beginPath();
    ctx.arc(x + hx * size, y + hy * size, r * size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c79bff';
    ctx.beginPath();
    ctx.arc(x + (hx - 0.02) * size, y + (hy - 0.03) * size, r * size * 0.76, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Morsel: one small 3D golden leftover crumb resting slightly off-centre on the bare stone counter,
 * with a soft cast shadow and warm baked pores.
 */
function drawMorselCrumb(
  ctx: CanvasRenderingContext2D,
  hex: HexTile,
  size: number,
  lowDetail: boolean
): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 217));

  // Slightly off-centre organic position
  const mx = cx + (rng() - 0.5) * size * 0.28;
  const my = cy + (rng() - 0.5) * size * 0.26;
  const baseR = size * (0.27 + rng() * 0.06);
  const rot = rng() * Math.PI * 2;

  const sides = 7;
  const radii: number[] = [];
  for (let i = 0; i < sides; i++) {
    radii.push(baseR * (0.78 + rng() * 0.34));
  }

  const traceCrumbShape = (ox: number, oy: number, scale: number = 1) => {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      const r = radii[i] * scale;
      pts.push({ x: mx + ox + Math.cos(a) * r, y: my + oy + Math.sin(a) * r });
    }
    ctx.beginPath();
    const last = pts[sides - 1];
    const first = pts[0];
    ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
    for (let i = 0; i < sides; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % sides];
      ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
    }
    ctx.closePath();
  };

  ctx.save();

  // 1. Directional soft cast shadow onto the dark slate counter (light from top-left)
  ctx.fillStyle = 'rgba(10, 14, 22, 0.48)';
  traceCrumbShape(3.2, 4.0, 1.06);
  ctx.fill();

  ctx.fillStyle = 'rgba(8, 12, 20, 0.32)';
  traceCrumbShape(1.4, 1.8, 1.02);
  ctx.fill();

  // 2. Warm 3D golden crumb body
  const cg = ctx.createRadialGradient(
    mx - baseR * 0.34,
    my - baseR * 0.36,
    baseR * 0.1,
    mx + baseR * 0.18,
    my + baseR * 0.22,
    baseR * 1.18
  );
  cg.addColorStop(0, '#fae09c');
  cg.addColorStop(0.42, '#e2b254');
  cg.addColorStop(0.82, '#b9822c');
  cg.addColorStop(1, '#855818');
  ctx.fillStyle = cg;
  traceCrumbShape(0, 0, 1);
  ctx.fill();

  // Subtle toasted bottom-right edge definition
  ctx.strokeStyle = 'rgba(92, 56, 16, 0.45)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  if (!lowDetail) {
    // 3. Tiny bread pores & sunlit crumb ridge
    ctx.save();
    traceCrumbShape(0, 0, 0.94);
    ctx.clip();

    const poreCount = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < poreCount; i++) {
      const pa = rng() * Math.PI * 2;
      const pd = rng() * baseR * 0.52;
      const px = mx + Math.cos(pa) * pd;
      const py = my + Math.sin(pa) * pd;
      const pr = 0.9 + rng() * 1.4;
      ctx.fillStyle = 'rgba(118, 76, 22, 0.42)';
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.15, pr * 0.85, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp sunlit top-left crust highlight
    ctx.fillStyle = 'rgba(255, 248, 220, 0.56)';
    ctx.beginPath();
    ctx.ellipse(
      mx - baseR * 0.28,
      my - baseR * 0.3,
      baseR * 0.32,
      baseR * 0.18,
      -0.65,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    // 4. 2-3 microscopic stray crumb flecks resting beside the main morsel
    const fleckCount = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < fleckCount; i++) {
      const fa = rng() * Math.PI * 2;
      const fd = baseR * (1.28 + rng() * 0.65);
      const fx = mx + Math.cos(fa) * fd;
      const fy = my + Math.sin(fa) * fd;
      const fr = 1.1 + rng() * 1.15;
      ctx.fillStyle = 'rgba(32, 24, 14, 0.24)';
      ctx.beginPath();
      ctx.arc(fx + 0.8, fy + 1.0, fr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? '#dfb056' : '#c69034';
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Draws organic feathered blending (6-10 px), elevation shadows (Crust & Seed Hills onto lower ground),
 * and thin dark wet rims (Jam Sea & Marsh meeting dry ground) along every shared different-terrain edge.
 */
function drawTerrainBlendingAndRelief(
  ctx: CanvasRenderingContext2D,
  allHexes: readonly HexTile[],
  hexes: Map<string, HexTile>,
  size: number,
  lowDetail: boolean
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const hex of allHexes) {
    for (let i = 0; i < 6; i++) {
      const dir = HEX_DIRECTIONS[i];
      const nb = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (!nb || nb.terrain === hex.terrain) continue;
      // Process each unordered boundary edge exactly once
      if (hex.key >= nb.key) continue;

      const counterA = isCounterSurface(hex.terrain);
      const counterB = isCounterSurface(nb.terrain);
      // Seamless counter surface between Counter and Morsel (zero edge seam)
      if (counterA && counterB) continue;

      const pts = getSharedWobblyEdgePoints(hex.q, hex.r, i, size, 7, 6.2, 911);
      const rgbA = TERRAIN_BLEND_RGB[hex.terrain];
      const rgbB = TERRAIN_BLEND_RGB[nb.terrain];
      const elevA = TERRAIN_ELEVATION[hex.terrain];
      const elevB = TERRAIN_ELEVATION[nb.terrain];
      const wetA = isWetTerrain(hex.terrain);
      const wetB = isWetTerrain(nb.terrain);

      // Food/Crust island sitting on bare Counter stone: crisp organic leftover edge + subtle contact shadow
      if (counterA !== counterB) {
        const islandHex = counterA ? nb : hex;
        ctx.beginPath();
        traceSmoothPolyline(ctx, pts);
        ctx.strokeStyle =
          islandHex.terrain === 'crust'
            ? 'rgba(22, 14, 8, 0.64)'
            : 'rgba(18, 22, 30, 0.44)';
        ctx.lineWidth = islandHex.terrain === 'crust' ? 2.4 : 1.8;
        ctx.stroke();
        continue;
      }

      // 1. 6-10px feathered color blend between the two textures (skip Crust hard cliff blend so elevation pops)
      if (hex.terrain !== 'crust' && nb.terrain !== 'crust') {
        const widths = lowDetail ? [10, 6] : [13, 9, 5.5];
        const alphas = lowDetail ? [0.22, 0.28] : [0.16, 0.24, 0.3];
        for (let p = 0; p < widths.length; p++) {
          ctx.beginPath();
          traceSmoothPolyline(ctx, pts);
          ctx.strokeStyle = `rgba(${p % 2 === 0 ? rgbA : rgbB}, ${alphas[p]})`;
          ctx.lineWidth = widths[p];
          ctx.stroke();
        }
      }

      // 2. Thin dark wet rim where Jam Sea or Marsh meets dry ground
      if (wetA !== wetB) {
        const isJam = hex.terrain === 'jam_sea' || nb.terrain === 'jam_sea';
        ctx.beginPath();
        traceSmoothPolyline(ctx, pts);
        ctx.strokeStyle = isJam ? 'rgba(42, 6, 16, 0.42)' : 'rgba(18, 44, 44, 0.34)';
        ctx.lineWidth = isJam ? 4.8 : 3.6;
        ctx.stroke();

        ctx.beginPath();
        traceSmoothPolyline(ctx, pts);
        ctx.strokeStyle = isJam ? 'rgba(26, 2, 10, 0.54)' : 'rgba(12, 34, 34, 0.44)';
        ctx.lineWidth = isJam ? 2.1 : 1.7;
        ctx.stroke();
      }

      // 3. Elevation cast shadow from higher terrain (Crust / Seed Hills) onto lower terrain (light from top-left)
      if (Math.abs(elevA - elevB) >= 0.9) {
        const highHex = elevA > elevB ? hex : nb;
        const lowHex = elevA > elevB ? nb : hex;
        const highPos = axialToPixel(highHex.q, highHex.r, size);
        const lowPos = axialToPixel(lowHex.q, lowHex.r, size);
        const toLowX = lowPos.x - highPos.x;
        const toLowY = lowPos.y - highPos.y;
        const toLowLen = Math.hypot(toLowX, toLowY) || 1;
        const nx = toLowX / toLowLen;
        const ny = toLowY / toLowLen;

        // Top-left light direction (0.707, 0.707): strongest shadow when lower ground lies bottom-right
        const lightAlign = nx * 0.707 + ny * 0.707;
        const isCrustEdge = highHex.terrain === 'crust';
        const isJamDrop = lowHex.terrain === 'jam_sea';

        if (lightAlign > -0.35 || isCrustEdge || isJamDrop) {
          const strength = Math.max(0.28, (lightAlign + 0.55) / 1.55);
          const shift = isCrustEdge ? 5.2 : isJamDrop ? 2.8 : 3.2;
          const ox = nx * shift + 1.8;
          const oy = ny * shift + 2.2;

          ctx.beginPath();
          traceSmoothPolyline(ctx, pts, ox, oy);
          ctx.strokeStyle = `rgba(14, 8, 4, ${(strength * (isCrustEdge ? 0.52 : 0.32)).toFixed(3)})`;
          ctx.lineWidth = isCrustEdge ? 10.5 : 6.2;
          ctx.stroke();
        }
      }
    }
  }

  ctx.restore();
}

function drawEtchedCrustHex(
  ctx: CanvasRenderingContext2D,
  hex: HexTile,
  size: number
): void {
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 887));

  ctx.save();
  const shardCount = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < shardCount; i++) {
    const ang = (i / shardCount) * Math.PI * 2 + (rng() - 0.5) * 0.5;
    const dist = size * (0.28 + rng() * 0.44);
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist;
    const rad = size * (0.12 + rng() * 0.14);
    const sides = 5 + Math.floor(rng() * 2);

    ctx.fillStyle = 'rgba(20, 12, 6, 0.48)';
    ctx.beginPath();
    for (let s = 0; s < sides; s++) {
      const sa = (s / sides) * Math.PI * 2 + i * 0.9;
      const sr = rad * (0.7 + ((s * 37 + i * 19) % 10) * 0.045);
      const px = sx + 2 + Math.cos(sa) * sr;
      const py = sy + 2.5 + Math.sin(sa) * sr;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    const sg = ctx.createLinearGradient(sx - rad, sy - rad, sx + rad, sy + rad);
    sg.addColorStop(0, '#845632');
    sg.addColorStop(0.55, '#59371f');
    sg.addColorStop(1, '#361f10');
    ctx.fillStyle = sg;
    ctx.beginPath();
    for (let s = 0; s < sides; s++) {
      const sa = (s / sides) * Math.PI * 2 + i * 0.9;
      const sr = rad * (0.7 + ((s * 37 + i * 19) % 10) * 0.045);
      const px = sx + Math.cos(sa) * sr;
      const py = sy + Math.sin(sa) * sr;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export interface TerrainRenderOptions {
  lowDetail?: boolean;
}

export interface TerrainTile {
  canvas: HTMLCanvasElement;
  /** Logical non-overlapping world bounds this tile owns */
  worldMinX: number;
  worldMinY: number;
  worldMaxX: number;
  worldMaxY: number;
  /** Padded world bounds actually baked into canvas [0..width] x [0..height] */
  padMinX: number;
  padMinY: number;
  padMaxX: number;
  padMaxY: number;
  pixelScale: number;
}

const TERRAIN_TILE_PAD_WORLD = 8;
const MAX_TERRAIN_CACHE_ENTRIES = 2;
const terrainCanvasCache = new Map<string, HTMLCanvasElement>();
const terrainTilesCache = new Map<string, TerrainTile[]>();

/**
 * Drops all cached offscreen terrain canvases and tiles (used on GPU context loss/restore).
 */
export function clearTerrainCanvasCache(): void {
  for (const canvas of terrainCanvasCache.values()) {
    releaseCanvas(canvas);
  }
  terrainCanvasCache.clear();
  for (const tiles of terrainTilesCache.values()) {
    for (const tile of tiles) {
      releaseCanvas(tile.canvas);
    }
  }
  terrainTilesCache.clear();
}

/**
 * Returns a cached single offscreen terrain canvas (used for zoomed-out strategic view & StartScreen).
 */
export function getCachedTerrainCanvas(
  hexes: Map<string, HexTile>,
  options: TerrainRenderOptions = {}
): HTMLCanvasElement {
  const lowDetail = options.lowDetail ?? false;
  const cacheKey = `${computeTerrainSignature(hexes)}:${lowDetail ? 'low' : 'full'}`;
  const existing = terrainCanvasCache.get(cacheKey);
  if (existing && existing.width > 0 && existing.height > 0) {
    // Refresh LRU order
    terrainCanvasCache.delete(cacheKey);
    terrainCanvasCache.set(cacheKey, existing);
    return existing;
  }
  if (existing) {
    terrainCanvasCache.delete(cacheKey);
  }

  const built = renderStaticTerrainCanvas(hexes, { lowDetail });
  terrainCanvasCache.set(cacheKey, built);
  if (terrainCanvasCache.size > MAX_TERRAIN_CACHE_ENTRIES) {
    const oldestKey = terrainCanvasCache.keys().next().value;
    if (oldestKey !== undefined) {
      // Phones count a forgotten canvas against the page's memory until it is collected
      releaseCanvas(terrainCanvasCache.get(oldestKey));
      terrainCanvasCache.delete(oldestKey);
    }
  }
  return built;
}

/** World distance around an etched crust or an eaten Morsel where the ground can look different. */
const REPAINT_REACH = CONFIG.hexSize * 2.4;
const MAX_REPAINTED_HEXES = 4;

/** Hexes that differ between two terrain signatures, or null when it is simply another map. */
function changedGround(before: string, after: string): string[] | null {
  const a = before.split('|');
  const b = after.split('|');
  if (a.length !== b.length) return null;
  const keys: string[] = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const key = b[i].split(':')[0];
    if (key !== a[i].split(':')[0] || keys.length === MAX_REPAINTED_HEXES) return null;
    keys.push(key);
  }
  return keys;
}

function repaintGround(
  tiles: readonly TerrainTile[],
  hexes: Map<string, HexTile>,
  keys: readonly string[]
): void {
  for (const key of keys) {
    const hex = hexes.get(key);
    if (!hex) continue;
    const p = axialToPixel(hex.q, hex.r, CONFIG.hexSize);
    for (const { canvas, padMinX, padMinY, pixelScale: s } of tiles) {
      const x = Math.max(0, Math.floor((p.x - REPAINT_REACH - padMinX) * s));
      const y = Math.max(0, Math.floor((p.y - REPAINT_REACH - padMinY) * s));
      const w = Math.min(canvas.width, Math.ceil((p.x + REPAINT_REACH - padMinX) * s)) - x;
      const h = Math.min(canvas.height, Math.ceil((p.y + REPAINT_REACH - padMinY) * s)) - y;
      const ctx = canvas.getContext('2d');
      if (w <= 0 || h <= 0 || !ctx) continue;
      const minX = padMinX + x / s;
      const minY = padMinY + y / s;
      const patch = paintOnCpu(w, h, (c) =>
        renderTerrainIntoContext(c, hexes, false, s, minX, minY, minX + w / s, minY + h / s)
      );
      ctx.clearRect(x, y, w, h);
      ctx.drawImage(patch, x, y);
      releaseCanvas(patch);
    }
  }
}

/**
 * Returns a 2x2 grid of sub-1024px full-detail terrain tiles so mobile & desktop GPUs
 * never exceed texture/clip-mask limits or drop close-up blits when zoomed in.
 */
export function getCachedTerrainTiles(
  hexes: Map<string, HexTile>
): TerrainTile[] {
  const cacheKey = computeTerrainSignature(hexes);
  const existing = terrainTilesCache.get(cacheKey);
  if (
    existing &&
    existing.length === 4 &&
    existing.every((t) => t.canvas.width > 0 && t.canvas.height > 0)
  ) {
    terrainTilesCache.delete(cacheKey);
    terrainTilesCache.set(cacheKey, existing);
    return existing;
  }
  if (existing) {
    for (const t of existing) releaseCanvas(t.canvas);
    terrainTilesCache.delete(cacheKey);
  }

  // The same map with one crust etched or one Morsel eaten: repaint that spot, not the whole map
  const [latestKey, latest] = [...terrainTilesCache].pop() ?? [];
  if (latestKey && latest?.every((t) => t.canvas.width > 0)) {
    const changed = changedGround(latestKey, cacheKey);
    if (changed) {
      repaintGround(latest, hexes, changed);
      terrainTilesCache.delete(latestKey);
      terrainTilesCache.set(cacheKey, latest);
      return latest;
    }
  }

  const built = renderStaticTerrainTiles(hexes);
  terrainTilesCache.set(cacheKey, built);
  if (terrainTilesCache.size > MAX_TERRAIN_CACHE_ENTRIES) {
    const oldestKey = terrainTilesCache.keys().next().value;
    if (oldestKey !== undefined) {
      for (const t of terrainTilesCache.get(oldestKey)!) releaseCanvas(t.canvas);
      terrainTilesCache.delete(oldestKey);
    }
  }
  return built;
}

function renderTerrainIntoContext(
  ctx: CanvasRenderingContext2D,
  allHexes: Map<string, HexTile>,
  lowDetail: boolean,
  pixelScale: number,
  padMinX: number,
  padMinY: number,
  padMaxX: number,
  padMaxY: number
): void {
  const size = CONFIG.hexSize;
  const filterPad = size * 3.0;
  const cullMinX = padMinX - filterPad;
  const cullMaxX = padMaxX + filterPad;
  const cullMinY = padMinY - filterPad;
  const cullMaxY = padMaxY + filterPad;

  // A Morsel on a slice of bread lies on the bread itself, not on a patch of kitchen counter
  let hasCounterOnMap = false;
  let hasMorselOnMap = false;
  for (const hex of allHexes.values()) {
    if (hex.terrain === 'counter') hasCounterOnMap = true;
    else if (hex.terrain === 'morsel') hasMorselOnMap = true;
  }
  const breadMorselKeys = new Set<string>();
  let hexes = allHexes;
  if (hasMorselOnMap && !hasCounterOnMap) {
    hexes = new Map(allHexes);
    for (const hex of allHexes.values()) {
      if (hex.terrain !== 'morsel') continue;
      breadMorselKeys.add(hex.key);
      hexes.set(hex.key, { ...hex, terrain: 'crumb' });
    }
  }

  const regionHexes: HexTile[] = [];
  for (const hex of hexes.values()) {
    const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
    if (cx >= cullMinX && cx <= cullMaxX && cy >= cullMinY && cy <= cullMaxY) {
      regionHexes.push(hex);
    }
  }
  if (regionHexes.length === 0) return;

  ctx.save();
  ctx.scale(pixelScale, pixelScale);
  ctx.translate(-padMinX, -padMinY);

  // Group hexes by terrain in clean painter order (Counter stone lowest -> food -> raised -> Crust)
  const terrainOrder: TerrainType[] = [
    'counter',
    'morsel',
    'crumb',
    'burnt_lands',
    'flour_dunes',
    'butter_plains',
    'salt_field',
    'marsh',
    'jam_sea',
    'seed_hills',
    'crust',
  ];

  const groups = new Map<TerrainType, HexTile[]>();
  for (const t of terrainOrder) groups.set(t, []);
  for (const hex of regionHexes) {
    groups.get(hex.terrain)?.push(hex);
  }

  const counterHexes = groups.get('counter')!;
  const morselHexes = groups.get('morsel')!;
  const hasCounter = hasCounterOnMap;
  const islandHexes = hasCounter
    ? regionHexes.filter((h) => !isCounterSurface(h.terrain))
    : [];

  // 0. Whole board soft cast shadow onto the dark void (layered fills avoid heavy GPU shadowBlur buffers)
  const boardShadowLayers: ReadonlyArray<{ dx: number; dy: number; expand: number; alpha: number }> = [
    { dx: 16, dy: 21, expand: 10, alpha: 0.22 },
    { dx: 11, dy: 15, expand: 5.5, alpha: 0.34 },
    { dx: 6, dy: 8, expand: 2, alpha: 0.48 },
  ];
  for (const layer of boardShadowLayers) {
    ctx.save();
    ctx.translate(layer.dx, layer.dy);
    ctx.fillStyle = `rgba(0, 0, 0, ${layer.alpha})`;
    ctx.beginPath();
    for (const hex of regionHexes) {
      appendWobblyHexSubpath(ctx, hex, hexes, (n) => n !== undefined, size, 4.5, layer.expand, 911);
    }
    ctx.fill();
    ctx.restore();
  }

  // 1. TERRAIN BASE — continuous unified wobbly shapes with distinct readable base colours
  // Outer board clip is closed right after terrain base & blending so Step 3 never stacks nested giant clips.
  ctx.save();
  ctx.beginPath();
  for (const hex of regionHexes) {
    appendWobblyHexSubpath(ctx, hex, hexes, (n) => n !== undefined, size, 4.5, 1, 911);
  }
  ctx.clip();

  const underlayKey: TerrainType = hasCounter ? 'counter' : 'crumb';
  const underlayGrad = ctx.createLinearGradient(
    -TERRAIN_WORLD_HALF * 0.7,
    -TERRAIN_WORLD_HALF * 0.7,
    TERRAIN_WORLD_HALF * 0.7,
    TERRAIN_WORLD_HALF * 0.7
  );
  underlayGrad.addColorStop(0, TERRAIN_BASE_GRADIENTS[underlayKey][0]);
  underlayGrad.addColorStop(0.5, TERRAIN_BASE_GRADIENTS[underlayKey][1]);
  underlayGrad.addColorStop(1, TERRAIN_BASE_GRADIENTS[underlayKey][2]);
  ctx.fillStyle = underlayGrad;
  ctx.fillRect(
    padMinX,
    padMinY,
    padMaxX - padMinX,
    padMaxY - padMinY
  );

  // On counter maps, paint faint stone speckles across all Counter & Morsel hexes before islands sit on top
  if (hasCounter && !lowDetail) {
    for (const hex of counterHexes) {
      drawCounterDetails(ctx, hex, size);
    }
    for (const hex of morselHexes) {
      drawCounterDetails(ctx, hex, size);
    }
  }

  // On counter maps, every food/crust island casts a soft drop shadow onto the pale stone counter
  if (hasCounter && islandHexes.length > 0) {
    const traceAllIslands = () => {
      ctx.beginPath();
      for (const hex of islandHexes) {
        appendWobblyHexSubpath(
          ctx,
          hex,
          hexes,
          (n) => n !== undefined && !isCounterSurface(n.terrain),
          size,
          6.2,
          0.4,
          911
        );
      }
    };

    // Broad soft directional cast shadow (layered fills avoid GPU shadowBlur scratch surfaces)
    ctx.save();
    ctx.translate(7.5, 10);
    ctx.fillStyle = 'rgba(10, 14, 22, 0.20)';
    traceAllIslands();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(4.2, 5.8);
    ctx.fillStyle = 'rgba(10, 14, 22, 0.32)';
    traceAllIslands();
    ctx.fill();
    ctx.restore();

    // Tight ambient contact shadow hugging every leftover island shoreline
    ctx.save();
    ctx.translate(1.2, 2.0);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.36)';
    traceAllIslands();
    ctx.fill();
    ctx.restore();
  }

  for (const terrain of terrainOrder) {
    if (terrain === 'counter' || terrain === 'morsel') continue;
    if (!hasCounter && terrain === 'crumb') continue;
    const group = groups.get(terrain)!;
    if (group.length === 0) continue;

    // Crust & Seed Hills cast a broad soft elevation shadow downward-right before filling
    if (terrain === 'crust' || terrain === 'seed_hills') {
      const layers =
        terrain === 'crust'
          ? [
              { dx: 8.5, dy: 11, fill: 'rgba(10, 6, 3, 0.24)' },
              { dx: 4.5, dy: 6, fill: 'rgba(10, 6, 3, 0.40)' },
            ]
          : [
              { dx: 4.5, dy: 5.8, fill: 'rgba(42, 24, 6, 0.16)' },
              { dx: 2.2, dy: 3.0, fill: 'rgba(42, 24, 6, 0.24)' },
            ];
      for (const lyr of layers) {
        ctx.save();
        ctx.translate(lyr.dx, lyr.dy);
        ctx.fillStyle = lyr.fill;
        ctx.beginPath();
        for (const hex of group) {
          appendWobblyHexSubpath(
            ctx,
            hex,
            hexes,
            (n) => n !== undefined && n.terrain === terrain,
            size,
            6.2,
            0.8,
            911
          );
        }
        ctx.fill();
        ctx.restore();
      }
    }

    const stops = TERRAIN_BASE_GRADIENTS[terrain];
    const grad = ctx.createLinearGradient(
      -TERRAIN_WORLD_HALF * 0.65,
      -TERRAIN_WORLD_HALF * 0.65,
      TERRAIN_WORLD_HALF * 0.65,
      TERRAIN_WORLD_HALF * 0.65
    );
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.5, stops[1]);
    grad.addColorStop(1, stops[2]);

    ctx.fillStyle = grad;
    ctx.beginPath();
    for (const hex of group) {
      appendWobblyHexSubpath(
        ctx,
        hex,
        hexes,
        (n) => n !== undefined && n.terrain === terrain,
        size,
        6.2,
        0.5,
        911
      );
    }
    ctx.fill();
  }

  // 2. TERRAIN BLENDING — 6-10px feathered edges, elevation drop shadows, dark wet shoreline rims
  drawTerrainBlendingAndRelief(ctx, regionHexes, hexes, size, lowDetail);

  // End outer board clip BEFORE per-terrain detail clips so GPU never allocates stacked giant stencil masks
  ctx.restore();

  // 3. TERRAIN DETAILS — rich per-hex multi-layer natural textures (omitted in lowDetail strategic view)
  if (!lowDetail) {
    for (const terrain of terrainOrder) {
      if (terrain === 'counter' || terrain === 'morsel') continue;
      const group = groups.get(terrain)!;
      if (group.length === 0) continue;

      ctx.save();
      ctx.beginPath();
      for (const hex of group) {
        appendWobblyHexSubpath(
          ctx,
          hex,
          hexes,
          (n) => n !== undefined && n.terrain === terrain,
          size,
          6.2,
          0.9,
          911
        );
      }
      ctx.clip();

      if (terrain === 'crust') {
        drawContinuousSameTerrainFeatures(ctx, terrain, group, hexes, size);
      }

      for (const hex of group) {
        if (terrain === 'crumb') drawCrumbDetails(ctx, hex, size);
        else if (terrain === 'seed_hills') drawSeedHillsDetails(ctx, hex, size);
        else if (terrain === 'butter_plains') drawButterPlainsDetails(ctx, hex, size);
        else if (terrain === 'marsh') drawMarshDetails(ctx, hex, size);
        else if (terrain === 'flour_dunes') drawFlourDunesDetails(ctx, hex, size);
        else if (terrain === 'jam_sea') drawJamSeaDetails(ctx, hex, size);
        else if (terrain === 'salt_field') drawSaltFieldDetails(ctx, hex, size);
        else if (terrain === 'burnt_lands') drawBurntLandsDetails(ctx, hex, size);
        else if (terrain === 'crust') drawCrustDetails(ctx, hex, size);
      }

      if (terrain !== 'crust') {
        drawContinuousSameTerrainFeatures(ctx, terrain, group, hexes, size);
      }
      ctx.restore();
    }

    // Citric Etch broken crust shards on etched hexes
    for (const hex of regionHexes) {
      if (hex.etchedFromCrust && hex.terrain !== 'crust') {
        drawEtchedCrustHex(ctx, hex, size);
      }
    }
  }

  // Morsels: draw one small 3D golden crumb with cast shadow on the pale stone (both detail levels)
  for (const hex of morselHexes) {
    drawMorselCrumb(ctx, hex, size, lowDetail);
  }
  for (const hex of regionHexes) {
    if (!breadMorselKeys.has(hex.key) || hex.morselEaten) continue;
    drawMorselCrumb(ctx, hex, size, lowDetail);
    drawMorselSpores(ctx, hex, size);
  }

  // 4. FAINT DARK HEX GRID — 1px, 12% opacity, darker than terrain (never white)
  ctx.save();
  ctx.strokeStyle = 'rgba(18, 12, 8, 0.12)';
  ctx.lineWidth = 1.0 / pixelScale;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const hex of regionHexes) {
    const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
    // Draw each shared edge cleanly once (edges 0, 1, 2) plus boundary edges (3, 4, 5 if no neighbor)
    for (let i = 0; i < 6; i++) {
      const dir = HEX_DIRECTIONS[i];
      const hasNb = hexes.has(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (hasNb && i >= 3) continue;
      const c1 = UNIT_CORNERS[i];
      const c2 = UNIT_CORNERS[(i + 1) % 6];
      ctx.moveTo(cx + c1.x * size, cy + c1.y * size);
      ctx.lineTo(cx + c2.x * size, cy + c2.y * size);
    }
  }
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/**
 * Bakes the full-detail bread landscape into a 2x2 grid of sub-1024px tiles
 * (each tile ~978x978 px with 8 world-unit bleed padding for seamless zoomed blitting).
 */
export function renderStaticTerrainTiles(
  hexes: Map<string, HexTile>
): TerrainTile[] {
  const pixelScale = TERRAIN_PIXEL_SCALE;
  const pad = TERRAIN_TILE_PAD_WORLD;
  const quadrants: ReadonlyArray<{
    worldMinX: number;
    worldMinY: number;
    worldMaxX: number;
    worldMaxY: number;
  }> = [
    { worldMinX: -TERRAIN_WORLD_HALF, worldMinY: -TERRAIN_WORLD_HALF, worldMaxX: 0, worldMaxY: 0 },
    { worldMinX: 0, worldMinY: -TERRAIN_WORLD_HALF, worldMaxX: TERRAIN_WORLD_HALF, worldMaxY: 0 },
    { worldMinX: -TERRAIN_WORLD_HALF, worldMinY: 0, worldMaxX: 0, worldMaxY: TERRAIN_WORLD_HALF },
    { worldMinX: 0, worldMinY: 0, worldMaxX: TERRAIN_WORLD_HALF, worldMaxY: TERRAIN_WORLD_HALF },
  ];

  const tiles: TerrainTile[] = [];
  for (const q of quadrants) {
    const padMinX = q.worldMinX - pad;
    const padMinY = q.worldMinY - pad;
    const canvasW = Math.ceil((q.worldMaxX - q.worldMinX + pad * 2) * pixelScale);
    const canvasH = Math.ceil((q.worldMaxY - q.worldMinY + pad * 2) * pixelScale);
    const padMaxX = padMinX + canvasW / pixelScale;
    const padMaxY = padMinY + canvasH / pixelScale;

    const canvas = bakeCanvas(canvasW, canvasH, (ctx) =>
      renderTerrainIntoContext(
        ctx,
        hexes,
        false,
        pixelScale,
        padMinX,
        padMinY,
        padMaxX,
        padMaxY
      )
    );

    tiles.push({
      canvas,
      worldMinX: q.worldMinX,
      worldMinY: q.worldMinY,
      worldMaxX: q.worldMaxX,
      worldMaxY: q.worldMaxY,
      padMinX,
      padMinY,
      padMaxX,
      padMaxY,
      pixelScale,
    });
  }
  return tiles;
}

/**
 * Bakes the entire continuous bread landscape once into a single offscreen HTMLCanvasElement.
 * Used for the zoomed-out strategic layer (~952x952) and blurred StartScreen backdrop.
 */
export function renderStaticTerrainCanvas(
  hexes: Map<string, HexTile>,
  options: TerrainRenderOptions = {}
): HTMLCanvasElement {
  const lowDetail = options.lowDetail ?? false;
  const pixelScale = lowDetail ? STRATEGIC_TERRAIN_PIXEL_SCALE : TERRAIN_PIXEL_SCALE;
  const canvasSize = lowDetail ? STRATEGIC_TERRAIN_CANVAS_SIZE : TERRAIN_CANVAS_SIZE;
  return bakeCanvas(canvasSize, canvasSize, (ctx) =>
    renderTerrainIntoContext(
      ctx,
      hexes,
      lowDetail,
      pixelScale,
      -TERRAIN_WORLD_HALF,
      -TERRAIN_WORLD_HALF,
      TERRAIN_WORLD_HALF,
      TERRAIN_WORLD_HALF
    )
  );
}

/**
 * Lightweight live terrain accents drawn on top of the static offscreen terrain canvas:
 * - Jam Sea slow moving glossy shine
 * - Marsh gentle bubble shimmer
 * - Salt Field twinkling crystal glints
 * - Burnt Lands subtle ember breathe
 */
export function drawAnimatedTerrainAccents(
  ctx: CanvasRenderingContext2D,
  hexes: Map<string, HexTile>,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  now: number,
  reducedMotion: boolean
): void {
  const size = CONFIG.hexSize;

  for (const hex of hexes.values()) {
    if (
      hex.terrain !== 'jam_sea' &&
      hex.terrain !== 'salt_field' &&
      hex.terrain !== 'burnt_lands' &&
      hex.terrain !== 'marsh'
    ) {
      continue;
    }

    const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
    if (cx < minX || cx > maxX || cy < minY || cy > maxY) continue;

    if (hex.terrain === 'jam_sea') {
      const phase = hex.q * 0.7 + hex.r * 1.1;
      const t = reducedMotion ? 0 : now * 0.00055;
      const sx = cx + Math.sin(t + phase) * size * 0.22 - size * 0.1;
      const sy = cy + Math.cos(t * 0.8 + phase) * size * 0.14 - size * 0.1;
      const alpha = 0.12 + 0.1 * (0.5 + 0.5 * Math.sin(t * 1.4 + phase));

      ctx.save();
      ctx.fillStyle = `rgba(255, 224, 236, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, size * 0.3, size * 0.09, -0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (hex.terrain === 'marsh') {
      const phase = hex.q * 1.1 + hex.r * 0.8;
      const cycle = reducedMotion ? 0.5 : ((now * 0.00045 + phase) % 1 + 1) % 1;
      const fade = Math.sin(cycle * Math.PI);
      if (fade < 0.08) continue;
      const bx = cx + Math.sin(phase * 3.1) * size * 0.32;
      const by = cy + Math.cos(phase * 2.3) * size * 0.28;
      const br = size * (0.04 + cycle * 0.06);
      ctx.save();
      ctx.strokeStyle = `rgba(182, 246, 240, ${(fade * 0.35).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (hex.terrain === 'salt_field') {
      const rng = createFeatureRng(hashHexSeed(hex, 307));
      for (let i = 0; i < 2; i++) {
        const gx = cx + (rng() - 0.5) * size * 0.95;
        const gy = cy + (rng() - 0.5) * size * 0.95;
        const period = 0.0016 + rng() * 0.002;
        const offset = rng() * Math.PI * 2;
        const raw = reducedMotion
          ? 0.35
          : Math.max(0, Math.sin(now * period + offset));
        const twinkle = Math.pow(raw, 6);
        if (twinkle < 0.1) continue;

        const arm = size * (0.05 + 0.08 * twinkle);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(twinkle * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(gx - arm, gy);
        ctx.lineTo(gx + arm, gy);
        ctx.moveTo(gx, gy - arm);
        ctx.lineTo(gx, gy + arm);
        ctx.stroke();
        ctx.restore();
      }
    } else if (hex.terrain === 'burnt_lands') {
      const phase = hex.q * 1.3 - hex.r * 0.9;
      const glow = reducedMotion
        ? 0.1
        : 0.05 + 0.11 * (0.5 + 0.5 * Math.sin(now * 0.0022 + phase));
      const eg = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 0.62);
      eg.addColorStop(0, `rgba(255, 118, 32, ${glow.toFixed(3)})`);
      eg.addColorStop(1, 'rgba(255, 80, 18, 0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Renders a single hex terrain swatch using the exact same base gradients and
 * multi-layer detail painters used on the live map (used by the Field Guide).
 */
export function drawTerrainSwatch(
  ctx: CanvasRenderingContext2D,
  terrain: TerrainType,
  width: number,
  height: number
): void {
  const cx = width / 2;
  const cy = height / 2;
  const size = Math.min(width, height) * 0.48;
  const sampleHex: HexTile = {
    q: 0,
    r: 0,
    key: '0,0',
    terrain,
    owned: false,
    owner: null,
    isCapital: false,
    capitalOf: null,
    shade: 0,
    district: null,
  };

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.translate(cx, cy);

  traceHexPath(ctx, 0, 0, size);
  ctx.save();
  ctx.clip();

  const baseTerrain: TerrainType = terrain === 'morsel' ? 'counter' : terrain;
  const stops = TERRAIN_BASE_GRADIENTS[baseTerrain];
  const grad = ctx.createLinearGradient(-size, -size, size, size);
  grad.addColorStop(0, stops[0]);
  grad.addColorStop(0.5, stops[1]);
  grad.addColorStop(1, stops[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(-size * 1.2, -size * 1.2, size * 2.4, size * 2.4);

  if (terrain === 'crumb') drawCrumbDetails(ctx, sampleHex, size);
  else if (terrain === 'seed_hills') drawSeedHillsDetails(ctx, sampleHex, size);
  else if (terrain === 'butter_plains') drawButterPlainsDetails(ctx, sampleHex, size);
  else if (terrain === 'marsh') drawMarshDetails(ctx, sampleHex, size);
  else if (terrain === 'flour_dunes') drawFlourDunesDetails(ctx, sampleHex, size);
  else if (terrain === 'jam_sea') drawJamSeaDetails(ctx, sampleHex, size);
  else if (terrain === 'salt_field') drawSaltFieldDetails(ctx, sampleHex, size);
  else if (terrain === 'burnt_lands') drawBurntLandsDetails(ctx, sampleHex, size);
  else if (terrain === 'crust') drawCrustDetails(ctx, sampleHex, size);
  else if (terrain === 'counter') drawCounterDetails(ctx, sampleHex, size);
  else if (terrain === 'morsel') {
    drawCounterDetails(ctx, sampleHex, size);
    drawMorselCrumb(ctx, sampleHex, size, false);
  }

  ctx.restore();

  // Crisp subtle edge matching the board's dark hex rim
  traceHexPath(ctx, 0, 0, size);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

