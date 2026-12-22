/**
 * Cached canvas holding both colony mats, plus the short transitions between two board states.
 *
 * When hexes change hands the affected rectangle is baked once into an "after" picture, then the
 * cached canvas blends from the old picture to the new one through a growing blob mask. A running
 * transition therefore costs a few small image copies per frame, whatever the board size.
 */
import { AxialCoord, CONFIG, ColonyId, HEX_DIRECTIONS, HexTile, MoldId, TraitId, hexKey } from './rules';
import {
  TERRAIN_CANVAS_SIZE,
  TERRAIN_PIXEL_SCALE,
  TERRAIN_WORLD_HALF,
  axialToPixel,
  createFeatureRng,
  hashHexSeed,
  releaseCanvas,
} from './drawTerrain';
import { LeechWound, WorldRect, cordEdges, paintColonies } from './moldBody';

export interface MoldScene {
  hexes: Map<string, HexTile>;
  playerMold: MoldId;
  rivalMold: MoldId;
  playerTraits: readonly TraitId[];
  rivalTraits: readonly TraitId[];
  playerCapital: AxialCoord;
  rivalCapital: AxialCoord;
  leeched?: ReadonlyMap<string, LeechWound>;
}

export type ChangeKind = 'grow' | 'take' | 'die';

export interface HexChange {
  key: string;
  kind: ChangeKind;
}

interface Blob {
  x: number;
  y: number;
  r: number;
  /** 0..1 moment inside the transition when this blob starts to open. */
  born: number;
}

interface Patch {
  px: number;
  py: number;
  w: number;
  h: number;
  before: HTMLCanvasElement;
  after: HTMLCanvasElement;
  blend: HTMLCanvasElement;
  blobs: Blob[];
  start: number;
  duration: number;
}

export const MOLD_CHANGE_MS: Record<ChangeKind, number> = { grow: 460, take: 600, die: 520 };

const HALO_SIZE = 176;
/** World distance around a changed hex whose pixels can differ after the change. */
const CHANGE_REACH = CONFIG.hexSize * 3.35;
const MAX_ANIMATED_HEXES = 26;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function bakeRect(ctx: CanvasRenderingContext2D, scene: MoldScene, rect: WorldRect): void {
  const { hexes } = scene;
  paintColonies(
    ctx,
    hexes,
    {
      player: {
        mold: scene.playerMold,
        traits: scene.playerTraits,
        capitalKey: hexKey(scene.playerCapital.q, scene.playerCapital.r),
      },
      rival: {
        mold: scene.rivalMold,
        traits: scene.rivalTraits,
        capitalKey: hexKey(scene.rivalCapital.q, scene.rivalCapital.r),
      },
    },
    rect,
    scene.leeched
  );
}

export class MoldLayer {
  canvas: HTMLCanvasElement | null = null;
  /** Tiny blurred copy of the mats, drawn underneath as a breathing stain on the bread. */
  halo: HTMLCanvasElement | null = null;
  private patches: Patch[] = [];
  private cordSig = '';

  get usable(): boolean {
    return !!this.canvas && this.canvas.width > 0 && this.canvas.height > 0;
  }

  get animating(): boolean {
    return this.patches.length > 0;
  }

  release(): void {
    this.dropPatches();
    releaseCanvas(this.canvas);
    releaseCanvas(this.halo);
    this.canvas = null;
    this.halo = null;
  }

