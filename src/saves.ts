import {
  AxialCoord,
  BacteriaNest,
  BacteriaSwarm,
  CONFIG,
  ColonyId,
  ColonyMutations,
  DEFAULT_MOMENTUM,
  DIFFICULTY_ORDER,
  DISTRICT_ORDER,
  DifficultyId,
  DistrictType,
  ENZYME_ORDER,
  EnzymeId,
  GameOverReason,
  GameState,
  HexTile,
  MAP_TYPE_ORDER,
  MOLD_ORDER,
  MapTypeId,
  MoldId,
  MomentumState,
  Resources,
  RivalState,
  TraitId,
  YeastCell,
  YeastStrain,
  getHabitableControlSummary,
  getYeastMaxLifespan,
  hexKey,
} from './rules';

export const SAVE_FORMAT_VERSION = 1;
export const SAVES_STORAGE_KEY = 'mold-city-saves-v1';

export type ManualSlotId = 'slot-1' | 'slot-2' | 'slot-3';
export type SavedSlotId = 'autosave' | ManualSlotId;

export const MANUAL_SLOT_IDS: readonly ManualSlotId[] = [
  'slot-1',
  'slot-2',
  'slot-3',
];

export const MANUAL_SLOT_LABELS: Record<ManualSlotId, string> = {
  'slot-1': 'Slot 1',
  'slot-2': 'Slot 2',
  'slot-3': 'Slot 3',
};

export interface SavedMatchMetadata {
  slotId: SavedSlotId;
  name: string;
  savedAt: number;
  turn: number;
  turnLimit: number;
  mapType: MapTypeId;
  playerMold: MoldId;
  rivalMold: MoldId;
  difficulty: DifficultyId;
  playerHexes: number;
  rivalHexes: number;
  playerSpores: number;
  rivalSpores: number;
  seed: number;
  isGameOver: boolean;
  winner: ColonyId | null;
}

export interface SerializedGameState {
  seed: number;
  turn: number;
  mapType?: MapTypeId;
  playerMold: MoldId;
  difficulty: DifficultyId;
  isGameOver: boolean;
  gameOverReason: GameOverReason;
  winner: ColonyId | null;
  isDrought: boolean;
  droughtTurns?: number;
  sporesSpent?: number;
  lastDroughtLostKey: string | null;
  playerConquestsThisTurn: number;
  playerYeastSpreadThisTurn?: number;
  playerFermentedThisTurn?: boolean;
  playerCapitalCoord: AxialCoord;
  playerCapitalKey: string;
  playerTraits: TraitId[];
  enzymes?: EnzymeId[];
  enzymesBoughtThisTurn?: number;
  mutations?: ColonyMutations;
  mutationsBoughtThisTurn?: number;
  playerHexesLostToConquest: number;
  playerHexesLostToBacteria?: number;
  playerHexesLostTotal: number;
  playerHexesConquered: number;
  resources: Resources;
  rival: RivalState;
  hexes: HexTile[];
  districtsBuiltCount: Record<DistrictType, number>;
  nests: BacteriaNest[];
  swarms: BacteriaSwarm[];
  nextSwarmSeq: number;
  yeastCells: YeastCell[];
  nextYeastSeq: number;
  nestsDestroyed: number;
  lastEvent: string | null;
  momentum?: Record<ColonyId, MomentumState>;
}

export interface SaveRecord {
  version: number;
  meta: SavedMatchMetadata;
  state: SerializedGameState;
}

export type SaveStoreMap = Record<SavedSlotId, SaveRecord | null>;

function createEmptyStore(): SaveStoreMap {
  return {
    autosave: null,
    'slot-1': null,
    'slot-2': null,
    'slot-3': null,
  };
}

function isValidMoldId(v: unknown): v is MoldId {
  return typeof v === 'string' && (MOLD_ORDER as readonly string[]).includes(v);
}

function isValidDifficultyId(v: unknown): v is DifficultyId {
  return (
    typeof v === 'string' &&
    (DIFFICULTY_ORDER as readonly string[]).includes(v)
  );
}

