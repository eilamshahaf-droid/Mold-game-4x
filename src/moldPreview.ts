import { MoldId } from './rules';
import { MOLD_SKINS, islandDepthField, paintPatch } from './moldBody';

const PREVIEW_SCALE = 1.5;
const PREVIEW_SEEDS: Record<MoldId, number> = {
  penicillium: 1000,
  neurospora: 2000,
  fusarium: 3000,
  aspergillus: 4000,
  rhizopus: 5000,
  cladosporium: 6000,
};
const cache = new Map<string, HTMLCanvasElement>();

/** Forgets the baked patches after the browser dropped canvas contents. */
export function resetMoldPreviews(): void {
  cache.clear();
}

function getPatch(mold: MoldId, width: number, height: number): HTMLCanvasElement {
  const key = `${mold}:${width}x${height}`;
  const hit = cache.get(key);
  if (hit && hit.width > 0) return hit;
  const c = document.createElement('canvas');
  c.width = Math.ceil(width * PREVIEW_SCALE);
  c.height = Math.ceil(height * PREVIEW_SCALE);
  const ctx = c.getContext('2d');
  if (ctx) {
    const zoom = PREVIEW_SCALE * 0.72;
    const ox = PREVIEW_SEEDS[mold];
    ctx.translate(c.width / 2, c.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-ox, 0);
    const halfW = c.width / 2 / zoom;
    const halfH = c.height / 2 / zoom;
    paintPatch(ctx, mold, islandDepthField(ox, 0, halfW * 0.84, halfH * 0.86), {
      minX: ox - halfW,
      minY: -halfH,
      maxX: ox + halfW,
      maxY: halfH,
    });
  }
  cache.set(key, c);
  return c;
}

/** A small living patch of one mold on bread, for the mold cards. Same surface as on the map. */
export function drawMoldPatchPreview(
  ctx: CanvasRenderingContext2D,
  mold: MoldId,
  width: number,
  height: number,
  now: number,
  reducedMotion: boolean
): void {
  const bread = ctx.createLinearGradient(0, 0, width * 0.4, height);
  bread.addColorStop(0, '#dcbd8c');
  bread.addColorStop(1, '#b48e5b');
  ctx.fillStyle = bread;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(96, 62, 30, 0.34)';
  for (let i = 0; i < 12; i++) {
    const x = ((i * 61.8) % 100) / 100;
    const y = ((i * 38.2 + 13) % 100) / 100;
    ctx.beginPath();
    ctx.ellipse(x * width, y * height, 1.4 + (i % 3), 1 + (i % 2), i, 0, Math.PI * 2);
    ctx.fill();
  }

  const breath = reducedMotion ? 0 : Math.sin(now * 0.0021) * 0.022;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(1 + breath, 1 + breath);
  ctx.drawImage(getPatch(mold, width, height), -width / 2, -height / 2, width, height);
  if (!reducedMotion) {
    ctx.fillStyle = MOLD_SKINS[mold].rim;
    for (let m = 0; m < 5; m++) {
      const t = (now * 0.00035 + m * 0.21) % 1;
      ctx.globalAlpha = Math.sin(t * Math.PI) * 0.8;
      ctx.beginPath();
      ctx.arc(Math.sin(m * 2.1 + t * 4) * width * 0.3, (0.35 - t * 0.8) * height, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
