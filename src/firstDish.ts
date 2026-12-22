/**
 * First Dish: the scripted 3-5 minute tutorial scenario.
 * Pure logic only (no React). A tiny fixed dish, one goal at a time, a scripted rival,
 * then a free finish: take the rival Capital with everything you just learned.
 *
 * Player at the bottom, rival at the top, so the whole dish fits a phone screen.
 */
import {
  CONFIG,
  GameState,
  HexTile,
  TerrainType,
  createInitialGameState,
  getClaimableHexKeysForColony,
  getConquerableHexKeysForColony,
  getConquestCostForHex,
  TraitId,
  getTraitCurrentCost,
  hexDistance,
  hexKey,
} from './rules';

export const FIRST_DISH_SEED = 4242;
export const FIRST_DISH_RADIUS = 4;

const PLAYER_CAPITAL = { q: -1, r: 3 };
const RIVAL_CAPITAL = { q: 2, r: -3 };

/** Chapter 1 targets: two rich Seed Hills and one Crumb, all touching the player colony. */
const GROW_KEYS = ['-1,1', '0,1', '1,2'] as const;
/** The one evolution that pays off on a dish of plain bread. */
export const DISH_EVOLUTION: TraitId = 'amylase_burst';
/** The rival hex the player learns to conquer. */
const FIRST_CONQUEST_KEY = '1,1';

const RIVAL_START = ['2,-2', '1,-2', '3,-3', '1,-3'];
/** Hexes the scripted rival takes on the first and second END TURN. */
const RIVAL_SCRIPT: readonly (readonly string[])[] = [
  ['1,-1', '2,-1'],
  ['1,0', FIRST_CONQUEST_KEY],
];

const TERRAIN: Record<string, TerrainType> = {
  '-1,1': 'seed_hills',
  '0,1': 'seed_hills',
  '-3,2': 'marsh',
  '-3,3': 'marsh',
  '-4,3': 'marsh',
  '-2,1': 'marsh',
  '2,1': 'flour_dunes',
  '3,0': 'flour_dunes',
  '3,1': 'flour_dunes',
  '2,2': 'flour_dunes',
  '-1,-1': 'seed_hills',
  '-2,0': 'seed_hills',
  '4,-3': 'marsh',
  '4,-2': 'marsh',
  '-1,-3': 'burnt_lands',
  '0,-3': 'burnt_lands',
  '-1,-2': 'burnt_lands',
};

export type DishAction =
  | 'claim'
  | 'build'
  | 'conquer'
  | 'yeast'
  | 'evolve'
  | 'end_turn'
  | 'attack'
  | 'other';

export type DishUiTarget = 'end_turn' | 'evolve' | 'yeast' | null;

export interface DishStep {
  id: string;
  chapter: number;
  title: string;
  goal: string;
  uiTarget: DishUiTarget;
  /** Hex keys that glow and accept the step's action. */
  targets: (state: GameState) => string[];
  allow: (action: DishAction, key: string | null, state: GameState) => boolean;
  /** `base` is the state at the moment the step started. */
  done: (state: GameState, base: GameState) => boolean;
  /** Small scripted gift so a step can never get stuck. */
  enter?: (state: GameState) => GameState;
  counter?: (state: GameState) => string;
}

export const FIRST_DISH_CHAPTERS = 6;

const owner = (s: GameState, key: string) => s.hexes.get(key)?.owner ?? null;

function withMinSugar(state: GameState, sugar: number): GameState {
  return state.resources.sugar >= sugar
    ? state
    : { ...state, resources: { ...state.resources, sugar } };
}

function borderKeys(
  state: GameState,
  side: 'player' | 'rival',
  includeCapital: boolean
): string[] {
  const out: string[] = [];
  const other = side === 'player' ? 'rival' : 'player';
  for (const h of state.hexes.values()) {
    if (h.owner !== side || (!includeCapital && h.isCapital)) continue;
    for (const n of state.hexes.values()) {
      if (n.owner === other && hexDistance(h, n) === 1) {
        out.push(h.key);
        break;
      }
    }
  }
  return out;
}