function isValidMapTypeId(v: unknown): v is MapTypeId {
  return (
    typeof v === 'string' &&
    (MAP_TYPE_ORDER as readonly string[]).includes(v)
  );
}

function isValidTraitId(v: unknown): v is TraitId {
  return typeof v === 'string' && v in CONFIG.traits;
}

function migrateTraitList(raw: unknown): TraitId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<TraitId>();
  const result: TraitId[] = [];
  for (const item of raw) {
    const mapped =
      item === 'salt_pump' || item === 'glycerol_core'
        ? 'osmotolerance'
        : item;
    if (isValidTraitId(mapped) && !seen.has(mapped)) {
      seen.add(mapped);
      result.push(mapped);
    }
  }
  return result;
}

function isValidEnzymeId(v: unknown): v is EnzymeId {
  return (
    typeof v === 'string' && (ENZYME_ORDER as readonly string[]).includes(v)
  );
}

function normalizeEnzymeList(raw: unknown): EnzymeId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<EnzymeId>();
  const result: EnzymeId[] = [];
  for (const item of raw) {
    if (isValidEnzymeId(item) && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

function normalizeMutations(raw: unknown): ColonyMutations {
  const clamp = (val: unknown): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
    return Math.max(0, Math.min(CONFIG.mutationMaxLevel, Math.floor(val)));
  };
  if (!raw || typeof raw !== 'object') {
    return { spread: 0, invade: 0, endure: 0 };
  }
  const obj = raw as Record<string, unknown>;
  return {
    spread: clamp(obj.spread),
    invade: clamp(obj.invade),
    endure: clamp(obj.endure),
  };
}

function isValidCoord(v: unknown): v is AxialCoord {
  if (!v || typeof v !== 'object') return false;
  const obj = v as Record<string, unknown>;
  return (
    typeof obj.q === 'number' &&
    Number.isFinite(obj.q) &&
    typeof obj.r === 'number' &&
    Number.isFinite(obj.r)
  );
}

function normalizeDistrictCounts(
  raw: unknown
): Record<DistrictType, number> {
  const result: Record<DistrictType, number> = {
    pin_forest: 0,
    dew_tap: 0,
    spore_head: 0,
    brush: 0,
  };
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const d of DISTRICT_ORDER) {
      const val = obj[d];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        result[d] = Math.floor(val);
      }
    }
  }
  return result;
}

function normalizeResources(raw: unknown): Resources | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.sugar !== 'number' ||
    typeof obj.moisture !== 'number' ||
    typeof obj.spores !== 'number'
  ) {
    return null;
  }
  return {
    sugar: obj.sugar,
    moisture: obj.moisture,
    spores: obj.spores,
  };
}

