/** Map marks (what can I do / what threatens me) and short event effects, in world coordinates. */
import { CONFIG, HexTile, MoldId } from './rules';
import { SQRT3, UNIT_CORNERS, axialToPixel, traceHexPath } from './drawTerrain';
import { MOLD_SKINS } from './moldBody';
import { ConquestMark, DangerMark } from './conquestMarks';

const SIZE = CONFIG.hexSize;
const APOTHEM = (SIZE * SQRT3) / 2;
const TAU = Math.PI * 2;
const DANGER = '#ff5340';

export interface View {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  scale: number;
}

function visible(v: View, x: number, y: number): boolean {
  return x >= v.minX && x <= v.maxX && y >= v.minY && y <= v.maxY;
}

function keyToPixel(key: string): { x: number; y: number } {
  const [q, r] = key.split(',');
  return axialToPixel(Number(q), Number(r), SIZE);
}

// ---------------------------------------------------------------------------------------------
// Marks
// ---------------------------------------------------------------------------------------------

/** Corner brackets: says "open" without boxing every hex in. */
export function drawClaimable(
  ctx: CanvasRenderingContext2D,
  keys: ReadonlySet<string>,
  mold: MoldId,
  view: View,
  pulse: number,
  strong: boolean
): void {
  const r = SIZE * 0.84;
  const arm = 0.24;
  ctx.beginPath();
  for (const key of keys) {
    const { x, y } = keyToPixel(key);
    if (!visible(view, x, y)) continue;
    for (let i = 0; i < 6; i++) {
      const c = UNIT_CORNERS[i];
      const a = UNIT_CORNERS[(i + 5) % 6];
      const b = UNIT_CORNERS[(i + 1) % 6];
      ctx.moveTo(x + (c.x + (a.x - c.x) * arm) * r, y + (c.y + (a.y - c.y) * arm) * r);
      ctx.quadraticCurveTo(
        x + c.x * r,
        y + c.y * r,
        x + (c.x + (b.x - c.x) * arm) * r,
        y + (c.y + (b.y - c.y) * arm) * r
      );
    }
  }
  const skin = MOLD_SKINS[mold];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = skin.outline;
  ctx.globalAlpha = strong ? 0.9 : 0.62;
  ctx.lineWidth = strong ? 6.4 : 5;
  ctx.stroke();
  ctx.strokeStyle = strong ? skin.rim : skin.young;
  ctx.globalAlpha = strong ? 0.75 + 0.25 * pulse : 0.72 + 0.28 * pulse;
  ctx.lineWidth = strong ? 3.8 : 3;
  ctx.stroke();
  ctx.restore();
}

export function drawConquestTargets(
  ctx: CanvasRenderingContext2D,
  marks: readonly ConquestMark[],
  playerMold: MoldId,
  justLost: ReadonlySet<string>,
  view: View,
  pulse: number
): void {
  const skin = MOLD_SKINS[playerMold];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const m of marks) {
    const { x, y } = keyToPixel(m.key);
    if (!visible(view, x, y)) continue;

    if (m.kind === 'take') {
      traceHexPath(ctx, x, y, SIZE * 0.86);
      ctx.fillStyle = skin.rim;
      ctx.globalAlpha = 0.1 + 0.12 * pulse;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(8, 8, 12, 0.85)';
      ctx.lineWidth = 6;
      ctx.stroke();
      // Red when it was yours a moment ago: take it back
      ctx.strokeStyle = justLost.has(m.key) ? DANGER : skin.rim;
      ctx.lineWidth = 2.8 + pulse * 0.6;
      ctx.stroke();
    }

    // The mark sits on the front line, on the side you would push from
    const bx = x - m.dx * (APOTHEM - 9);
    const by = y - m.dy * (APOTHEM - 9);
    if (m.kind === 'short') {
      drawMissingPips(ctx, bx, by, m.missing);
    } else {
      const go = m.kind === 'take';
      const nudge = go ? pulse * 2.2 : 0;
      drawPushToken(ctx, bx + m.dx * nudge, by + m.dy * nudge, m.dx, m.dy, playerMold, go);
    }
  }
  ctx.restore();
}