  rebuild(scene: MoldScene): void {
    this.dropPatches();
    if (!this.usable) this.canvas = makeCanvas(TERRAIN_CANVAS_SIZE, TERRAIN_CANVAS_SIZE);
    const ctx = this.canvas!.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, TERRAIN_CANVAS_SIZE, TERRAIN_CANVAS_SIZE);
    ctx.save();
    ctx.scale(TERRAIN_PIXEL_SCALE, TERRAIN_PIXEL_SCALE);
    ctx.translate(TERRAIN_WORLD_HALF, TERRAIN_WORLD_HALF);
    bakeRect(ctx, scene, {
      minX: -TERRAIN_WORLD_HALF,
      minY: -TERRAIN_WORLD_HALF,
      maxX: TERRAIN_WORLD_HALF,
      maxY: TERRAIN_WORLD_HALF,
    });
    ctx.restore();
    this.cordSig = this.cordSignature(scene);
    this.refreshHalo();
  }

  /** Bakes the changed hexes; blends them in over time when `animate` is set. */
  change(scene: MoldScene, changes: readonly HexChange[], now: number, animate: boolean): void {
    if (changes.length === 0) return;
    if (!this.usable) {
      this.rebuild(scene);
      return;
    }
    this.settle();
    // Cords run across the whole colony, so a rerouted cord needs a full redraw
    if (changes.length > MAX_ANIMATED_HEXES || this.cordSignature(scene) !== this.cordSig) {
      this.rebuild(scene);
      return;
    }

    const half = TERRAIN_WORLD_HALF;
    const groups = changes
      .map((change) => ({ change, hex: scene.hexes.get(change.key) }))
      .filter((c): c is { change: HexChange; hex: HexTile } => !!c.hex)
      .map(({ change, hex }) => {
        const p = axialToPixel(hex.q, hex.r, CONFIG.hexSize);
        return {
          rect: {
            minX: Math.max(-half, p.x - CHANGE_REACH),
            minY: Math.max(-half, p.y - CHANGE_REACH),
            maxX: Math.min(half, p.x + CHANGE_REACH),
            maxY: Math.min(half, p.y + CHANGE_REACH),
          },
          hexes: [{ change, hex }],
        };
      });
    // Overlapping areas become one patch, so no pixel is ever owned by two transitions
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i].rect;
        const b = groups[j].rect;
        if (a.minX >= b.maxX || b.minX >= a.maxX || a.minY >= b.maxY || b.minY >= a.maxY) continue;
        a.minX = Math.min(a.minX, b.minX);
        a.minY = Math.min(a.minY, b.minY);
        a.maxX = Math.max(a.maxX, b.maxX);
        a.maxY = Math.max(a.maxY, b.maxY);
        groups[i].hexes.push(...groups[j].hexes);
        groups.splice(j, 1);
        j = i;
      }
    }

    const area = groups.reduce(
      (n, g) => n + (g.rect.maxX - g.rect.minX) * (g.rect.maxY - g.rect.minY),
      0
    );
    // Three pictures per patch: stay small enough for phone canvas memory
    if (area > half * half * 4 * 0.25) {
      this.rebuild(scene);
      return;
    }

    for (const g of groups) this.bakePatch(scene, g.rect, g.hexes, now, animate);
    if (!animate) this.refreshHalo();
  }

  /** Advances running transitions. Returns true while anything is still moving. */
  tick(now: number): boolean {
    if (this.patches.length === 0) return false;
    const ctx = this.canvas?.getContext('2d');
    if (!ctx) return false;
    const done: Patch[] = [];
    for (const p of this.patches) {
      const t = Math.max(0, (now - p.start) / p.duration);
      if (t >= 1) {
        this.finish(ctx, p);
        done.push(p);
      } else {
        blendPatch(ctx, p, t);
      }
    }
    if (done.length > 0) {
      this.patches = this.patches.filter((p) => !done.includes(p));
      if (this.patches.length === 0) this.refreshHalo();
    }
    return this.patches.length > 0;
  }

  private bakePatch(
    scene: MoldScene,
    rect: WorldRect,
    list: Array<{ change: HexChange; hex: HexTile }>,
    now: number,
    animate: boolean
  ): void {
    const s = TERRAIN_PIXEL_SCALE;
    const half = TERRAIN_WORLD_HALF;
    const px = Math.max(0, Math.floor((rect.minX + half) * s));
    const py = Math.max(0, Math.floor((rect.minY + half) * s));
    const w = Math.min(TERRAIN_CANVAS_SIZE, Math.ceil((rect.maxX + half) * s)) - px;
    const h = Math.min(TERRAIN_CANVAS_SIZE, Math.ceil((rect.maxY + half) * s)) - py;
    if (w <= 0 || h <= 0) return;
    const main = this.canvas!.getContext('2d');
    if (!main) return;

    const after = makeCanvas(w, h);
    const ctx = after.getContext('2d');
    if (!ctx) return;
    ctx.translate(-px, -py);
    ctx.scale(s, s);
    ctx.translate(half, half);
    bakeRect(ctx, scene, {
      minX: px / s - half,
      minY: py / s - half,
      maxX: (px + w) / s - half,
      maxY: (py + h) / s - half,
    });

    if (!animate) {
      main.clearRect(px, py, w, h);
      main.drawImage(after, px, py);
      releaseCanvas(after);
      return;
    }

    const before = makeCanvas(w, h);
    before.getContext('2d')?.drawImage(this.canvas!, px, py, w, h, 0, 0, w, h);
    const blobs: Blob[] = [];
    let duration = 0;
    for (const { change, hex } of list) {
      duration = Math.max(duration, MOLD_CHANGE_MS[change.kind]);
      pushBlobs(blobs, hex, change.kind, scene.hexes, px, py);
    }
    this.patches.push({
      px,
      py,
      w,
      h,
      before,
      after,
      blend: makeCanvas(w, h),
      blobs,
      start: now,
      duration,
    });
  }

  private finish(ctx: CanvasRenderingContext2D, p: Patch): void {
    ctx.clearRect(p.px, p.py, p.w, p.h);
    ctx.drawImage(p.after, p.px, p.py);
    releaseCanvas(p.before);
    releaseCanvas(p.after);
    releaseCanvas(p.blend);
  }

  /** Jumps every running transition to its end state. */
  settle(): void {
    const ctx = this.canvas?.getContext('2d');
    if (ctx) for (const p of this.patches) this.finish(ctx, p);
    this.patches = [];
  }

  private dropPatches(): void {
    for (const p of this.patches) {
      releaseCanvas(p.before);
      releaseCanvas(p.after);
      releaseCanvas(p.blend);
    }
    this.patches = [];
  }

  private refreshHalo(): void {
    if (!this.usable) return;
    if (!this.halo || this.halo.width <= 0) this.halo = makeCanvas(HALO_SIZE, HALO_SIZE);
    const ctx = this.halo.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingQuality = 'medium';
    ctx.clearRect(0, 0, HALO_SIZE, HALO_SIZE);
    ctx.drawImage(this.canvas!, 0, 0, HALO_SIZE, HALO_SIZE);
  }

  private cordSignature(scene: MoldScene): string {
    let sig = '';
    const add = (colony: ColonyId, traits: readonly TraitId[], cap: AxialCoord) => {
      if (!traits.includes('rhizomorph_cords')) return;
      for (const e of cordEdges(scene.hexes, colony, hexKey(cap.q, cap.r))) {
        sig += `${e.from.key}>${e.to.key}:${e.load}|`;
      }
    };
    add('player', scene.playerTraits, scene.playerCapital);
    add('rival', scene.rivalTraits, scene.rivalCapital);
    return sig;
  }
}