export function serializeGameState(state: GameState): SerializedGameState {
  const hexes: HexTile[] = [];
  for (const hex of state.hexes.values()) {
    hexes.push({
      ...hex,
      ...(hex.flipTurns ? { flipTurns: [...hex.flipTurns] } : {}),
    });
  }

  return {
    seed: state.seed,
    turn: state.turn,
    mapType: state.mapType,
    playerMold: state.playerMold,
    difficulty: state.difficulty,
    isGameOver: state.isGameOver,
    gameOverReason: state.gameOverReason,
    winner: state.winner,
    isDrought: state.isDrought,
    droughtTurns: state.droughtTurns ?? 0,
    sporesSpent: state.sporesSpent ?? 0,
    lastDroughtLostKey: state.lastDroughtLostKey,
    playerConquestsThisTurn: state.playerConquestsThisTurn,
    playerYeastSpreadThisTurn: state.playerYeastSpreadThisTurn,
    playerFermentedThisTurn: state.playerFermentedThisTurn,
    playerCapitalCoord: { ...state.playerCapitalCoord },
    playerCapitalKey: state.playerCapitalKey,
    playerTraits: [...state.playerTraits],
    enzymes: [...(state.enzymes ?? [])],
    enzymesBoughtThisTurn: state.enzymesBoughtThisTurn ?? 0,
    mutations: {
      spread: state.mutations?.spread ?? 0,
      invade: state.mutations?.invade ?? 0,
      endure: state.mutations?.endure ?? 0,
    },
    mutationsBoughtThisTurn: state.mutationsBoughtThisTurn ?? 0,
    playerHexesLostToConquest: state.playerHexesLostToConquest,
    playerHexesLostToBacteria: state.playerHexesLostToBacteria,
    playerHexesLostTotal: state.playerHexesLostTotal,
    playerHexesConquered: state.playerHexesConquered,
    resources: { ...state.resources },
    rival: {
      ...state.rival,
      resources: { ...state.rival.resources },
      districtsBuiltCount: { ...state.rival.districtsBuiltCount },
      capitalCoord: { ...state.rival.capitalCoord },
      traits: [...state.rival.traits],
      enzymes: [...(state.rival.enzymes ?? [])],
      enzymesBoughtThisTurn: state.rival.enzymesBoughtThisTurn ?? 0,
      mutations: {
        spread: state.rival.mutations?.spread ?? 0,
        invade: state.rival.mutations?.invade ?? 0,
        endure: state.rival.mutations?.endure ?? 0,
      },
      mutationsBoughtThisTurn: state.rival.mutationsBoughtThisTurn ?? 0,
    },
    hexes,
    districtsBuiltCount: { ...state.districtsBuiltCount },
    nests: state.nests.map((n) => ({ ...n })),
    swarms: state.swarms.map((s) => ({ ...s })),
    nextSwarmSeq: state.nextSwarmSeq,
    yeastCells: state.yeastCells.map((y) => ({ ...y })),
    nextYeastSeq: state.nextYeastSeq,
    nestsDestroyed: state.nestsDestroyed,
    lastEvent: state.lastEvent,
    ...(state.momentum
      ? {
          momentum: {
            player: { ...state.momentum.player },
            rival: { ...state.momentum.rival },
          },
        }
      : {}),
  };
}