/** Your own spore, pale rim and all, with an arrow into the enemy hex. Hollow when Sugar is short. */
function drawPushToken(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  mold: MoldId,
  ready: boolean
): void {
  const skin = MOLD_SKINS[mold];
  const r = ready ? 13 : 10.5;
  const fill = (rad: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, TAU);
    ctx.fill();
  };
  fill(r + 3.4, 'rgba(6, 6, 10, 0.9)');
  fill(r + 1.7, skin.rim);
  fill(r, ready ? skin.deep : 'rgba(14, 14, 20, 0.96)');
  const s = r * 0.52;
  ctx.beginPath();
  ctx.moveTo(x - dx * s - dy * s, y - dy * s + dx * s);
  ctx.lineTo(x + dx * s * 0.95, y + dy * s * 0.95);
  ctx.lineTo(x - dx * s + dy * s, y - dy * s - dx * s);
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = ready ? 1 : 0.6;
  ctx.lineWidth = ready ? 4 : 2.8;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Empty hex sockets: how many more hexes' worth of push this one needs. */
function drawMissingPips(ctx: CanvasRenderingContext2D, x: number, y: number, missing: number): void {
  const r = 5.4;
  const step = 12.6;
  const half = ((missing - 1) * step) / 2;
  ctx.lineWidth = r * 2 + 6.4;
  ctx.strokeStyle = 'rgba(8, 8, 13, 0.86)';
  ctx.beginPath();
  ctx.moveTo(x - half, y);
  ctx.lineTo(x + half + 0.01, y);
  ctx.stroke();
  ctx.strokeStyle = '#f4efe2';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < missing; i++) {
    traceHexPath(ctx, x - half + i * step, y, r);
    ctx.stroke();
  }
}

/** Red teeth biting in along the edges a rival could push through next turn. */
export function drawDanger(
  ctx: CanvasRenderingContext2D,
  marks: readonly DangerMark[],
  view: View,
  pulse: number
): void {
  if (marks.length === 0) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const m of marks) {
    const { x, y } = keyToPixel(m.key);
    if (!visible(view, x, y)) continue;
    for (const i of m.edges) {
      const a = (Math.PI / 3) * i;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      const bx = x + nx * (APOTHEM - 3);
      const by = y + ny * (APOTHEM - 3);
      const reach = 14 + pulse * 2.5;
      ctx.moveTo(bx - ny * 9, by + nx * 9);
      ctx.quadraticCurveTo(bx - nx * 5 - ny * 2.5, by - ny * 5 + nx * 2.5, bx - nx * reach, by - ny * reach);
      ctx.quadraticCurveTo(bx - nx * 5 + ny * 2.5, by - ny * 5 - nx * 2.5, bx + ny * 9, by - nx * 9);
      ctx.closePath();
    }
  }
  ctx.strokeStyle = 'rgba(20, 2, 4, 0.8)';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.fillStyle = DANGER;
  ctx.globalAlpha = 0.78 + 0.22 * pulse;
  ctx.fill();
  ctx.restore();
}

