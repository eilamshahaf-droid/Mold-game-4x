import { AxialCoord, ColonyId, GameState, HEX_DIRECTIONS, HexTile, getConquestBreakdown, hexKey } from './rules';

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
  /** Edge indices that face the rival. */
  edges: number[];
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
  for (const hex of state.hexes.values()) {
    if (hex.owner === null) continue;
    const attacker: ColonyId = hex.owner === 'rival' ? 'player' : 'rival';
    const edges = facingEdges(hex, state.hexes, attacker);
    if (edges.length === 0) continue;
    const out = readConquest(state, hex.key, attacker);
    if (out.blockedCode === 'biofilm') continue;

    if (attacker === 'rival') {
      if (out.missing === 0) danger.push({ key: hex.key, edges });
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