export function deserializeGameState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;

  if (
    typeof s.seed !== 'number' ||
    !Number.isFinite(s.seed) ||
    typeof s.turn !== 'number' ||
    !Number.isFinite(s.turn) ||
    s.turn < 1
  ) {
    return null;
  }

  if (!isValidMoldId(s.playerMold) || !isValidDifficultyId(s.difficulty)) {
    return null;
  }
  if (!isValidCoord(s.playerCapitalCoord)) return null;

  const resources = normalizeResources(s.resources);
  if (!resources) return null;

  if (!s.rival || typeof s.rival !== 'object') return null;
  const r = s.rival as Record<string, unknown>;
  if (!isValidMoldId(r.mold) || !isValidCoord(r.capitalCoord)) return null;
  const rivalResources = normalizeResources(r.resources);
  if (!rivalResources) return null;

  if (!Array.isArray(s.hexes) || s.hexes.length === 0) return null;
  const hexMap = new Map<string, HexTile>();
  for (const item of s.hexes) {
    if (!item || typeof item !== 'object') return null;
    const h = item as Record<string, unknown>;
    if (
      typeof h.q !== 'number' ||
      typeof h.r !== 'number' ||
      typeof h.terrain !== 'string' ||
      !(h.terrain in CONFIG.terrains)
    ) {
      return null;
    }
    const key = typeof h.key === 'string' ? h.key : hexKey(h.q, h.r);
    const owner: ColonyId | null =
      h.owner === 'player' || h.owner === 'rival' ? h.owner : null;
    const district: DistrictType | null =
      typeof h.district === 'string' &&
      (DISTRICT_ORDER as readonly string[]).includes(h.district)
        ? (h.district as DistrictType)
        : null;
    const capitalOf: ColonyId | null =
      h.capitalOf === 'player' || h.capitalOf === 'rival'
        ? h.capitalOf
        : null;

    hexMap.set(key, {
      q: h.q,
      r: h.r,
      key,
      terrain: h.terrain as HexTile['terrain'],
      owned: owner === 'player',
      owner,
      isCapital: Boolean(h.isCapital),
      capitalOf,
      shade: typeof h.shade === 'number' ? h.shade : 0,
      district,
      ...(h.etchedFromCrust ? { etchedFromCrust: true } : {}),
      ...(h.morselEaten ? { morselEaten: true } : {}),
      ...(h.settledBy === 'player' || h.settledBy === 'rival'
        ? { settledBy: h.settledBy }
        : {}),
      ...(typeof h.settledTurn === 'number' && Number.isFinite(h.settledTurn)
        ? { settledTurn: Math.floor(h.settledTurn) }
        : {}),
      ...(h.damagedBy === 'player' || h.damagedBy === 'rival'
        ? { damagedBy: h.damagedBy }
        : {}),
      ...(typeof h.damagedTurn === 'number' && Number.isFinite(h.damagedTurn)
        ? { damagedTurn: Math.floor(h.damagedTurn) }
        : {}),
      ...(Array.isArray(h.flipTurns)
        ? {
            flipTurns: h.flipTurns
              .filter(
                (t): t is number => typeof t === 'number' && Number.isFinite(t)
              )
              .map((t) => Math.floor(t)),
          }
        : {}),
      ...(typeof h.lostToPlayerTurn === 'number' &&
      Number.isFinite(h.lostToPlayerTurn)
        ? { lostToPlayerTurn: Math.floor(h.lostToPlayerTurn) }
        : {}),
      ...(typeof h.conqueredByRivalTurn === 'number' &&
      Number.isFinite(h.conqueredByRivalTurn)
        ? { conqueredByRivalTurn: Math.floor(h.conqueredByRivalTurn) }
        : {}),
      ...(typeof h.biofilmDiedTurn === 'number' &&
      Number.isFinite(h.biofilmDiedTurn)
        ? { biofilmDiedTurn: Math.floor(h.biofilmDiedTurn) }
        : {}),
      ...(h.biofilmDiedBy === 'player' || h.biofilmDiedBy === 'rival'
        ? { biofilmDiedBy: h.biofilmDiedBy }
        : {}),
    });
  }

  const playerCapitalKey =
    typeof s.playerCapitalKey === 'string'
      ? s.playerCapitalKey
      : hexKey(s.playerCapitalCoord.q, s.playerCapitalCoord.r);
  const rivalCapitalKey =
    typeof r.capitalKey === 'string'
      ? r.capitalKey
      : hexKey(r.capitalCoord.q, r.capitalCoord.r);

  if (!hexMap.has(playerCapitalKey) || !hexMap.has(rivalCapitalKey)) {
    return null;
  }

  const playerTraits: TraitId[] = migrateTraitList(s.playerTraits);
  const rivalTraits: TraitId[] = migrateTraitList(r.traits);
  const playerEnzymes: EnzymeId[] = normalizeEnzymeList(s.enzymes);
  const rivalEnzymes: EnzymeId[] = normalizeEnzymeList(r.enzymes);

  const nests: BacteriaNest[] = Array.isArray(s.nests)
    ? s.nests
        .filter((n): n is BacteriaNest => {
          if (!n || typeof n !== 'object') return false;
          const obj = n as Record<string, unknown>;
          return (
            typeof obj.id === 'string' &&
            typeof obj.q === 'number' &&
            typeof obj.r === 'number' &&
            typeof obj.hp === 'number'
          );
        })
        .map((n) => ({
          id: n.id,
          q: n.q,
          r: n.r,
          key: typeof n.key === 'string' ? n.key : hexKey(n.q, n.r),
          hp: n.hp,
          maxHp: typeof n.maxHp === 'number' ? n.maxHp : CONFIG.nestMaxHp,
          awake: Boolean(n.awake),
          spawnTimer: typeof n.spawnTimer === 'number' ? n.spawnTimer : 0,
        }))
    : [];

  const swarms: BacteriaSwarm[] = Array.isArray(s.swarms)
    ? s.swarms
        .filter((sw): sw is BacteriaSwarm => {
          if (!sw || typeof sw !== 'object') return false;
          const obj = sw as Record<string, unknown>;
          return (
            typeof obj.id === 'string' &&
            typeof obj.q === 'number' &&
            typeof obj.r === 'number' &&
            typeof obj.hp === 'number'
          );
        })
        .map((sw) => ({
          id: sw.id,
          nestId: typeof sw.nestId === 'string' ? sw.nestId : '',
          q: sw.q,
          r: sw.r,
          key: typeof sw.key === 'string' ? sw.key : hexKey(sw.q, sw.r),
          hp: sw.hp,
          maxHp: typeof sw.maxHp === 'number' ? sw.maxHp : CONFIG.swarmMaxHp,
        }))
    : [];

  const yeastCells: YeastCell[] = Array.isArray(s.yeastCells)
    ? s.yeastCells
        .filter((y): y is Record<string, unknown> => {
          if (!y || typeof y !== 'object') return false;
          const obj = y as Record<string, unknown>;
          return (
            typeof obj.id === 'string' &&
            (obj.owner === 'player' || obj.owner === 'rival') &&
            // Dry yeast from old saves no longer exists
            obj.strain !== 'dry' &&
            typeof obj.q === 'number' &&
            typeof obj.r === 'number'
          );
        })
        .map((y, idx) => {
          const strain: YeastStrain =
            y.strain === 'biofilm'
              ? 'biofilm'
              : 'leech';
          const turnsLeft =
            typeof y.turnsLeft === 'number' &&
            Number.isFinite(y.turnsLeft) &&
            y.turnsLeft > 0
              ? Math.floor(y.turnsLeft)
              : getYeastMaxLifespan(strain);
          return {
            id: y.id as string,
            owner: y.owner as ColonyId,
            strain,
            q: y.q as number,
            r: y.r as number,
            key:
              typeof y.key === 'string'
                ? y.key
                : hexKey(y.q as number, y.r as number),
            hp:
              typeof y.hp === 'number' && Number.isFinite(y.hp)
                ? Math.max(1, Math.floor(y.hp))
                : CONFIG.yeastMaxHp,
            maxHp:
              typeof y.maxHp === 'number' && Number.isFinite(y.maxHp)
                ? Math.max(1, Math.floor(y.maxHp))
                : CONFIG.yeastMaxHp,
            turnsLeft,
            createdSeq:
              typeof y.createdSeq === 'number' && Number.isFinite(y.createdSeq)
                ? Math.floor(y.createdSeq)
                : idx + 1,
          };
        })
    : [];

  const validReasons: readonly GameOverReason[] = [
    'capture',
    'domination',
    'time_up',
    'consumed',
    null,
  ];
  const gameOverReason: GameOverReason = validReasons.includes(
    s.gameOverReason as GameOverReason
  )
    ? (s.gameOverReason as GameOverReason)
    : null;
  const winner: ColonyId | null =
    s.winner === 'player' || s.winner === 'rival' ? s.winner : null;

  return {
    seed: s.seed,
    turn: Math.floor(s.turn),
    mapType: isValidMapTypeId(s.mapType) ? s.mapType : CONFIG.defaultMapType,
    playerMold: s.playerMold,
    difficulty: s.difficulty,
    isGameOver: Boolean(s.isGameOver),
    gameOverReason,
    winner,
    isDrought: Boolean(s.isDrought),
    droughtTurns: typeof s.droughtTurns === 'number' ? s.droughtTurns : 0,
    sporesSpent: typeof s.sporesSpent === 'number' ? s.sporesSpent : 0,
    lastDroughtLostKey:
      typeof s.lastDroughtLostKey === 'string' ? s.lastDroughtLostKey : null,
    playerConquestsThisTurn:
      typeof s.playerConquestsThisTurn === 'number'
        ? s.playerConquestsThisTurn
        : 0,
    playerYeastSpreadThisTurn:
      typeof s.playerYeastSpreadThisTurn === 'number'
        ? s.playerYeastSpreadThisTurn
        : 0,
    playerFermentedThisTurn: Boolean(s.playerFermentedThisTurn),
    playerCapitalCoord: {
      q: s.playerCapitalCoord.q,
      r: s.playerCapitalCoord.r,
    },
    playerCapitalKey,
    playerTraits,
    enzymes: playerEnzymes,
    enzymesBoughtThisTurn:
      typeof s.enzymesBoughtThisTurn === 'number' &&
      Number.isFinite(s.enzymesBoughtThisTurn)
        ? Math.max(0, Math.floor(s.enzymesBoughtThisTurn))
        : 0,
    mutations: normalizeMutations(s.mutations),
    mutationsBoughtThisTurn:
      typeof s.mutationsBoughtThisTurn === 'number' &&
      Number.isFinite(s.mutationsBoughtThisTurn)
        ? Math.max(0, Math.floor(s.mutationsBoughtThisTurn))
        : 0,
    playerHexesLostToConquest:
      typeof s.playerHexesLostToConquest === 'number'
        ? s.playerHexesLostToConquest
        : 0,
    playerHexesLostToBacteria:
      typeof s.playerHexesLostToBacteria === 'number'
        ? s.playerHexesLostToBacteria
        : 0,
    playerHexesLostTotal:
      typeof s.playerHexesLostTotal === 'number' ? s.playerHexesLostTotal : 0,
    playerHexesConquered:
      typeof s.playerHexesConquered === 'number' ? s.playerHexesConquered : 0,
    resources,
    rival: {
      mold: r.mold,
      resources: rivalResources,
      isDrought: Boolean(r.isDrought),
      droughtTurns: typeof r.droughtTurns === 'number' ? r.droughtTurns : 0,
      sporesSpent: typeof r.sporesSpent === 'number' ? r.sporesSpent : 0,
      lastDroughtLostKey:
        typeof r.lastDroughtLostKey === 'string' ? r.lastDroughtLostKey : null,
      districtsBuiltCount: normalizeDistrictCounts(r.districtsBuiltCount),
      conquestsThisTurn:
        typeof r.conquestsThisTurn === 'number' ? r.conquestsThisTurn : 0,
      yeastSpreadThisTurn:
        typeof r.yeastSpreadThisTurn === 'number' ? r.yeastSpreadThisTurn : 0,
      fermentedThisTurn: Boolean(r.fermentedThisTurn),
      capitalCoord: { q: r.capitalCoord.q, r: r.capitalCoord.r },
      capitalKey: rivalCapitalKey,
      traits: rivalTraits,
      enzymes: rivalEnzymes,
      enzymesBoughtThisTurn:
        typeof r.enzymesBoughtThisTurn === 'number' &&
        Number.isFinite(r.enzymesBoughtThisTurn)
          ? Math.max(0, Math.floor(r.enzymesBoughtThisTurn))
          : 0,
      mutations: normalizeMutations(r.mutations),
      mutationsBoughtThisTurn:
        typeof r.mutationsBoughtThisTurn === 'number' &&
        Number.isFinite(r.mutationsBoughtThisTurn)
          ? Math.max(0, Math.floor(r.mutationsBoughtThisTurn))
          : 0,
      hexesLostToConquest:
        typeof r.hexesLostToConquest === 'number' ? r.hexesLostToConquest : 0,
      hexesLostToBacteria:
        typeof r.hexesLostToBacteria === 'number' ? r.hexesLostToBacteria : 0,
      hexesLostTotal:
        typeof r.hexesLostTotal === 'number' ? r.hexesLostTotal : 0,
      hexesConquered:
        typeof r.hexesConquered === 'number' ? r.hexesConquered : 0,
      nestsDestroyed:
        typeof r.nestsDestroyed === 'number' ? r.nestsDestroyed : 0,
    },
    hexes: hexMap,
    districtsBuiltCount: normalizeDistrictCounts(s.districtsBuiltCount),
    nests,
    swarms,
    nextSwarmSeq: typeof s.nextSwarmSeq === 'number' ? s.nextSwarmSeq : 1,
    yeastCells,
    nextYeastSeq: typeof s.nextYeastSeq === 'number' ? s.nextYeastSeq : 1,
    nestsDestroyed: typeof s.nestsDestroyed === 'number' ? s.nestsDestroyed : 0,
    playerYeastTurnMetrics: { upkeepPaid: 0, starvedCount: 0, starvedKeys: [], dryMoistureDrained: 0 },
    rivalYeastTurnMetrics: { upkeepPaid: 0, starvedCount: 0, starvedKeys: [], dryMoistureDrained: 0 },
    lastBrushKilledYeast: [],
    lastEvent: typeof s.lastEvent === 'string' ? s.lastEvent : null,
    lastTurnEffects: { id: 0, swarmMoves: [], eatenHexKeys: [] },
    lastEvolutionEvent: null,
    lastFermentEvent: null,
    momentum: (() => {
      const parseMom = (rawMom: unknown): MomentumState => {
        if (!rawMom || typeof rawMom !== 'object') return { ...DEFAULT_MOMENTUM };
        const obj = rawMom as Record<string, unknown>;
        return {
          streak:
            typeof obj.streak === 'number' && Number.isFinite(obj.streak)
              ? Math.max(0, Math.floor(obj.streak))
              : DEFAULT_MOMENTUM.streak,
          lastTurn:
            typeof obj.lastTurn === 'number' && Number.isFinite(obj.lastTurn)
              ? Math.floor(obj.lastTurn)
              : DEFAULT_MOMENTUM.lastTurn,
        };
      };
      const rawMomMap =
        s.momentum && typeof s.momentum === 'object'
          ? (s.momentum as Record<string, unknown>)
          : null;
      return {
        player: parseMom(rawMomMap?.player),
        rival: parseMom(rawMomMap?.rival),
      };
    })(),
  };
}