export function drawLock(ctx: CanvasRenderingContext2D, x: number, y: number, strong: boolean): void {
  const w = 12;
  const h = 9.5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalAlpha = strong ? 1 : 0.72;
  const body = (grow: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.6 + grow * 2;
    ctx.beginPath();
    ctx.moveTo(x - 3.7, y);
    ctx.lineTo(x - 3.7, y - 2.5);
    ctx.arc(x, y - 2.5, 3.7, Math.PI, 0);
    ctx.lineTo(x + 3.7, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(x - w / 2 - grow, y - grow, w + grow * 2, h + grow * 2, 2.4 + grow);
    ctx.fill();
  };
  body(1.9, 'rgba(12, 9, 12, 0.72)');
  body(0, '#f6f1e6');
  ctx.fillStyle = 'rgba(12, 9, 12, 0.85)';
  ctx.beginPath();
  ctx.arc(x, y + h * 0.48, 1.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** A hex you lost: an open red wound that stays on the map for your next turn. */
export function drawLostScars(
  ctx: CanvasRenderingContext2D,
  keys: Iterable<string>,
  view: View,
  pulse: number
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const key of keys) {
    const { x, y } = keyToPixel(key);
    if (!visible(view, x, y)) continue;
    traceHexPath(ctx, x, y, SIZE * 0.8);
    ctx.setLineDash([SIZE * 0.5, SIZE * 0.3]);
    ctx.lineDashOffset = -SIZE * 0.15;
    ctx.strokeStyle = 'rgba(20, 2, 4, 0.8)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = DANGER;
    ctx.globalAlpha = 0.75 + 0.25 * pulse;
    ctx.lineWidth = 3.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Leeched hexes: the mat goes pale and sickly; dots count how many leeches feed on it. */
export function drawLeeched(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  stacks: number,
  detail: boolean,
  hasCell: boolean
): void {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, SIZE * 0.2, x, y, SIZE);
  g.addColorStop(0, 'rgba(255, 226, 206, 0.42)');
  g.addColorStop(0.7, 'rgba(226, 92, 78, 0.3)');
  g.addColorStop(1, 'rgba(180, 30, 40, 0)');
  ctx.fillStyle = g;
  traceHexPath(ctx, x, y, SIZE);
  ctx.fill();
  const step = 7.4;
  const y0 = y + SIZE * 0.66;
  const x0 = x - ((stacks - 1) * step) / 2;
  for (const [r, color] of [
    [4, 'rgba(18, 4, 8, 0.85)'],
    [2.6, '#ff7466'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < stacks && !hasCell; i++) {
      ctx.moveTo(x0 + i * step + r, y0);
      ctx.arc(x0 + i * step, y0, r, 0, TAU);
    }
    ctx.fill();
  }
  if (detail) {
    ctx.font = `800 ${Math.round(SIZE * 0.4)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(18, 4, 8, 0.9)';
    ctx.strokeText('\u00bd', x, y - SIZE * 0.52);
    ctx.fillStyle = '#ffd9d2';
    ctx.fillText('\u00bd', x, y - SIZE * 0.52);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Event effects: small dot bursts, all under 0.6 s
// ---------------------------------------------------------------------------------------------

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  fill: string;
  rim: string;
  start: number;
  life: number;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  color: string;
  start: number;
  life: number;
}

const MAX_MOTES = 160;

export class BoardFx {
  private motes: Mote[] = [];
  private rings: Ring[] = [];

  get active(): boolean {
    return this.motes.length > 0 || this.rings.length > 0;
  }

  clear(): void {
    this.motes = [];
    this.rings = [];
  }

  private burst(
    x: number,
    y: number,
    count: number,
    speed: number,
    spread: number,
    r: number,
    fill: string,
    rim: string,
    start: number,
    life: number
  ): void {
    for (let i = 0; i < count && this.motes.length < MAX_MOTES; i++) {
      const a = (i / count) * TAU + Math.random() * 0.7;
      const s = speed * (0.55 + Math.random() * 0.7);
      this.motes.push({
        x: x + Math.cos(a) * spread * Math.random(),
        y: y + Math.sin(a) * spread * Math.random(),
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        r: r * (0.6 + Math.random() * 0.7),
        fill,
        rim,
        start: start + Math.random() * 60,
        life: life * (0.75 + Math.random() * 0.25),
      });
    }
  }

  /** A few loose spores shaken off as the mat closes over a new hex. */
  claim(key: string, mold: MoldId, dir: { x: number; y: number }, now: number): void {
    this.throwAlong(key, MOLD_SKINS[mold], dir, 7, 46, 3, now + 130);
  }

  /** The losing mold breaks into dots, pushed away by the winner. */
  clash(key: string, loser: MoldId, dir: { x: number; y: number }, now: number): void {
    this.throwAlong(key, MOLD_SKINS[loser], dir, 16, 92, 4.8, now + 40);
  }

  private throwAlong(
    key: string,
    skin: { body: string; rim: string },
    dir: { x: number; y: number },
    count: number,
    speed: number,
    r: number,
    now: number
  ): void {
    const { x, y } = keyToPixel(key);
    for (let i = 0; i < count && this.motes.length < MAX_MOTES; i++) {
      const across = ((i + 0.5) / count - 0.5) * SIZE * 1.5;
      const along = (Math.random() - 0.6) * SIZE;
      const a = Math.atan2(dir.y, dir.x) + (Math.random() - 0.5) * (dir.x || dir.y ? 1.5 : TAU);
      const s = speed * (0.5 + Math.random() * 0.8);
      this.motes.push({
        x: x + dir.x * along - dir.y * across,
        y: y + dir.y * along + dir.x * across,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        r: r * (0.45 + Math.random() * 0.75),
        fill: skin.body,
        rim: skin.rim,
        start: now + ((along / SIZE + 0.6) / 1) * 170,
        life: 330 + Math.random() * 60,
      });
    }
  }

  lost(key: string, now: number): void {
    const { x, y } = keyToPixel(key);
    this.rings.push({ x, y, r0: SIZE * 1.9, r1: SIZE * 0.8, color: DANGER, start: now, life: 520 });
  }

  pop(key: string, big: boolean, now: number): void {
    const { x, y } = keyToPixel(key);
    this.burst(x, y, big ? 16 : 10, big ? 86 : 66, 10, big ? 5 : 3.8, '#9ccc1c', '#f3ffb0', now, 460);
    this.rings.push({ x, y, r0: 8, r1: SIZE * (big ? 1.2 : 0.85), color: '#e2ff7a', start: now, life: 340 });
  }

  /** Income rising off the land at the start of your turn. */
  income(hexes: readonly HexTile[], colorOf: (h: HexTile) => string | null, view: View, now: number): void {
    const list = hexes.filter((h) => {
      const p = axialToPixel(h.q, h.r, SIZE);
      return visible(view, p.x, p.y);
    });
    const stride = Math.max(1, Math.ceil(list.length / 34));
    for (let i = 0; i < list.length && this.motes.length < MAX_MOTES; i += stride) {
      const color = colorOf(list[i]);
      if (!color) continue;
      const p = axialToPixel(list[i].q, list[i].r, SIZE);
      this.motes.push({
        x: p.x + (Math.random() - 0.5) * 16,
        y: p.y + 4,
        vx: (Math.random() - 0.5) * 12,
        vy: -58,
        r: 4,
        fill: color,
        rim: '#fffdf2',
        start: now + Math.random() * 130,
        life: 450,
      });
    }
  }

  draw(ctx: CanvasRenderingContext2D, now: number, view: View): void {
    if (!this.active) return;
    this.motes = this.motes.filter((m) => now < m.start + m.life);
    this.rings = this.rings.filter((r) => now < r.start + r.life);
    ctx.save();
    for (const r of this.rings) {
      if (now < r.start || !visible(view, r.x, r.y)) continue;
      const t = (now - r.start) / r.life;
      const e = 1 - (1 - t) * (1 - t);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, TAU);
      ctx.globalAlpha = (1 - t) * 0.95;
      ctx.strokeStyle = 'rgba(10, 6, 8, 0.7)';
      ctx.lineWidth = 9 * (1 - t) + 2;
      ctx.stroke();
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 5.5 * (1 - t) + 1;
      ctx.stroke();
    }
    for (const m of this.motes) {
      if (now < m.start) continue;
      const t = (now - m.start) / m.life;
      const k = (1 - Math.pow(1 - t, 2.2)) * (m.life / 1000);
      const x = m.x + m.vx * k;
      const y = m.y + m.vy * k;
      if (!visible(view, x, y)) continue;
      const r = m.r * (t < 0.2 ? 0.5 + t * 2.5 : 1 - (t - 0.2) * 0.75);
      ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
      ctx.fillStyle = 'rgba(10, 6, 8, 0.7)';
      ctx.beginPath();
      ctx.arc(x, y, r + 2.1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = m.rim;
      ctx.beginPath();
      ctx.arc(x, y, r + 1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = m.fill;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
