/**
 * Buildings, Capitals and nests are hundreds of small curves and gradients that only sway a little.
 * Each one is kept as a small bitmap at screen resolution and repainted a few times a second, so
 * a frame costs one image copy per structure instead of the whole drawing.
 */
import { CONFIG } from './rules';
import { releaseCanvas } from './drawTerrain';

/** World distance from the centre of a structure that its drawing never crosses (measured: 1.03 hexes). */
const REACH = CONFIG.hexSize * 1.12;
/** While zooming, a bitmap painted for another zoom is stretched for this long, then repainted. */
const STRETCH_MS = 150;
/** Bitmaps corrected for a new zoom or position per frame, so a pan never ends in one long frame. */
const CORRECT_PER_FRAME = 8;
const DROP_UNUSED_MS = 1500;

interface Sprite {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  sig: string;
  scale: number;
  half: number;
  /** Where inside a device pixel the centre sat when this was painted. */
  fx: number;
  fy: number;
  paintedAt: number;
  usedAt: number;
}

export class StructureSprites {
  /** False while a bitmap on screen still waits to be repainted sharp for the current camera. */
  sharp = true;
  private sprites = new Map<string, Sprite>();
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private now = 0;
  private moving = false;
  private corrections = 0;

  /** `scale` is device pixels per world unit; ox, oy the device position of the world origin. */
  begin(scale: number, ox: number, oy: number, now: number): void {
    this.moving = scale !== this.scale || ox !== this.ox || oy !== this.oy;
    this.corrections = CORRECT_PER_FRAME;
    this.scale = scale;
    this.ox = ox;
    this.oy = oy;
    this.now = now;
    this.sharp = true;
  }

  /**
   * Draws the structure centred on world (x, y). `sig` names everything that changes its look at
   * once; `everyMs` is how often its slow sway is redrawn (0 = it does not move).
   */
  draw(
    ctx: CanvasRenderingContext2D,
    key: string,
    sig: string,
    x: number,
    y: number,
    everyMs: number,
    paint: (ctx: CanvasRenderingContext2D) => void
  ): void {
    const s = this.scale;
    const dx = this.ox + x * s;
    const dy = this.oy + y * s;
    const ix = Math.floor(dx);
    const iy = Math.floor(dy);
    const fits = (p: Sprite) =>
      p.scale === s && Math.abs(p.fx - (dx - ix)) < 0.02 && Math.abs(p.fy - (dy - iy)) < 0.02;

    let sp = this.sprites.get(key);
    let stale = !sp || sp.sig !== sig || sp.canvas.width <= 0;
    if (sp && !stale) {
      const age = this.now - sp.paintedAt;
      if (everyMs > 0 && age >= everyMs) {
        stale = true;
      } else if (!fits(sp) && (sp.scale === s ? !this.moving : age >= STRETCH_MS)) {
        stale = this.corrections-- > 0;
      }
    }
    if (!sp || stale) {
      const half = Math.ceil(REACH * s) + 1;
      if (!sp) {
        const canvas = document.createElement('canvas');
        const own = canvas.getContext('2d');
        if (!own) {
          paint(ctx);
          return;
        }
        // Spread first repaints out, or every structure would come due on the same frame
        const spread = (this.sprites.size % 4) * 0.25 * everyMs;
        sp = { canvas, ctx: own, sig, scale: s, half: 0, fx: 0, fy: 0, paintedAt: this.now - spread, usedAt: 0 };
        this.sprites.set(key, sp);
      } else {
        sp.paintedAt = this.now;
      }
      if (sp.half !== half || sp.canvas.width <= 0) {
        sp.canvas.width = half * 2 + 1;
        sp.canvas.height = half * 2 + 1;
      } else {
        sp.ctx.setTransform(1, 0, 0, 1, 0, 0);
        sp.ctx.clearRect(0, 0, sp.canvas.width, sp.canvas.height);
      }
      sp.sig = sig;
      sp.scale = s;
      sp.half = half;
      sp.fx = dx - ix;
      sp.fy = dy - iy;
      sp.ctx.setTransform(s, 0, 0, s, half + sp.fx - x * s, half + sp.fy - y * s);
      paint(sp.ctx);
    }
    sp.usedAt = this.now;
    if (!fits(sp)) this.sharp = false;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (sp.scale === s) {
      // Whole pixels keep it crisp while the board slides
      ctx.drawImage(sp.canvas, Math.round(dx - sp.fx) - sp.half, Math.round(dy - sp.fy) - sp.half);
    } else {
      const k = s / sp.scale;
      const w = sp.canvas.width * k;
      ctx.drawImage(sp.canvas, dx - (sp.half + sp.fx) * k, dy - (sp.half + sp.fy) * k, w, w);
    }
    ctx.restore();
  }

  /** Frees the bitmaps of structures that left the screen or the game. */
  end(): void {
    for (const [key, sp] of this.sprites) {
      if (this.now - sp.usedAt <= DROP_UNUSED_MS) continue;
      releaseCanvas(sp.canvas);
      this.sprites.delete(key);
    }
  }

  clear(): void {
    for (const sp of this.sprites.values()) releaseCanvas(sp.canvas);
    this.sprites.clear();
  }
}