export function buildDefaultSaveName(
  state: GameState,
  slotId: SavedSlotId
): string {
  const pName = CONFIG.molds[state.playerMold].name;
  const rName = CONFIG.molds[state.rival.mold].name;
  if (slotId === 'autosave') {
    return `Autosave · ${pName} vs ${rName}`;
  }
  return `${pName} vs ${rName}`;
}

export function createSaveRecord(
  slotId: SavedSlotId,
  state: GameState,
  customName?: string
): SaveRecord {
  const trimmed = customName?.trim() ?? '';
  const name = trimmed.length > 0 ? trimmed : buildDefaultSaveName(state, slotId);

  const meta: SavedMatchMetadata = {
    slotId,
    name,
    savedAt: Date.now(),
    turn: state.turn,
    turnLimit: CONFIG.turnLimit,
    mapType: state.mapType,
    playerMold: state.playerMold,
    rivalMold: state.rival.mold,
    difficulty: state.difficulty,
    playerHexes: getHabitableControlSummary(state.hexes, state.mapType).playerHabitable,
    rivalHexes: getHabitableControlSummary(state.hexes, state.mapType).rivalHabitable,
    playerSpores: state.resources.spores,
    rivalSpores: state.rival.resources.spores,
    seed: state.seed,
    isGameOver: state.isGameOver,
    winner: state.winner,
  };

  return {
    version: SAVE_FORMAT_VERSION,
    meta,
    state: serializeGameState(state),
  };
}