function yeastOn(state: GameState, side: 'player' | 'rival'): number {
  return state.yeastCells.filter(
    (y) => y.owner === 'player' && owner(state, y.key) === side
  ).length;
}

export const FIRST_DISH_STEPS: readonly DishStep[] = [
  {
    id: 'grow',
    chapter: 1,
    title: 'Grow',
    goal: 'Tap a glowing hex. Claim all three.',
    uiTarget: null,
    targets: (s) => GROW_KEYS.filter((k) => owner(s, k) === null),
    allow: (a, k) =>
      a === 'claim' && (GROW_KEYS as readonly string[]).includes(k ?? ''),
    done: (s) => GROW_KEYS.every((k) => owner(s, k) === 'player'),
    counter: (s) =>
      `${GROW_KEYS.filter((k) => owner(s, k) === 'player').length}/3`,
  },
  {
    id: 'income',
    chapter: 1,
    title: 'Grow',
    goal: 'END TURN. Your land feeds you.',
    uiTarget: 'end_turn',
    targets: () => [],
    allow: (a) => a === 'end_turn',
    done: (s, base) => s.turn > base.turn,
  },
  {
    id: 'build',
    chapter: 2,
    title: 'Build',
    goal: 'Tap your own land. Build anything.',
    uiTarget: null,
    enter: (s) => withMinSugar(s, 14),
    targets: (s) =>
      [...s.hexes.values()]
        .filter((h) => h.owner === 'player' && !h.isCapital && !h.district)
        .map((h) => h.key),
    allow: (a) => a === 'build',
    done: (s) =>
      [...s.hexes.values()].some((h) => h.owner === 'player' && !!h.district),
  },
  {
    id: 'evolve',
    chapter: 3,
    title: 'Evolve',
    goal: 'Spores buy evolution. Take Crumb: bread feeds you more.',
    uiTarget: 'evolve',
    enter: (s) => ({
      ...s,
      resources: {
        ...s.resources,
        spores: Math.max(
          s.resources.spores,
          getTraitCurrentCost(s, 'player', DISH_EVOLUTION)
        ),
      },
    }),
    targets: () => [],
    allow: (a) => a === 'evolve',
    done: (s) => s.playerTraits.includes(DISH_EVOLUTION),
  },
  {
    id: 'meet',
    chapter: 4,
    title: 'Conquer',
    goal: 'END TURN. You are not alone here.',
    uiTarget: 'end_turn',
    targets: () => [],
    allow: (a) => a === 'end_turn',
    done: (s, base) => s.turn > base.turn,
  },
  {
    id: 'conquer',
    chapter: 4,
    title: 'Conquer',
    goal: 'You surround this hex. Take it.',
    uiTarget: null,
    enter: (s) =>
      withMinSugar(s, getConquestCostForHex(s, 'player', FIRST_CONQUEST_KEY) + 4),
    targets: (s) =>
      owner(s, FIRST_CONQUEST_KEY) === 'rival' ? [FIRST_CONQUEST_KEY] : [],
    allow: (a, k) => a === 'conquer' && k === FIRST_CONQUEST_KEY,
    done: (s) => owner(s, FIRST_CONQUEST_KEY) === 'player',
  },
  {
    id: 'leech',
    chapter: 5,
    title: 'Yeast',
    goal: 'Tap YEAST, then THEIR border. It eats their food and helps you in.',
    uiTarget: 'yeast',
    enter: (s) => ({
      ...withMinSugar(s, 16),
      playerYeastSpreadThisTurn: 0,
      resources: {
        ...withMinSugar(s, 16).resources,
        moisture: Math.max(12, s.resources.moisture),
      },
    }),
    targets: (s) => borderKeys(s, 'rival', false),
    allow: (a, k, s) =>
      a === 'yeast' && (k === null || owner(s, k) === 'rival'),
    done: (s) => yeastOn(s, 'rival') > 0,
  },
  {
    id: 'shield',
    chapter: 5,
    title: 'Yeast',
    goal: 'Now YEAST on YOUR border: a shield. Nobody takes that hex.',
    uiTarget: 'yeast',
    enter: (s) => ({ ...withMinSugar(s, 12), playerYeastSpreadThisTurn: 0 }),
    targets: (s) => borderKeys(s, 'player', false),
    allow: (a, k, s) =>
      a === 'yeast' && (k === null || owner(s, k) === 'player'),
    done: (s) => yeastOn(s, 'player') > 0,
  },
  {
    id: 'win',
    chapter: 6,
    title: 'Win',
    goal: 'Take their Capital. Surround it first.',
    uiTarget: null,
    enter: (s) => {
      const fed = withMinSugar(s, 40);
      return {
        ...fed,
        resources: {
          ...fed.resources,
          moisture: Math.max(20, fed.resources.moisture),
        },
      };
    },
    targets: (s) => (s.isGameOver ? [] : [s.rival.capitalKey]),
    allow: () => true,
    done: (s) => s.isGameOver,
  },
];