/** Unit vector pointing from the new owner's existing land into this hex (0,0 if there is none). */
export function growthDirection(
  hex: HexTile,
  hexes: Map<string, HexTile>
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const dir of HEX_DIRECTIONS) {
    if (hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r))?.owner !== hex.owner) continue;
    const p = axialToPixel(dir.q, dir.r, 1);
    x -= p.x;
    y -= p.y;
  }
  const len = Math.hypot(x, y);
  return len > 0.01 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

function pushBlobs(
  out: Blob[],
  hex: HexTile,
  kind: ChangeKind,
  hexes: Map<string, HexTile>,
  px: number,
  py: number
): void {
  const s = TERRAIN_PIXEL_SCALE;
  const size = CONFIG.hexSize;
  const c = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, 7411));

  // Growth arrives from the side where the new owner already lives
  const from = kind === 'die' ? { x: 0, y: 0 } : growthDirection(hex, hexes);

  const rings = [
    { n: 1, d: 0 },
    { n: 6, d: 0.55 },
    { n: 10, d: 1.15 },
    { n: 14, d: 1.9 },
  ];
  for (const ring of rings) {
    const a0 = rng() * Math.PI * 2;
    for (let i = 0; i < ring.n; i++) {
      const a = a0 + (i / ring.n) * Math.PI * 2 + (rng() - 0.5) * 0.4;
      const ux = Math.cos(a) * ring.d;
      const uy = Math.sin(a) * ring.d;
      const along = kind === 'die' ? 0.62 - ring.d * 0.33 : 0.3 + (ux * from.x + uy * from.y) * 0.24;
      out.push({
        x: (c.x + ux * size + TERRAIN_WORLD_HALF) * s - px,
        y: (c.y + uy * size + TERRAIN_WORLD_HALF) * s - py,
        r: size * (ring.d > 1.5 ? 0.95 : 0.62 + rng() * 0.22) * s,
        born: Math.max(0, Math.min(0.62, along + (rng() - 0.5) * 0.14)),
      });
    }
  }
}

function blendPatch(ctx: CanvasRenderingContext2D, p: Patch, t: number): void {
  const trace = (c: CanvasRenderingContext2D, ox: number, oy: number) => {
    c.beginPath();
    for (const b of p.blobs) {
      const k = Math.min(1, (t - b.born) / 0.38);
      if (k <= 0) continue;
      const r = b.r * (1 - (1 - k) * (1 - k));
      c.moveTo(b.x + ox + r, b.y + oy);
      c.arc(b.x + ox, b.y + oy, r, 0, Math.PI * 2);
    }
  };

  const bctx = p.blend.getContext('2d');
  if (!bctx) return;
  // Nothing opened yet: compositing with an empty path would leave the full "after" picture
  if (!p.blobs.some((b) => t > b.born)) {
    ctx.clearRect(p.px, p.py, p.w, p.h);
    ctx.drawImage(p.before, p.px, p.py);
    return;
  }
  bctx.globalCompositeOperation = 'copy';
  bctx.drawImage(p.after, 0, 0);
  bctx.globalCompositeOperation = 'destination-in';
  trace(bctx, 0, 0);
  bctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.rect(p.px, p.py, p.w, p.h);
  ctx.clip();
  ctx.clearRect(p.px, p.py, p.w, p.h);
  ctx.drawImage(p.before, p.px, p.py);
  ctx.globalCompositeOperation = 'destination-out';
  trace(ctx, p.px, p.py);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(p.blend, p.px, p.py);
  ctx.restore();
}

/** One-off bake for backdrops and thumbnails. The caller releases the canvas. */
export function renderStaticMoldCanvas(
  hexes: Map<string, HexTile>,
  _animatingKeys: ReadonlySet<string>,
  playerCapital: AxialCoord,
  rivalCapital: AxialCoord,
  playerTraits: readonly TraitId[],
  rivalTraits: readonly TraitId[],
  playerMold: MoldId = 'penicillium',
  rivalMold: MoldId = 'neurospora'
): HTMLCanvasElement {
  const layer = new MoldLayer();
  layer.rebuild({ hexes, playerMold, rivalMold, playerTraits, rivalTraits, playerCapital, rivalCapital });
  releaseCanvas(layer.halo);
  return layer.canvas!;
}