function validateSaveRecord(raw: unknown, fallbackSlot: SavedSlotId): SaveRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const restored = deserializeGameState(obj.state);
  if (!restored) return null;

  const rawMeta =
    obj.meta && typeof obj.meta === 'object'
      ? (obj.meta as Record<string, unknown>)
      : {};
  const name =
    typeof rawMeta.name === 'string' && rawMeta.name.trim().length > 0
      ? rawMeta.name.trim()
      : buildDefaultSaveName(restored, fallbackSlot);
  const savedAt =
    typeof rawMeta.savedAt === 'number' && Number.isFinite(rawMeta.savedAt)
      ? rawMeta.savedAt
      : Date.now();

  return {
    version: SAVE_FORMAT_VERSION,
    meta: {
      slotId: fallbackSlot,
      name,
      savedAt,
      turn: restored.turn,
      turnLimit: CONFIG.turnLimit,
      mapType: restored.mapType,
      playerMold: restored.playerMold,
      rivalMold: restored.rival.mold,
      difficulty: restored.difficulty,
      playerHexes: getHabitableControlSummary(restored.hexes, restored.mapType).playerHabitable,
      rivalHexes: getHabitableControlSummary(restored.hexes, restored.mapType).rivalHabitable,
      playerSpores: restored.resources.spores,
      rivalSpores: restored.rival.resources.spores,
      seed: restored.seed,
      isGameOver: restored.isGameOver,
      winner: restored.winner,
    },
    state: serializeGameState(restored),
  };
}