export function createFirstDishState(): GameState {
  const hexes = new Map<string, HexTile>();
  const outer = FIRST_DISH_RADIUS + 1;
  const pCap = hexKey(PLAYER_CAPITAL.q, PLAYER_CAPITAL.r);
  const rCap = hexKey(RIVAL_CAPITAL.q, RIVAL_CAPITAL.r);
  for (let q = -outer; q <= outer; q++) {
    for (let r = -outer; r <= outer; r++) {
      const d = hexDistance({ q, r }, { q: 0, r: 0 });
      if (d > outer) continue;
      const key = hexKey(q, r);
      const isPlayer = hexDistance({ q, r }, PLAYER_CAPITAL) <= 1;
      const isRival = key === rCap || RIVAL_START.includes(key);
      const side = isPlayer ? 'player' : isRival ? 'rival' : null;
      hexes.set(key, {
        q,
        r,
        key,
        terrain: d === outer ? 'crust' : TERRAIN[key] ?? 'crumb',
        owned: side === 'player',
        owner: side,
        isCapital: key === pCap || key === rCap,
        capitalOf: key === pCap ? 'player' : key === rCap ? 'rival' : null,
        // deterministic soft tint, same idea as mapgen
        shade: (((q * 73856093) ^ (r * 19349663)) % 100) / 1400,
        district: null,
      });
    }
  }
  const state = createInitialGameState(
    FIRST_DISH_SEED,
    hexes,
    [],
    PLAYER_CAPITAL,
    RIVAL_CAPITAL,
    'penicillium',
    'rhizopus',
    'easy',
    'bread_slice'
  );
  return {
    ...state,
    resources: { sugar: 24, moisture: 12, spores: 0 },
  };
}

/**
 * The rival's scripted turn. Same contract as planRivalTurnActions: one snapshot per action.
 * It only ever takes empty land, and in the last chapter it takes nothing: the finish is the player's.
 */
export function planFirstDishRivalTurn(state: GameState): GameState[] {
  const plan = RIVAL_SCRIPT[state.turn - 1] ?? [];
  const steps: GameState[] = [];
  let cur = state;
  for (const key of plan) {
    const hex = cur.hexes.get(key);
    if (!hex || hex.owner !== null) continue;
    const hexes = new Map(cur.hexes);
    hexes.set(key, { ...hex, owner: 'rival', owned: false });
    cur = {
      ...cur,
      hexes,
      lastEvent: `${CONFIG.molds[cur.rival.mold].name} is spreading`,
    };
    steps.push(cur);
  }
  return steps;
}

/** In the free finish: is there anything useful the player can still do this turn? */
export function hasFirstDishMove(state: GameState): boolean {
  return (
    getConquerableHexKeysForColony(state, 'player').size > 0 ||
    getClaimableHexKeysForColony(state, 'player').size > 0
  );
}
