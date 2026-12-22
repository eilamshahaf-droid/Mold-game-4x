import {
  AxialCoord,
  CONFIG,
  ColonyId,
  GameState,
  HEX_DIRECTIONS,
  HexTile,
  TraitId,
  YeastCell,
  getClaimCostForHex,
  getConquestBreakdown,
  getEnemyLeechStackCount,
  hexDistance,
  hexKey,
} from './rules';
import { axialToPixel } from './drawTerrain';
import { LeechWound, buildColonyGrid, colonyDepthField, INVADE_PUSH } from './moldBody';

interface Readout {
  missing: number;
  canConquer: boolean;
  blockedCode: string;
}

/**
 * The only place the canvas asks the rules about conquest.
 * When rules.ts exports getConquestReadout(state, key, side), the body becomes:
 *   return getConquestReadout(state, key, side);
 */
function readConquest(state: GameState, key: string, side: ColonyId): Readout {
  const bd = getConquestBreakdown(state, side, key);
  return {
    missing: Math.max(0, bd.needed - bd.support),
    canConquer: bd.canConquerWithSugar,
    blockedCode: bd.blockedCode,
  };
}

export interface ConquestMark {
  key: string;
  /** take: tap now. dear: enough push, not enough Sugar. short: `missing` push away. */
  kind: 'take' | 'dear' | 'short';
  missing: number;
  /** Unit vector from the attacker's side into the hex. */
  dx: number;
  dy: number;
}

export interface DangerMark {
  key: string;
  /** Contour of the mat along the edges that face the rival, [x, y, x, y, ...] per edge. */
  fronts: number[][];
}

export interface ConquestMarks {
  targets: ConquestMark[];
  danger: DangerMark[];
}

const MAX_MISSING_SHOWN = 2;

function facingEdges(hex: AxialCoord, hexes: Map<string, HexTile>, side: ColonyId): number[] {
  const edges: number[] = [];
  HEX_DIRECTIONS.forEach((dir, i) => {
    if (hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r))?.owner === side) edges.push(i);
  });
  return edges;
}

export function buildConquestMarks(state: GameState): ConquestMarks {
  const targets: ConquestMark[] = [];
  const danger: DangerMark[] = [];
  if (state.isGameOver) return { targets, danger };
  const depth = colonyDepthField(
    buildColonyGrid(state.hexes),
    'player',
    state.playerTraits.includes('invasive_hyphae') ? INVADE_PUSH : 0
  );
  /** Walks along an edge and finds where the mat really ends there. */
  const traceFront = (hex: HexTile, edge: number): number[] => {
    const c = axialToPixel(hex.q, hex.r, CONFIG.hexSize);
    const a = (Math.PI / 3) * edge;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    const apothem = (CONFIG.hexSize * Math.sqrt(3)) / 2;
    const pts: number[] = [];
    for (let t = -1; t <= 1.001; t += 0.2) {
      const side = t * CONFIG.hexSize * 0.5;
      let out = apothem + 8;
      while (out > apothem - 16 && depth(c.x + nx * out - ny * side, c.y + ny * out + nx * side) < 3) {
        out -= 2;
      }
      pts.push(c.x + nx * out - ny * side, c.y + ny * out + nx * side);
    }
    return pts;
  };
  for (const hex of state.hexes.values()) {
    if (hex.owner === null) continue;
    const attacker: ColonyId = hex.owner === 'rival' ? 'player' : 'rival';
    const edges = facingEdges(hex, state.hexes, attacker);
    if (edges.length === 0) continue;
    const out = readConquest(state, hex.key, attacker);
    if (out.blockedCode === 'biofilm') continue;

    if (attacker === 'rival') {
      if (out.missing === 0) danger.push({ key: hex.key, fronts: edges.map((i) => traceFront(hex, i)) });
      continue;
    }
    if (out.blockedCode === 'limit' || out.missing > MAX_MISSING_SHOWN) continue;
    let dx = 0;
    let dy = 0;
    for (const i of edges) {
      const a = (Math.PI / 3) * i;
      dx -= Math.cos(a);
      dy -= Math.sin(a);
    }
    const len = Math.hypot(dx, dy);
    if (len < 0.1) {
      const a = (Math.PI / 3) * edges[0];
      dx = -Math.cos(a);
      dy = -Math.sin(a);
    } else {
      dx /= len;
      dy /= len;
    }
    targets.push({
      key: hex.key,
      kind: out.canConquer ? 'take' : out.missing > 0 ? 'short' : 'dear',
      missing: out.missing,
      dx,
      dy,
    });
  }
  return { targets, danger };
}

/** One spot per connected patch of locked food: the hex closest to the middle of the patch. */
export function pickLockSpots(hexes: Map<string, HexTile>, locked: ReadonlySet<string>): string[] {
  const seen = new Set<string>();
  const spots: string[] = [];
  for (const start of locked) {
    if (seen.has(start)) continue;
    const first = hexes.get(start);
    if (!first) continue;
    seen.add(start);
    const patch = [first];
    for (let i = 0; i < patch.length; i++) {
      for (const dir of HEX_DIRECTIONS) {
        const k = hexKey(patch[i].q + dir.q, patch[i].r + dir.r);
        const n = hexes.get(k);
        if (!n || seen.has(k) || !locked.has(k) || n.terrain !== first.terrain) continue;
        seen.add(k);
        patch.push(n);
      }
    }
    const mq = patch.reduce((s, h) => s + h.q, 0) / patch.length;
    const mr = patch.reduce((s, h) => s + h.r, 0) / patch.length;
    const off = (h: HexTile) => {
      const dq = h.q - mq;
      const dr = h.r - mr;
      return dq * dq + dr * dr + dq * dr;
    };
    spots.push(patch.reduce((best, h) => (off(h) < off(best) ? h : best)).key);
  }
  return spots;
}

/** Leech damage per hex, with the side it comes from, so the mat can be drawn bitten there. */
export function findLeechWounds(
  hexes: Map<string, HexTile>,
  yeast: readonly YeastCell[],
  playerTraits: readonly TraitId[],
  rivalTraits: readonly TraitId[]
): Map<string, LeechWound> {
  const wounds = new Map<string, LeechWound>();
  const leeches = yeast.filter((c) => c.strain === 'leech');
  if (leeches.length === 0) return wounds;
  for (const hex of hexes.values()) {
    if (hex.owner === null || hex.terrain === 'counter') continue;
    const enemyTraits = hex.owner === 'player' ? rivalTraits : playerTraits;
    const stacks = getEnemyLeechStackCount(yeast, hex.owner, hex, enemyTraits);
    if (stacks === 0) continue;
    let dx = 0;
    let dy = 0;
    for (const c of leeches) {
      if (c.owner === hex.owner || hexDistance(c, hex) !== 1) continue;
      const p = axialToPixel(c.q - hex.q, c.r - hex.r, 1);
      dx += p.x;
      dy += p.y;
    }
    const len = Math.hypot(dx, dy);
    wounds.set(hex.key, {
      stacks,
      dx: len > 0.1 ? dx / len : 0,
      dy: len > 0.1 ? dy / len : 0,
    });
  }
  return wounds;
}

/** Claimable hexes the player can pay for right now. */
export function pickAffordable(state: GameState, claimable: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const key of claimable) {
    const cost = getClaimCostForHex(state, 'player', key);
    if (cost !== null && cost <= state.resources.sugar) out.add(key);
  }
  return out;
}