export function loadSaveStore(): SaveStoreMap {
  const empty = createEmptyStore();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return empty;
    }
    const raw = window.localStorage.getItem(SAVES_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return empty;

    const slots: SavedSlotId[] = ['autosave', ...MANUAL_SLOT_IDS];
    for (const slotId of slots) {
      if (parsed[slotId]) {
        empty[slotId] = validateSaveRecord(parsed[slotId], slotId);
      }
    }
    return empty;
  } catch {
    return empty;
  }
}

/** Changes one slot and leaves the others exactly as stored, also those this version cannot read. */
function writeSlot(slotId: SavedSlotId, record: SaveRecord | null): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    let stored: unknown = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(SAVES_STORAGE_KEY) ?? 'null');
    } catch {
      // Unreadable text: start a fresh store
    }
    const slots = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    window.localStorage.setItem(
      SAVES_STORAGE_KEY,
      JSON.stringify({ ...createEmptyStore(), ...slots, [slotId]: record })
    );
    return true;
  } catch {
    return false;
  }
}

export function saveToSlot(
  slotId: SavedSlotId,
  state: GameState,
  customName?: string
): SaveRecord | null {
  const record = createSaveRecord(slotId, state, customName);
  return writeSlot(slotId, record) ? record : null;
}

export function deleteSaveSlot(slotId: SavedSlotId): boolean {
  return writeSlot(slotId, null);
}

export function getAutosaveRecord(): SaveRecord | null {
  return loadSaveStore().autosave;
}

export function hasAnySavedGames(): boolean {
  const store = loadSaveStore();
  return (
    store.autosave !== null ||
    MANUAL_SLOT_IDS.some((slotId) => store[slotId] !== null)
  );
}

export function exportSaveToJson(state: GameState, name?: string): string {
  const record = createSaveRecord('slot-1', state, name);
  return JSON.stringify(record, null, 2);
}

export function exportRecordToJson(record: SaveRecord): string {
  return JSON.stringify(record, null, 2);
}

export function parseImportedSaveJson(
  jsonText: string
): { state: GameState; meta: SavedMatchMetadata } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { error: 'Not a valid JSON save file.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { error: 'Save file is empty or unreadable.' };
  }

  const obj = parsed as Record<string, unknown>;
  const rawState = 'state' in obj ? obj.state : obj;
  const restored = deserializeGameState(rawState);
  if (!restored) {
    return { error: 'Save file does not contain a valid MoldX match.' };
  }

  const validated = validateSaveRecord(
    { meta: obj.meta, state: rawState },
    'slot-1'
  );
  if (!validated) {
    return { error: 'Save file metadata could not be read.' };
  }

  return { state: restored, meta: validated.meta };
}

export function formatSavedTimestamp(savedAt: number): string {
  const diffMs = Date.now() - savedAt;
  if (diffMs < 45_000) return 'Just now';
  if (diffMs < 3_600_000) {
    const mins = Math.max(1, Math.round(diffMs / 60_000));
    return `${mins}m ago`;
  }
  const date = new Date(savedAt);
  const now = new Date();
  const timeStr = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  ) {
    return `Today ${timeStr}`;
  }
  const dayStr = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
  return `${dayStr}, ${timeStr}`;
}
