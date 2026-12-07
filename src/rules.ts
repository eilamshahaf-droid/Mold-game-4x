export type TerrainType =
  | 'crumb'
  | 'seed_hills'
  | 'marsh'
  | 'butter_plains'
  | 'flour_dunes'
  | 'jam_sea'
  | 'salt_field'
  | 'burnt_lands'
  | 'crust'
  | 'counter'
  | 'morsel';

export type DistrictType =
  | 'pin_forest'
  | 'dew_tap'
  | 'spore_head'
  | 'brush'
  | 'starter';

export type YeastMode = 'digest' | 'leech';

export type ColonyId = 'player' | 'rival';
export type MoldOwner = ColonyId | null;

export type MoldId =
  | 'penicillium'
  | 'neurospora'
  | 'fusarium'
  | 'aspergillus'
  | 'rhizopus'
  | 'cladosporium';

export type DifficultyId = 'easy' | 'normal' | 'hard';

export type MapTypeId = 'bread_slice' | 'leftovers' | 'cutting_board';

export type TraitCategory = 'digest' | 'defend' | 'disperse';
export type TraitTier = 1 | 2;

export type TraitId =
  | 'amylase_burst'
  | 'glycerol_core'
  | 'melanin_wall'
  | 'antibiotic_halo'
  | 'airborne_conidia'
  | 'salt_pump'
  | 'rhizomorph_cords'
  | 'citric_etch'
  | 'antibiotic_surge'
  | 'mycotoxin'
  | 'hyphal_fusion'
  | 'invasive_hyphae';

export type GameOverReason = 'capture' | 'domination' | 'time_up' | 'consumed' | null;

export interface AxialCoord {
  q: number;
  r: number;
}

export interface ResourceYield {
  sugar: number;
  moisture: number;
  spores: number;
}

export interface TerrainDefinition {
  id: TerrainType;
  name: string;
  yield: ResourceYield;
  habitable: boolean;
  blocks: boolean;
  claimDiscount: number;
  color: string;
}

export interface DistrictDefinition {
  id: DistrictType;
  name: string;
  baseCost: number;
  baseYield: ResourceYield;
  bonusTerrain: TerrainType | null;
  bonusYield: ResourceYield | null;
  fightsBacteria: boolean;
}

export interface TraitDefinition {
  id: TraitId;
  tier: TraitTier;
  category: TraitCategory;
  name: string;
  effectText: string;
  baseCost: number;
  adaptTarget: number;
  adaptConditionLabel: string;
}

export interface MoldDefinition {
  id: MoldId;
  name: string;
  role: string;
  color: string;
  textColor: string;
  contrastText: string;
  abilityText: string;
  startingTrait: TraitId | null;
  hasFireWaker: boolean;
}

export interface DifficultyDefinition {
  id: DifficultyId;
  label: string;
  rivalAttacksPerTurn: number;
  aiPickTopN: number;
  aiUseDefence: boolean;
  aiUseSaving: boolean;
  aiUseLookahead: boolean;
}

export interface MapTypeDefinition {
  id: MapTypeId;
  label: string;
  dominationFraction: number;
  checkDominationAtRoundEnd: boolean;
}

export interface RegionBlobSpec {
  terrain: TerrainType;
  minSize: number;
  maxSize: number;
}

export interface HexTile {
  q: number;
  r: number;
  key: string;
  terrain: TerrainType;
  owned: boolean;
  owner: MoldOwner;
  isCapital: boolean;
  capitalOf: ColonyId | null;
  shade: number;
  district: DistrictType | null;
  etchedFromCrust?: boolean;
}

export interface BacteriaNest {
  id: string;
  q: number;
  r: number;
  key: string;
  hp: number;
  maxHp: number;
  awake: boolean;
  spawnTimer: number;
}

export interface BacteriaSwarm {
  id: string;
  nestId: string;
  q: number;
  r: number;
  key: string;
  hp: number;
  maxHp: number;
}

export interface YeastCell {
  id: string;
  owner: ColonyId;
  q: number;
  r: number;
  key: string;
  age: number;
  hp: number;
  mode: YeastMode;
  movedThisTurn: boolean;
  digestCounter: number;
  dormant?: boolean;
  targetKey?: string | null;
  arrivalMode?: YeastMode;
}

export interface SwarmMoveEvent {
  swarmId: string;
  fromKey: string;
  toKey: string;
}

export interface TurnVisualEffects {
  id: number;
  swarmMoves: SwarmMoveEvent[];
  eatenHexKeys: string[];
}

export interface EvolutionPulseEvent {
  id: number;
  colony: ColonyId;
  trait: TraitId;
}

export interface Resources {
  sugar: number;
  moisture: number;
  spores: number;
}

export interface RivalState {
  mold: MoldId;
  resources: Resources;
  isDrought: boolean;
  lastDroughtLostKey: string | null;
  districtsBuiltCount: Record<DistrictType, number>;
  conquestsThisTurn: number;
  capitalCoord: AxialCoord;
  capitalKey: string;
  traits: TraitId[];
  hexesLostToConquest: number;
  hexesLostTotal: number;
  hexesConquered: number;
  nestsDestroyed: number;
}

export interface GameState {
  seed: number;
  turn: number;
  mapType: MapTypeId;
  playerMold: MoldId;
  difficulty: DifficultyId;
  isGameOver: boolean;
  gameOverReason: GameOverReason;
  winner: ColonyId | null;
  isDrought: boolean;
  lastDroughtLostKey: string | null;
  playerConquestsThisTurn: number;
  playerCapitalCoord: AxialCoord;
  playerCapitalKey: string;
  playerTraits: TraitId[];
  playerHexesLostToConquest: number;
  playerHexesLostTotal: number;
  playerHexesConquered: number;
  resources: Resources;
  rival: RivalState;
  hexes: Map<string, HexTile>;
  districtsBuiltCount: Record<DistrictType, number>;
  nests: BacteriaNest[];
  swarms: BacteriaSwarm[];
  nextSwarmSeq: number;
  yeastCells: YeastCell[];
  nextYeastSeq: number;
  nestsDestroyed: number;
  lastEvent: string | null;
  lastTurnEffects: TurnVisualEffects;
  lastEvolutionEvent: EvolutionPulseEvent | null;
}

export interface NeighborCounts {
  player: number;
  rival: number;
}

export interface HabitableControlSummary {
  totalHabitable: number;
  playerHabitable: number;
  rivalHabitable: number;
}

export interface TraitStatusInfo {
  id: TraitId;
  tier: TraitTier;
  owned: boolean;
  locked: boolean;
  tier1OwnedCount: number;
  unlockTarget: number;
  baseCost: number;
  currentCost: number;
  isHalfPrice: boolean;
  progress: number;
  target: number;
  affordable: boolean;
}

export const DISTRICT_ORDER: readonly DistrictType[] = [
  'pin_forest',
  'dew_tap',
  'spore_head',
  'brush',
  'starter',
];

export const TRAIT_CATEGORY_ORDER: readonly TraitCategory[] = [
  'digest',
  'defend',
  'disperse',
];

export const TIER1_TRAIT_ORDER: readonly TraitId[] = [
  'amylase_burst',
  'glycerol_core',
  'melanin_wall',
  'antibiotic_halo',
  'airborne_conidia',
  'salt_pump',
];

export const TIER2_TRAIT_ORDER: readonly TraitId[] = [
  'rhizomorph_cords',
  'citric_etch',
  'antibiotic_surge',
  'mycotoxin',
  'hyphal_fusion',
  'invasive_hyphae',
];

export const TRAIT_ORDER: readonly TraitId[] = [
  ...TIER1_TRAIT_ORDER,
  ...TIER2_TRAIT_ORDER,
];

export const MOLD_ORDER: readonly MoldId[] = [
  'penicillium',
  'neurospora',
  'fusarium',
  'aspergillus',
  'rhizopus',
  'cladosporium',
];

export const DIFFICULTY_ORDER: readonly DifficultyId[] = [
  'easy',
  'normal',
  'hard',
];

/**
 * Every numeric parameter and game balance constant in one exported object.
 */
export const CONFIG = {
  mapRadius: 11,
  turnLimit: 50,

  startingResources: {
    sugar: 6,
    moisture: 10,
    spores: 0,
  },

  rivalStartingResources: {
    sugar: 6,
    moisture: 10,
    spores: 0,
  },

  capitalBonus: {
    sugar: 2,
    moisture: 1,
    spores: 1,
  },

  upkeepDivisor: 5,
  droughtSafeHexCount: 7,
  moistureCap: 30,

  claimBaseCost: 2,
  claimGrowthDivisor: 2,
  flourDunesDiscount: 1,
  rivalClaimDiscount: 1,
  bridgeExtra: 2,
  minClaimCost: 1,
  droughtCostMultiplier: 2,

  // Rival traits, conquest & victory constants
  rivalBurntLandsYield: {
    sugar: 1,
    moisture: 0,
    spores: 1,
  },
  conquestCostMultiplier: 2,
  baseConquestMargin: 1,
  maxConquestsPerTurn: 1,
  dominationFraction: 0.45,

  // Evolution trait effect & discount numbers
  traitHalfPriceDivisor: 2,
  tier2UnlockCount: 4,
  amylaseCrumbSugarBonus: 1,
  glycerolJamSeaYield: {
    sugar: 3,
    moisture: 0,
    spores: 0,
  },
  saltPumpSaltFieldYield: {
    sugar: 0,
    moisture: 0,
    spores: 2,
  },
  melaninConquestMargin: 2,
  baseBrushRange: 1,
  antibioticHaloRange: 2,
  airborneClaimRange: 2,
  airborneExtraSugarCost: 2,
  rhizomorphDistrictBonus: 1,
  citricEtchExtraSugarCost: 4,
  antibioticSurgeBrushDamage: 2,
  mycotoxinConquestMultiplierBonus: 1,
  mycotoxinSwarmDamage: 1,
  hyphalFusionClaimGrowthDivisor: 3,
  invasiveHyphaeMaxConquestsPerTurn: 2,
  invasiveHyphaeConquestMultiplierReduction: 0.5,
  evolutionPulseMs: 1000,

  // Rival AI constants
  aiAttackSwarmMinSugar: 4,
  aiAttackNestMinSugar: 10,
  rivalAttacksPerTurn: 3,
  aiEvolutionMaxTurn: 40,
  aiEvolutionMaxSporeDivisor: 2,
  aiDewTapLowMoisture: 8,
  aiDewTapMinNetMoisture: 1,
  aiPinForestVsSporeHeadMargin: 2,
  aiClaimMoistureWeight: 0.7,
  aiClaimMinNetMoistureAfter: 0,
  aiCrustClaimValue: 0.5,
  aiCounterBaseScore: 1.15,
  aiCounterStepPenalty: 0.3,
  aiCounterMaxDist: 3,
  aiActionDelayMs: 150,
  aiMaxActionsPerTurn: 60,

  // Yeast cells & Starter district constants
  yeastStarterCost: 6,
  yeastUnlockHexes: 15,
  yeastCellCost: 4,
  yeastWakeMoisture: 2,
  yeastLife: 8,
  yeastMaxAlive: 2,
  yeastMove: 2,
  yeastOutRange: 2,
  yeastOutAge: 2,
  yeastHp: 2,
  yeastFlourSugar: 2,
  yeastDigestTurns: 2,
  yeastLeechDiscount: 1,
  yeastLeechFactor: 0.5,

  // Rival AI yeast constants
  aiYeastMinSugar: 8,
  aiYeastSearchSteps: 8,
  aiYeastLeechNeighborBonus: 0.3,
  aiYeastLeechConquerBonus: 2,
  aiYeastLeechYieldWeight: 0.5,
  aiYeastFirstCellLeechBonus: 1,
  aiYeastDigestFlourScore: 2,
  aiYeastDigestAdjacentScore: 1.5,
  aiYeastDistPenalty: 0.1,

  // Start screen & match presentation constants
  matchStartBannerMs: 2000,
  startScreenDriftSpeedPxPerSec: 12,
  startScreenStorageKey: 'mold-city-choices-v1',
  defaultPlayerMold: 'penicillium' as MoldId,
  defaultRivalChoice: 'random' as 'random' | MoldId,
  defaultDifficulty: 'normal' as DifficultyId,
  defaultMapType: 'bread_slice' as MapTypeId,
  defaultTutorialEnabled: true,

  // Tutorial trigger thresholds
  tutorialBuildTipMaxTurns: 3,
  tutorialLowMoistureThreshold: 6,
  tutorialSwarmWarnRange: 3,
  tutorialVictoryAfterFrontlineTurns: 1,
  tutorialVictoryFallbackTurn: 12,

  maps: {
    bread_slice: {
      id: 'bread_slice',
      label: 'Bread Slice',
      dominationFraction: 0.45,
      checkDominationAtRoundEnd: false,
    },
    leftovers: {
      id: 'leftovers',
      label: 'Leftovers',
      dominationFraction: 0.52,
      checkDominationAtRoundEnd: true,
    },
    cutting_board: {
      id: 'cutting_board',
      label: 'Cutting Board',
      dominationFraction: 0.5,
      checkDominationAtRoundEnd: true,
    },
  } as Record<MapTypeId, MapTypeDefinition>,

  difficulties: {
    easy: {
      id: 'easy',
      label: 'Easy',
      rivalAttacksPerTurn: 1,
      aiPickTopN: 3,
      aiUseDefence: false,
      aiUseSaving: false,
      aiUseLookahead: false,
    },
    normal: {
      id: 'normal',
      label: 'Normal',
      rivalAttacksPerTurn: 3,
      aiPickTopN: 1,
      aiUseDefence: true,
      aiUseSaving: false,
      aiUseLookahead: false,
    },
    hard: {
      id: 'hard',
      label: 'Hard',
      rivalAttacksPerTurn: Number.POSITIVE_INFINITY,
      aiPickTopN: 1,
      aiUseDefence: true,
      aiUseSaving: true,
      aiUseLookahead: true,
    },
  } as Record<DifficultyId, DifficultyDefinition>,

  molds: {
    penicillium: {
      id: 'penicillium',
      name: 'Penicillium',
      role: 'Defender',
      color: '#19e3c2',
      textColor: '#7afce8',
      contrastText: '#061714',
      abilityText: 'Starts with Antibiotic Halo (range-2 Brushes)',
      startingTrait: 'antibiotic_halo',
      hasFireWaker: false,
    },
    neurospora: {
      id: 'neurospora',
      name: 'Neurospora',
      role: 'Spreader',
      color: '#ff6a1a',
      textColor: '#ff9a5c',
      contrastText: '#1a0902',
      abilityText: 'Fire Waker: claims cost -1 Sugar; claims Burnt Lands',
      startingTrait: null,
      hasFireWaker: true,
    },
    fusarium: {
      id: 'fusarium',
      name: 'Fusarium',
      role: 'Invader',
      color: '#e0349a',
      textColor: '#f78acb',
      contrastText: '#ffffff',
      abilityText: 'Starts with Invasive Hyphae (2 conquests/turn, -0.5x cost)',
      startingTrait: 'invasive_hyphae',
      hasFireWaker: false,
    },
    aspergillus: {
      id: 'aspergillus',
      name: 'Aspergillus',
      role: 'Digger',
      color: '#f2b632',
      textColor: '#fbd16b',
      contrastText: '#191202',
      abilityText: 'Starts with Citric Etch (claim Crust into Crumb)',
      startingTrait: 'citric_etch',
      hasFireWaker: false,
    },
    rhizopus: {
      id: 'rhizopus',
      name: 'Rhizopus',
      role: 'Jumper',
      color: '#dfe7ee',
      textColor: '#edf3f8',
      contrastText: '#0c131d',
      abilityText: 'Starts with Airborne Conidia (claim at distance 2)',
      startingTrait: 'airborne_conidia',
      hasFireWaker: false,
    },
    cladosporium: {
      id: 'cladosporium',
      name: 'Cladosporium',
      role: 'Fortress',
      color: '#6f5cff',
      textColor: '#b0a6ff',
      contrastText: '#ffffff',
      abilityText: 'Starts with Melanin Wall (harder to conquer)',
      startingTrait: 'melanin_wall',
      hasFireWaker: false,
    },
  } as Record<MoldId, MoldDefinition>,

  // District constants
  districtCostStep: 2,

  // Bacteria constants
  nestCount: 11,
  nestMinCapitalDist: 5,
  nestMinRivalCapitalDist: 5,
  nestMinOtherDist: 4,
  nestPlacementAttempts: 48,
  nestMaxHp: 4,
  nestWakeRange: 3,
  nestSpawnInterval: 4,
  nestMaxSwarms: 2,
  swarmMaxHp: 3,
  brushDamage: 1,
  attackCost: 4,
  attackDamage: 1,
  swarmDestroyReward: 2,
  nestDestroyReward: 10,

  // Debug & seed constants
  debugSugarGrant: 20,
  debugSkipTurns: 10,
  seedMin: 100000,
  seedMax: 999999,

  // Map generation parameters
  capitalCenterDist: 4,
  crustRidgeCount: 3,
  crustRidgeSteps: 9,
  crustRidgeStartClearance: 4,
  crustRidgeStepClearance: 3,
  blobStartClearance: 3,
  blobStartMinOtherDist: 3,
  blobGrowClearance: 2,
  startMarshCapitalDist: 2,
  startMarshExtraNeighbors: 2,
  mapGenMaxRetries: 64,

  // Kitchen counter map generation parameters (Leftovers & Cutting Board)
  counterMapCapitalCenterDist: 6,
  counterMapNestCount: 9,
  counterMapCrustRimCapSafeDist: 2,
  counterMapIslandMinCapDist: 5,
  counterMapIslandClearance: 2,

  // Leftovers (archipelago) parameters
  leftoversHomeIslandSize: 30,
  leftoversHomeAdvantage: 2,
  leftoversHomeSeedHillsFraction: 0.12,
  leftoversHomeCrustChance: 0.3,
  leftoversIslandMinSize: 7,
  leftoversIslandMaxSize: 16,
  leftoversIslandThemeFraction: 0.75,
  leftoversBreadIslandSeedHillsFraction: 0.15,
  leftoversBreadIslandCrustChance: 0.4,
  leftoversMorselCount: 18,
  leftoversIslandThemes: [
    'butter_plains',
    'butter_plains',
    'marsh',
    'marsh',
    'seed_hills',
    'flour_dunes',
    'jam_sea',
    'salt_field',
    'burnt_lands',
    'crumb',
    'butter_plains',
  ] as readonly TerrainType[],

  // Cutting Board (two continents) parameters
  cuttingBoardContinentSize: 110,
  cuttingBoardHomeAdvantage: 1,
  cuttingBoardPatchStartMinCapDist: 3,
  cuttingBoardPatchGrowMinCapDist: 2,
  cuttingBoardCrustChance: 0.25,
  cuttingBoardSmallIslandMinSize: 5,
  cuttingBoardSmallIslandMaxSize: 9,
  cuttingBoardSmallIslandThemeFraction: 0.7,
  cuttingBoardSmallIslandThemes: [
    'butter_plains',
    'marsh',
    'seed_hills',
  ] as readonly TerrainType[],
  cuttingBoardMorselCount: 12,
  cuttingBoardContinentPatches: [
    { terrain: 'seed_hills', minSize: 4, maxSize: 8 },
    { terrain: 'marsh', minSize: 6, maxSize: 10 },
    { terrain: 'butter_plains', minSize: 8, maxSize: 12 },
    { terrain: 'butter_plains', minSize: 8, maxSize: 12 },
    { terrain: 'flour_dunes', minSize: 8, maxSize: 12 },
    { terrain: 'jam_sea', minSize: 8, maxSize: 12 },
    { terrain: 'salt_field', minSize: 8, maxSize: 12 },
    { terrain: 'burnt_lands', minSize: 8, maxSize: 12 },
  ] as readonly RegionBlobSpec[],

  // Hex geometry, camera & animation parameters
  hexSize: 40,
  initialHexesAcross: 9,
  minZoomFactor: 0.28,
  maxZoomFactor: 2.35,
  panPaddingHexes: 1.5,
  tapMoveThresholdPx: 10,
  wheelZoomSensitivity: 0.0014,
  cameraPanAnimMs: 340,
  shadeVariationRange: 0.075,
  pulseSpeedRadPerMs: 0.0034,
  swarmMoveAnimMs: 300,
  eatenFlashMs: 550,
  nestSleepPulseRadPerMs: 0.002,
  nestAwakePulseRadPerMs: 0.0085,
  swarmJitterRadPerMs: 0.011,
  swarmDotCount: 10,

  // Exact region order and size ranges for map generation
  regions: [
    { terrain: 'jam_sea', minSize: 14, maxSize: 18 },
    { terrain: 'jam_sea', minSize: 14, maxSize: 18 },
    { terrain: 'butter_plains', minSize: 12, maxSize: 16 },
    { terrain: 'butter_plains', minSize: 12, maxSize: 16 },
    { terrain: 'salt_field', minSize: 8, maxSize: 12 },
    { terrain: 'salt_field', minSize: 8, maxSize: 12 },
    { terrain: 'burnt_lands', minSize: 8, maxSize: 12 },
    { terrain: 'burnt_lands', minSize: 8, maxSize: 12 },
    { terrain: 'flour_dunes', minSize: 10, maxSize: 14 },
    { terrain: 'flour_dunes', minSize: 10, maxSize: 14 },
    { terrain: 'marsh', minSize: 6, maxSize: 9 },
    { terrain: 'marsh', minSize: 6, maxSize: 9 },
    { terrain: 'marsh', minSize: 6, maxSize: 9 },
    { terrain: 'marsh', minSize: 6, maxSize: 9 },
    { terrain: 'seed_hills', minSize: 4, maxSize: 6 },
    { terrain: 'seed_hills', minSize: 4, maxSize: 6 },
    { terrain: 'seed_hills', minSize: 4, maxSize: 6 },
    { terrain: 'seed_hills', minSize: 4, maxSize: 6 },
    { terrain: 'seed_hills', minSize: 4, maxSize: 6 },
    { terrain: 'seed_hills', minSize: 4, maxSize: 6 },
  ] as readonly RegionBlobSpec[],

  // Visual palette constants
  colors: {
    background: '#0b0d12',
    colonyOverlay: '#19e3c2',
    colonyBorder: '#19e3c2',
    colonyBorderCore: '#7afce8',
    capitalHighlight: '#c6fff6',
    capitalMid: '#19e3c2',
    capitalEdge: '#0b8f7b',
    districtFill: '#19e3c2',
    districtStroke: '#92ffed',
    rivalOverlay: '#ff6a1a',
    rivalBorder: '#ff6a1a',
    rivalBorderCore: '#ffb68a',
    rivalCapitalHighlight: '#fff0e0',
    rivalCapitalMid: '#ff6a1a',
    rivalCapitalEdge: '#9e2e06',
    rivalDistrictFill: '#ff6a1a',
    rivalDistrictStroke: '#ffc299',
    contactRidgeBase: '#090a0d',
    contactRidgeMid: '#1e2430',
    contactRidgeHighlight: '#cbd5e1',
    amylaseVeinGlow: '#f59e0b',
    amylaseVeinCore: '#fef08a',
    mycotoxinBead: '#a855f7',
    mycotoxinBeadLight: '#e9d5ff',
    rhizomorphCord: '#eef7ea',
    nestDark: '#263b14',
    nestMid: '#45661d',
    nestHighlight: '#7ea629',
    nestPip: '#b8e827',
    swarmDot: '#d7ff2e',
    swarmDotAlt: '#9ce019',
    eatenFlash: '#ef4444',
    yeastFill: '#f3e2b3',
    yeastLeechRing: '#ef4444',
  },

  traits: {
    amylase_burst: {
      id: 'amylase_burst',
      tier: 1,
      category: 'digest',
      name: 'Amylase Burst',
      effectText: '+1 Sugar per turn from every Crumb hex',
      baseCost: 25,
      adaptTarget: 12,
      adaptConditionLabel: 'own 12 Crumb',
    },
    glycerol_core: {
      id: 'glycerol_core',
      tier: 1,
      category: 'digest',
      name: 'Glycerol Core',
      effectText: 'Claim Jam Sea hexes (+3 Sugar each)',
      baseCost: 60,
      adaptTarget: 3,
      adaptConditionLabel: '3 hexes touch Jam Sea',
    },
    melanin_wall: {
      id: 'melanin_wall',
      tier: 1,
      category: 'defend',
      name: 'Melanin Wall',
      effectText: 'Enemy needs +2 more neighbours to conquer',
      baseCost: 25,
      adaptTarget: 2,
      adaptConditionLabel: 'lose 2 hexes to conquest',
    },
    antibiotic_halo: {
      id: 'antibiotic_halo',
      tier: 1,
      category: 'defend',
      name: 'Antibiotic Halo',
      effectText: 'Brushes & Capital damage bacteria at range 2',
      baseCost: 25,
      adaptTarget: 1,
      adaptConditionLabel: 'destroy 1 nest',
    },
    airborne_conidia: {
      id: 'airborne_conidia',
      tier: 1,
      category: 'disperse',
      name: 'Airborne Conidia',
      effectText: 'Claim free hexes at distance 2 (+2 Sugar)',
      baseCost: 25,
      adaptTarget: 20,
      adaptConditionLabel: 'own 20 hexes',
    },
    salt_pump: {
      id: 'salt_pump',
      tier: 1,
      category: 'disperse',
      name: 'Salt Pump',
      effectText: 'Claim Salt Field hexes (+2 Spores each)',
      baseCost: 60,
      adaptTarget: 3,
      adaptConditionLabel: '3 hexes touch Salt Field',
    },
    rhizomorph_cords: {
      id: 'rhizomorph_cords',
      tier: 2,
      category: 'digest',
      name: 'Rhizomorph Cords',
      effectText: '+1 output from every Pin Forest, Dew Tap & Spore Head',
      baseCost: 120,
      adaptTarget: 10,
      adaptConditionLabel: 'own 10 districts',
    },
    citric_etch: {
      id: 'citric_etch',
      tier: 2,
      category: 'digest',
      name: 'Citric Etch',
      effectText: 'Claim Crust (+4 Sugar); turns to Crumb (no Domination)',
      baseCost: 200,
      adaptTarget: 4,
      adaptConditionLabel: '4 hexes touch Crust',
    },
    antibiotic_surge: {
      id: 'antibiotic_surge',
      tier: 2,
      category: 'defend',
      name: 'Antibiotic Surge',
      effectText: 'Brushes & Capital deal 2 damage instead of 1',
      baseCost: 120,
      adaptTarget: 3,
      adaptConditionLabel: 'destroy 3 nests',
    },
    mycotoxin: {
      id: 'mycotoxin',
      tier: 2,
      category: 'defend',
      name: 'Mycotoxin',
      effectText: 'Hexes cost +1x more to conquer; eating swarms take 1 dmg',
      baseCost: 120,
      adaptTarget: 5,
      adaptConditionLabel: 'lose 5 hexes',
    },
    hyphal_fusion: {
      id: 'hyphal_fusion',
      tier: 2,
      category: 'disperse',
      name: 'Hyphal Fusion',
      effectText: 'Claim cost becomes 2 + floor(hexes / 3)',
      baseCost: 120,
      adaptTarget: 40,
      adaptConditionLabel: 'own 40 hexes',
    },
    invasive_hyphae: {
      id: 'invasive_hyphae',
      tier: 2,
      category: 'disperse',
      name: 'Invasive Hyphae',
      effectText: 'Conquer 2 hexes/turn; conquests cost -0.5x less',
      baseCost: 200,
      adaptTarget: 4,
      adaptConditionLabel: 'conquer 4 hexes',
    },
  } as Record<TraitId, TraitDefinition>,

  districts: {
    pin_forest: {
      id: 'pin_forest',
      name: 'Pin Forest',
      baseCost: 6,
      baseYield: { sugar: 2, moisture: 0, spores: 0 },
      bonusTerrain: 'seed_hills',
      bonusYield: { sugar: 3, moisture: 0, spores: 0 },
      fightsBacteria: false,
    },
    dew_tap: {
      id: 'dew_tap',
      name: 'Dew Tap',
      baseCost: 6,
      baseYield: { sugar: 0, moisture: 2, spores: 0 },
      bonusTerrain: 'marsh',
      bonusYield: { sugar: 0, moisture: 3, spores: 0 },
      fightsBacteria: false,
    },
    spore_head: {
      id: 'spore_head',
      name: 'Spore Head',
      baseCost: 10,
      baseYield: { sugar: 0, moisture: 0, spores: 2 },
      bonusTerrain: 'butter_plains',
      bonusYield: { sugar: 0, moisture: 0, spores: 3 },
      fightsBacteria: false,
    },
    brush: {
      id: 'brush',
      name: 'Brush',
      baseCost: 8,
      baseYield: { sugar: 0, moisture: 0, spores: 0 },
      bonusTerrain: null,
      bonusYield: null,
      fightsBacteria: true,
    },
    starter: {
      id: 'starter',
      name: 'Starter',
      baseCost: 6,
      baseYield: { sugar: 0, moisture: 0, spores: 0 },
      bonusTerrain: null,
      bonusYield: null,
      fightsBacteria: false,
    },
  } as Record<DistrictType, DistrictDefinition>,

  terrains: {
    crumb: {
      id: 'crumb',
      name: 'Crumb',
      yield: { sugar: 1, moisture: 0, spores: 0 },
      habitable: true,
      blocks: false,
      claimDiscount: 0,
      color: '#d9b98a',
    },
    seed_hills: {
      id: 'seed_hills',
      name: 'Seed Hills',
      yield: { sugar: 2, moisture: 0, spores: 0 },
      habitable: true,
      blocks: false,
      claimDiscount: 0,
      color: '#b8862f',
    },
    marsh: {
      id: 'marsh',
      name: 'Marsh',
      yield: { sugar: 0, moisture: 2, spores: 0 },
      habitable: true,
      blocks: false,
      claimDiscount: 0,
      color: '#4f8f8a',
    },
    butter_plains: {
      id: 'butter_plains',
      name: 'Butter Plains',
      yield: { sugar: 1, moisture: 0, spores: 1 },
      habitable: true,
      blocks: false,
      claimDiscount: 0,
      color: '#f1dd7a',
    },
    flour_dunes: {
      id: 'flour_dunes',
      name: 'Flour Dunes',
      yield: { sugar: 0, moisture: 0, spores: 0 },
      habitable: true,
      blocks: false,
      claimDiscount: 1,
      color: '#efe9dc',
    },
    jam_sea: {
      id: 'jam_sea',
      name: 'Jam Sea',
      yield: { sugar: 0, moisture: 0, spores: 0 },
      habitable: false,
      blocks: false,
      claimDiscount: 0,
      color: '#8e1f3c',
    },
    salt_field: {
      id: 'salt_field',
      name: 'Salt Field',
      yield: { sugar: 0, moisture: 0, spores: 0 },
      habitable: false,
      blocks: false,
      claimDiscount: 0,
      color: '#cfe3ee',
    },
    burnt_lands: {
      id: 'burnt_lands',
      name: 'Burnt Lands',
      yield: { sugar: 0, moisture: 0, spores: 0 },
      habitable: false,
      blocks: false,
      claimDiscount: 0,
      color: '#2b2622',
    },
    crust: {
      id: 'crust',
      name: 'Crust',
      yield: { sugar: 0, moisture: 0, spores: 0 },
      habitable: false,
      blocks: true,
      claimDiscount: 0,
      color: '#5a3a22',
    },
    counter: {
      id: 'counter',
      name: 'Counter',
      yield: { sugar: 0, moisture: 0, spores: 0 },
      habitable: false,
      blocks: false,
      claimDiscount: 0,
      color: '#525d6d',
    },
    morsel: {
      id: 'morsel',
      name: 'Morsel',
      yield: { sugar: 1, moisture: 0, spores: 0 },
      habitable: true,
      blocks: false,
      claimDiscount: 0,
      color: '#d8b86a',
    },
  } as Record<TerrainType, TerrainDefinition>,
} as const;

export const MAP_TYPE_ORDER: readonly MapTypeId[] = [
  'bread_slice',
  'leftovers',
  'cutting_board',
];

export const ORIGIN_COORD: AxialCoord = { q: 0, r: 0 };

/**
 * Six pointy-top axial directions ordered to match hex edges 0..5:
 * Edge i runs from corner[i] (60*i - 30 deg) to corner[(i+1)%6].
 */
export const HEX_DIRECTIONS: readonly AxialCoord[] = [
  { q: 1, r: 0 },   // Edge 0: East (0 deg)
  { q: 0, r: 1 },   // Edge 1: South-East (+60 deg)
  { q: -1, r: 1 },  // Edge 2: South-West (+120 deg)
  { q: -1, r: 0 },  // Edge 3: West (180 deg)
  { q: 0, r: -1 },  // Edge 4: North-West (-120 deg)
  { q: 1, r: -1 },  // Edge 5: North-East (-60 deg)
];

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function getNeighborCoords(coord: AxialCoord): AxialCoord[] {
  return HEX_DIRECTIONS.map((dir) => ({
    q: coord.q + dir.q,
    r: coord.r + dir.r,
  }));
}

export function getTerrainDefinition(terrain: TerrainType): TerrainDefinition {
  return CONFIG.terrains[terrain];
}

export function getDistrictDefinition(district: DistrictType): DistrictDefinition {
  return CONFIG.districts[district];
}

export function getTraitDefinition(trait: TraitId): TraitDefinition {
  return CONFIG.traits[trait];
}

export function getMoldDefinition(mold: MoldId): MoldDefinition {
  return CONFIG.molds[mold];
}

export function getDifficultyDefinition(
  difficulty: DifficultyId
): DifficultyDefinition {
  return CONFIG.difficulties[difficulty];
}

export function getMapTypeDefinition(mapType: MapTypeId): MapTypeDefinition {
  return CONFIG.maps[mapType];
}

export function getColonyMold(
  state: Pick<GameState, 'playerMold' | 'rival'>,
  colony: ColonyId
): MoldId {
  return colony === 'player' ? state.playerMold : state.rival.mold;
}

export function hasFireWaker(mold: MoldId): boolean {
  return CONFIG.molds[mold].hasFireWaker;
}

export function getRivalAttacksPerTurn(
  state: Pick<GameState, 'difficulty'>
): number {
  return CONFIG.difficulties[state.difficulty].rivalAttacksPerTurn;
}

export function resolveRivalMold(
  playerMold: MoldId,
  rivalChoice: 'random' | MoldId,
  randomFn: () => number = Math.random
): MoldId {
  if (rivalChoice !== 'random' && rivalChoice !== playerMold) {
    return rivalChoice;
  }
  const pool = MOLD_ORDER.filter((m) => m !== playerMold);
  const idx = Math.floor(randomFn() * pool.length) % pool.length;
  return pool[idx];
}

function defaultMoldForColony(colony: ColonyId): MoldId {
  return colony === 'rival' ? 'neurospora' : 'penicillium';
}

export function getColonyTraits(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId
): readonly TraitId[] {
  return colony === 'player' ? state.playerTraits : state.rival.traits;
}

export function hasColonyTrait(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId,
  trait: TraitId
): boolean {
  return getColonyTraits(state, colony).includes(trait);
}

/**
 * Counts owned traits toward the Tier 2 unlock requirement (4 traits).
 * Starting traits (including Tier 2 starting traits like Invasive Hyphae or Citric Etch)
 * count toward the 4 traits needed to unlock the rest of Tier 2.
 */
export function countTier1TraitsOwned(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId
): number {
  return getColonyTraits(state, colony).length;
}

export function isTier2Unlocked(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId
): boolean {
  return countTier1TraitsOwned(state, colony) >= CONFIG.tier2UnlockCount;
}

export function isHabitableTerrain(terrain: TerrainType): boolean {
  return CONFIG.terrains[terrain].habitable;
}

export function isHabitableForColony(
  colony: ColonyId,
  terrain: TerrainType,
  traits: readonly TraitId[] = [],
  mold: MoldId = defaultMoldForColony(colony)
): boolean {
  if (hasFireWaker(mold) && terrain === 'burnt_lands') {
    return true;
  }
  if (terrain === 'jam_sea' && traits.includes('glycerol_core')) {
    return true;
  }
  if (terrain === 'salt_field' && traits.includes('salt_pump')) {
    return true;
  }
  if (terrain === 'crust' && traits.includes('citric_etch')) {
    return true;
  }
  return CONFIG.terrains[terrain].habitable;
}

export function getTerrainYieldForColony(
  colony: ColonyId,
  terrain: TerrainType,
  traits: readonly TraitId[] = [],
  mold: MoldId = defaultMoldForColony(colony)
): ResourceYield {
  if (hasFireWaker(mold) && terrain === 'burnt_lands') {
    return CONFIG.rivalBurntLandsYield;
  }
  if (terrain === 'jam_sea' && traits.includes('glycerol_core')) {
    return CONFIG.glycerolJamSeaYield;
  }
  if (terrain === 'salt_field' && traits.includes('salt_pump')) {
    return CONFIG.saltPumpSaltFieldYield;
  }
  if (terrain === 'crumb' && traits.includes('amylase_burst')) {
    return {
      sugar: CONFIG.terrains.crumb.yield.sugar + CONFIG.amylaseCrumbSugarBonus,
      moisture: CONFIG.terrains.crumb.yield.moisture,
      spores: CONFIG.terrains.crumb.yield.spores,
    };
  }
  return CONFIG.terrains[terrain].yield;
}

export function getColonyCapitalCoord(
  state: Pick<GameState, 'playerCapitalCoord' | 'rival'>,
  colony: ColonyId
): AxialCoord {
  return colony === 'player'
    ? state.playerCapitalCoord
    : state.rival.capitalCoord;
}

export function countColonyHexes(
  hexes: Map<string, HexTile>,
  colony: ColonyId
): number {
  let count = 0;
  for (const hex of hexes.values()) {
    if (hex.owner === colony) count++;
  }
  return count;
}

export function countOwnedHexes(hexes: Map<string, HexTile>): number {
  return countColonyHexes(hexes, 'player');
}

export function countColonyTerrainHexes(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  terrain: TerrainType
): number {
  let count = 0;
  for (const hex of hexes.values()) {
    if (hex.owner === colony && hex.terrain === terrain) count++;
  }
  return count;
}

export function countColonyHexesTouchingTerrain(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  terrain: TerrainType
): number {
  let count = 0;
  for (const hex of hexes.values()) {
    if (hex.owner !== colony) continue;
    let touches = false;
    for (const dir of HEX_DIRECTIONS) {
      const neighbor = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (neighbor && neighbor.terrain === terrain) {
        touches = true;
        break;
      }
    }
    if (touches) count++;
  }
  return count;
}

export function countColonyDistricts(
  hexes: Map<string, HexTile>,
  colony: ColonyId
): number {
  let count = 0;
  for (const hex of hexes.values()) {
    if (hex.owner === colony && hex.district !== null) count++;
  }
  return count;
}

export function getTraitAdaptationProgress(
  state: GameState,
  colony: ColonyId,
  trait: TraitId
): number {
  switch (trait) {
    case 'amylase_burst':
      return countColonyTerrainHexes(state.hexes, colony, 'crumb');
    case 'glycerol_core':
      return countColonyHexesTouchingTerrain(state.hexes, colony, 'jam_sea');
    case 'melanin_wall':
      return colony === 'player'
        ? state.playerHexesLostToConquest
        : state.rival.hexesLostToConquest;
    case 'antibiotic_halo':
      return colony === 'player'
        ? state.nestsDestroyed
        : state.rival.nestsDestroyed;
    case 'airborne_conidia':
      return countColonyHexes(state.hexes, colony);
    case 'salt_pump':
      return countColonyHexesTouchingTerrain(state.hexes, colony, 'salt_field');
    case 'rhizomorph_cords':
      return countColonyDistricts(state.hexes, colony);
    case 'citric_etch':
      return countColonyHexesTouchingTerrain(state.hexes, colony, 'crust');
    case 'antibiotic_surge':
      return colony === 'player'
        ? state.nestsDestroyed
        : state.rival.nestsDestroyed;
    case 'mycotoxin':
      return colony === 'player'
        ? state.playerHexesLostTotal
        : state.rival.hexesLostTotal;
    case 'hyphal_fusion':
      return countColonyHexes(state.hexes, colony);
    case 'invasive_hyphae':
      return colony === 'player'
        ? state.playerHexesConquered
        : state.rival.hexesConquered;
  }
}

export function isTraitHalfPrice(
  state: GameState,
  colony: ColonyId,
  trait: TraitId
): boolean {
  const def = CONFIG.traits[trait];
  return getTraitAdaptationProgress(state, colony, trait) >= def.adaptTarget;
}

export function getTraitCurrentCost(
  state: GameState,
  colony: ColonyId,
  trait: TraitId
): number {
  const def = CONFIG.traits[trait];
  if (isTraitHalfPrice(state, colony, trait)) {
    return Math.ceil(def.baseCost / CONFIG.traitHalfPriceDivisor);
  }
  return def.baseCost;
}

export function getTraitStatusInfo(
  state: GameState,
  colony: ColonyId,
  trait: TraitId
): TraitStatusInfo {
  const def = CONFIG.traits[trait];
  const owned = hasColonyTrait(state, colony, trait);
  const ownedForUnlock = countTier1TraitsOwned(state, colony);
  const locked =
    def.tier === 2 && !owned && ownedForUnlock < CONFIG.tier2UnlockCount;
  const progress = getTraitAdaptationProgress(state, colony, trait);
  const halfPrice = progress >= def.adaptTarget;
  const currentCost = halfPrice
    ? Math.ceil(def.baseCost / CONFIG.traitHalfPriceDivisor)
    : def.baseCost;
  const spores =
    colony === 'player' ? state.resources.spores : state.rival.resources.spores;
  return {
    id: trait,
    tier: def.tier,
    owned,
    locked,
    tier1OwnedCount: Math.min(CONFIG.tier2UnlockCount, ownedForUnlock),
    unlockTarget: CONFIG.tier2UnlockCount,
    baseCost: def.baseCost,
    currentCost,
    isHalfPrice: halfPrice,
    progress,
    target: def.adaptTarget,
    affordable: !owned && !locked && !state.isGameOver && spores >= currentCost,
  };
}

export function hasAnyAffordableTrait(
  state: GameState,
  colony: ColonyId
): boolean {
  if (state.isGameOver) return false;
  for (const trait of TRAIT_ORDER) {
    if (getTraitStatusInfo(state, colony, trait).affordable) {
      return true;
    }
  }
  return false;
}

export function getHabitableControlSummary(
  hexes: Map<string, HexTile>,
  mapType: MapTypeId = 'bread_slice'
): HabitableControlSummary {
  let totalHabitable = 0;
  let playerHabitable = 0;
  let rivalHabitable = 0;

  const isCounterMap = mapType !== 'bread_slice';

  for (const hex of hexes.values()) {
    // Crust hexes etched into Crumb via Citric Etch never count for Domination.
    // Counter (bridge) hexes never count for Domination.
    if (hex.etchedFromCrust) continue;
    if (isCounterMap) {
      if (hex.terrain === 'crust' || hex.terrain === 'counter') continue;
    } else {
      if (!isHabitableTerrain(hex.terrain)) continue;
    }
    totalHabitable++;
    if (hex.owner === 'player') playerHabitable++;
    else if (hex.owner === 'rival') rivalHabitable++;
  }

  return { totalHabitable, playerHabitable, rivalHabitable };
}

export function checkDominationWinner(
  hexes: Map<string, HexTile>,
  mapType: MapTypeId = 'bread_slice'
): ColonyId | null {
  const { totalHabitable, playerHabitable, rivalHabitable } =
    getHabitableControlSummary(hexes, mapType);
  if (totalHabitable === 0) return null;
  const mapDef = CONFIG.maps[mapType];
  const threshold = totalHabitable * mapDef.dominationFraction;
  if (mapDef.checkDominationAtRoundEnd) {
    if (playerHabitable >= threshold || rivalHabitable >= threshold) {
      return playerHabitable >= rivalHabitable ? 'player' : 'rival';
    }
    return null;
  }
  if (playerHabitable >= threshold) return 'player';
  if (rivalHabitable >= threshold) return 'rival';
  return null;
}

export function getNextUpkeep(ownedHexCount: number): number {
  return Math.ceil(ownedHexCount / CONFIG.upkeepDivisor);
}

export function getDistrictCost(
  district: DistrictType,
  districtsBuiltCount: Record<DistrictType, number>
): number {
  if (district === 'starter') {
    return CONFIG.yeastStarterCost;
  }
  const def = CONFIG.districts[district];
  return def.baseCost + districtsBuiltCount[district] * CONFIG.districtCostStep;
}

export function getDistrictYield(
  district: DistrictType,
  terrain: TerrainType,
  traits: readonly TraitId[] = []
): ResourceYield {
  const def = CONFIG.districts[district];
  const base =
    def.bonusTerrain === terrain && def.bonusYield
      ? def.bonusYield
      : def.baseYield;

  if (!traits.includes('rhizomorph_cords') || def.fightsBacteria) {
    return base;
  }

  const bonus = CONFIG.rhizomorphDistrictBonus;
  return {
    sugar: base.sugar > 0 ? base.sugar + bonus : 0,
    moisture: base.moisture > 0 ? base.moisture + bonus : 0,
    spores: base.spores > 0 ? base.spores + bonus : 0,
  };
}

export function getClaimCostForColony(
  colony: ColonyId,
  terrain: TerrainType,
  ownedHexCount: number,
  isDrought: boolean,
  isAirborneDistance2: boolean = false,
  traits: readonly TraitId[] = [],
  mold: MoldId = defaultMoldForColony(colony)
): number {
  const growthDivisor = traits.includes('hyphal_fusion')
    ? CONFIG.hyphalFusionClaimGrowthDivisor
    : CONFIG.claimGrowthDivisor;
  const base = CONFIG.claimBaseCost + Math.floor(ownedHexCount / growthDivisor);
  const terrainDiscount =
    terrain === 'flour_dunes' ? CONFIG.flourDunesDiscount : 0;
  const colonyDiscount = hasFireWaker(mold) ? CONFIG.rivalClaimDiscount : 0;
  const adjusted = Math.max(
    CONFIG.minClaimCost,
    base - terrainDiscount - colonyDiscount
  );
  const normalCost = isDrought
    ? adjusted * CONFIG.droughtCostMultiplier
    : adjusted;
  const airborneExtra = isAirborneDistance2 ? CONFIG.airborneExtraSugarCost : 0;
  const crustExtra = terrain === 'crust' ? CONFIG.citricEtchExtraSugarCost : 0;
  const bridgeExtra = terrain === 'counter' ? CONFIG.bridgeExtra : 0;
  return normalCost + airborneExtra + crustExtra + bridgeExtra;
}

export function getClaimCost(
  terrain: TerrainType,
  ownedHexCount: number,
  isDrought: boolean,
  traits: readonly TraitId[] = [],
  mold: MoldId = 'penicillium'
): number {
  return getClaimCostForColony(
    'player',
    terrain,
    ownedHexCount,
    isDrought,
    false,
    traits,
    mold
  );
}

export function getClaimCostForHex(
  state: GameState,
  colony: ColonyId,
  key: string
): number | null {
  const hex = state.hexes.get(key);
  if (!hex) return null;
  const ownedCount = countColonyHexes(state.hexes, colony);
  const isDrought = colony === 'player' ? state.isDrought : state.rival.isDrought;
  const traits = getColonyTraits(state, colony);
  const mold = getColonyMold(state, colony);
  const adjacent = isAdjacentToColony(state.hexes, hex, colony);
  const isAirborneDist2 =
    !adjacent &&
    traits.includes('airborne_conidia') &&
    isColonyWithinDistance(state.hexes, hex, colony, CONFIG.airborneClaimRange);

  return getClaimCostForColony(
    colony,
    hex.terrain,
    ownedCount,
    isDrought,
    isAirborneDist2,
    traits,
    mold
  );
}

export function getConquestMultiplier(
  attackerTraits: readonly TraitId[] = [],
  defenderTraits: readonly TraitId[] = []
): number {
  let mult = CONFIG.conquestCostMultiplier;
  if (attackerTraits.includes('invasive_hyphae')) {
    mult -= CONFIG.invasiveHyphaeConquestMultiplierReduction;
  }
  if (defenderTraits.includes('mycotoxin')) {
    mult += CONFIG.mycotoxinConquestMultiplierBonus;
  }
  return mult;
}

export function getConquestCostForColony(
  colony: ColonyId,
  terrain: TerrainType,
  ownedHexCount: number,
  isDrought: boolean,
  attackerTraits: readonly TraitId[] = [],
  defenderTraits: readonly TraitId[] = [],
  attackerMold: MoldId = defaultMoldForColony(colony)
): number {
  const claimCost = getClaimCostForColony(
    colony,
    terrain,
    ownedHexCount,
    isDrought,
    false,
    attackerTraits,
    attackerMold
  );
  const multiplier = getConquestMultiplier(attackerTraits, defenderTraits);
  return Math.ceil(claimCost * multiplier);
}

export function getMaxConquestsPerTurn(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId
): number {
  return hasColonyTrait(state, colony, 'invasive_hyphae')
    ? CONFIG.invasiveHyphaeMaxConquestsPerTurn
    : CONFIG.maxConquestsPerTurn;
}

export function getRequiredConquestMargin(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  defender: ColonyId
): number {
  return hasColonyTrait(state, defender, 'melanin_wall')
    ? CONFIG.melaninConquestMargin
    : CONFIG.baseConquestMargin;
}

export function isOuterEdgeCrust(coord: AxialCoord): boolean {
  return hexDistance(coord, { q: 0, r: 0 }) >= CONFIG.mapRadius;
}

export function isDigestibleTerrainForYeast(
  hex: HexTile,
  ignoreBurnt: boolean = false
): boolean {
  if (hex.terrain === 'crust') {
    return !isOuterEdgeCrust(hex);
  }
  if (!ignoreBurnt && hex.terrain === 'burnt_lands' && hex.owner === null) {
    return true;
  }
  return false;
}

export function getYeastAtKey(
  yeastCells: readonly YeastCell[],
  key: string
): YeastCell | undefined {
  return yeastCells.find((c) => c.key === key);
}

export function countColonyYeastCells(
  yeastCells: readonly YeastCell[],
  colony: ColonyId
): number {
  let count = 0;
  for (const cell of yeastCells) {
    if (cell.owner === colony) count++;
  }
  return count;
}

export function findColonyStarterHex(
  hexes: Map<string, HexTile>,
  colony: ColonyId
): HexTile | null {
  for (const hex of hexes.values()) {
    if (hex.owner === colony && hex.district === 'starter') {
      return hex;
    }
  }
  return null;
}

export function hasColonyStarter(
  hexes: Map<string, HexTile>,
  colony: ColonyId
): boolean {
  return findColonyStarterHex(hexes, colony) !== null;
}

export function isYeastOutsideTerritory(
  hexes: Map<string, HexTile>,
  cell: Pick<YeastCell, 'key' | 'owner'>
): boolean {
  const standingHex = hexes.get(cell.key);
  return !standingHex || standingHex.owner !== cell.owner;
}

export function getYeastTurnsLeft(
  hexes: Map<string, HexTile>,
  cell: Pick<YeastCell, 'key' | 'owner' | 'age'>
): number {
  const remainingAge = Math.max(1, CONFIG.yeastLife - cell.age);
  const ageRate = isYeastOutsideTerritory(hexes, cell) ? CONFIG.yeastOutAge : 1;
  return Math.max(1, Math.ceil(remainingAge / ageRate));
}

export function countColonyAntibioticSourcesInRange(
  hexes: Map<string, HexTile>,
  shooterColony: ColonyId,
  shooterTraits: readonly TraitId[],
  coord: AxialCoord
): number {
  const range = shooterTraits.includes('antibiotic_halo')
    ? CONFIG.antibioticHaloRange
    : CONFIG.baseBrushRange;
  let count = 0;
  for (const hex of hexes.values()) {
    if (hex.owner !== shooterColony) continue;
    if (!hex.isCapital && hex.district !== 'brush') continue;
    if (hexDistance(hex, coord) <= range) {
      count += 1;
    }
  }
  return count;
}

export function isHexInColonyAntibioticRange(
  state: Pick<GameState, 'hexes' | 'playerTraits' | 'rival'>,
  shooterColony: ColonyId,
  coord: AxialCoord
): boolean {
  const traits =
    shooterColony === 'player' ? state.playerTraits : state.rival.traits;
  return (
    countColonyAntibioticSourcesInRange(state.hexes, shooterColony, traits, coord) > 0
  );
}

export function getYeastDigestTargetHex(
  hexes: Map<string, HexTile>,
  cell: Pick<YeastCell, 'q' | 'r' | 'mode' | 'dormant'>,
  ignoreBurnt: boolean = false
): HexTile | null {
  if (cell.dormant || cell.mode !== 'digest') return null;
  const candidates: HexTile[] = [];
  for (const dir of HEX_DIRECTIONS) {
    const nb = hexes.get(hexKey(cell.q + dir.q, cell.r + dir.r));
    if (nb && isDigestibleTerrainForYeast(nb, ignoreBurnt)) {
      candidates.push(nb);
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => (a.q !== b.q ? a.q - b.q : a.r - b.r));
  return candidates[0];
}

export function pruneOutOfContactYeastCells(
  yeastCells: readonly YeastCell[],
  hexes: Map<string, HexTile>
): {
  nextYeastCells: YeastCell[];
  playerLostContact: boolean;
  rivalLostContact: boolean;
} {
  const nextYeastCells: YeastCell[] = [];
  let playerLostContact = false;
  let rivalLostContact = false;

  for (const cell of yeastCells) {
    if (!isColonyWithinDistance(hexes, cell, cell.owner, CONFIG.yeastOutRange)) {
      if (cell.owner === 'player') playerLostContact = true;
      else rivalLostContact = true;
      continue;
    }
    nextYeastCells.push(cell);
  }

  return { nextYeastCells, playerLostContact, rivalLostContact };
}

export function hasAdjacentColonyLeech(
  yeastCells: readonly YeastCell[],
  colony: ColonyId,
  coord: AxialCoord
): boolean {
  for (const cell of yeastCells) {
    if (
      !cell.dormant &&
      cell.owner === colony &&
      cell.mode === 'leech' &&
      hexDistance(cell, coord) <= 1
    ) {
      return true;
    }
  }
  return false;
}

export function isHexLeechedByEnemy(
  yeastCells: readonly YeastCell[],
  owner: ColonyId,
  coord: AxialCoord
): boolean {
  const enemy: ColonyId = owner === 'player' ? 'rival' : 'player';
  return hasAdjacentColonyLeech(yeastCells, enemy, coord);
}

export function getRequiredConquestMarginForHex(
  state: Pick<GameState, 'playerTraits' | 'rival' | 'yeastCells'>,
  attacker: ColonyId,
  defender: ColonyId,
  coord: AxialCoord
): number {
  const base = getRequiredConquestMargin(state, defender);
  const discount = hasAdjacentColonyLeech(state.yeastCells, attacker, coord)
    ? CONFIG.yeastLeechDiscount
    : 0;
  return base - discount;
}

export function countNeighborOwners(
  hexes: Map<string, HexTile>,
  coord: AxialCoord
): NeighborCounts {
  let player = 0;
  let rival = 0;
  for (const dir of HEX_DIRECTIONS) {
    const neighbor = hexes.get(hexKey(coord.q + dir.q, coord.r + dir.r));
    if (!neighbor) continue;
    if (neighbor.owner === 'player') player++;
    else if (neighbor.owner === 'rival') rival++;
  }
  return { player, rival };
}

export function isAdjacentToColony(
  hexes: Map<string, HexTile>,
  coord: AxialCoord,
  colony: ColonyId
): boolean {
  for (const dir of HEX_DIRECTIONS) {
    const neighbor = hexes.get(hexKey(coord.q + dir.q, coord.r + dir.r));
    if (neighbor?.owner === colony) {
      return true;
    }
  }
  return false;
}

export function isColonyWithinDistance(
  hexes: Map<string, HexTile>,
  coord: AxialCoord,
  colony: ColonyId,
  maxDist: number
): boolean {
  for (const hex of hexes.values()) {
    if (hex.owner === colony && hexDistance(hex, coord) <= maxDist) {
      return true;
    }
  }
  return false;
}

export function isAdjacentToOwned(
  hexes: Map<string, HexTile>,
  coord: AxialCoord
): boolean {
  return isAdjacentToColony(hexes, coord, 'player');
}

export function isAnyColonyWithinDistance(
  hexes: Map<string, HexTile>,
  coord: AxialCoord,
  maxDist: number
): boolean {
  for (const hex of hexes.values()) {
    if (hex.owner !== null && hexDistance(hex, coord) <= maxDist) {
      return true;
    }
  }
  return false;
}

export function isAnyOwnedWithinDistance(
  hexes: Map<string, HexTile>,
  coord: AxialCoord,
  maxDist: number
): boolean {
  return isAnyColonyWithinDistance(hexes, coord, maxDist);
}

export function getNestAtKey(
  nests: readonly BacteriaNest[],
  key: string
): BacteriaNest | undefined {
  return nests.find((n) => n.key === key);
}

export function getSwarmAtKey(
  swarms: readonly BacteriaSwarm[],
  key: string
): BacteriaSwarm | undefined {
  return swarms.find((s) => s.key === key);
}

export function getClaimableHexKeysForColony(
  state: GameState,
  colony: ColonyId
): Set<string> {
  const claimable = new Set<string>();
  if (state.isGameOver) return claimable;

  const traits = getColonyTraits(state, colony);
  const mold = getColonyMold(state, colony);
  const maxRange = traits.includes('airborne_conidia')
    ? CONFIG.airborneClaimRange
    : 1;

  const blockedKeys = new Set<string>();
  for (const nest of state.nests) blockedKeys.add(nest.key);
  for (const swarm of state.swarms) blockedKeys.add(swarm.key);

  const ownedTiles: HexTile[] = [];
  for (const hex of state.hexes.values()) {
    if (hex.owner === colony) ownedTiles.push(hex);
  }

  for (const hex of state.hexes.values()) {
    if (hex.owner !== null) continue;
    if (blockedKeys.has(hex.key)) continue;

    // Any mold can claim a Counter hex directly adjacent to its territory (bridge)
    if (hex.terrain === 'counter') {
      for (const owned of ownedTiles) {
        if (hexDistance(owned, hex) === 1) {
          claimable.add(hex.key);
          break;
        }
      }
      continue;
    }

    if (!isHabitableForColony(colony, hex.terrain, traits, mold)) continue;

    for (const owned of ownedTiles) {
      const d = hexDistance(owned, hex);
      if (d >= 1 && d <= maxRange) {
        claimable.add(hex.key);
        break;
      }
    }
  }

  return claimable;
}

export function getClaimableHexKeys(state: GameState): Set<string> {
  return getClaimableHexKeysForColony(state, 'player');
}

export function canClaimHexForColony(
  state: GameState,
  colony: ColonyId,
  key: string
): boolean {
  if (state.isGameOver) return false;
  const hex = state.hexes.get(key);
  if (!hex || hex.owner !== null) return false;
  if (getNestAtKey(state.nests, key) || getSwarmAtKey(state.swarms, key)) {
    return false;
  }
  if (hex.terrain === 'counter') {
    return isAdjacentToColony(state.hexes, hex, colony);
  }
  const traits = getColonyTraits(state, colony);
  const mold = getColonyMold(state, colony);
  if (!isHabitableForColony(colony, hex.terrain, traits, mold)) {
    return false;
  }
  if (isAdjacentToColony(state.hexes, hex, colony)) {
    return true;
  }
  if (traits.includes('airborne_conidia')) {
    return isColonyWithinDistance(
      state.hexes,
      hex,
      colony,
      CONFIG.airborneClaimRange
    );
  }
  return false;
}

export function canClaimHex(state: GameState, key: string): boolean {
  return canClaimHexForColony(state, 'player', key);
}

export function canConquerHexForColony(
  state: GameState,
  attacker: ColonyId,
  key: string
): boolean {
  if (state.isGameOver) return false;
  const used =
    attacker === 'player'
      ? state.playerConquestsThisTurn
      : state.rival.conquestsThisTurn;
  if (used >= getMaxConquestsPerTurn(state, attacker)) return false;

  const defender: ColonyId = attacker === 'player' ? 'rival' : 'player';
  const hex = state.hexes.get(key);
  if (!hex || hex.owner !== defender) return false;

  const counts = countNeighborOwners(state.hexes, hex);
  const attackerCount = attacker === 'player' ? counts.player : counts.rival;
  const defenderCount = defender === 'player' ? counts.player : counts.rival;
  const requiredMargin = getRequiredConquestMarginForHex(
    state,
    attacker,
    defender,
    hex
  );
  return attackerCount - defenderCount >= requiredMargin;
}

export function getConquerableHexKeysForColony(
  state: GameState,
  attacker: ColonyId
): Set<string> {
  const result = new Set<string>();
  if (state.isGameOver) return result;
  const used =
    attacker === 'player'
      ? state.playerConquestsThisTurn
      : state.rival.conquestsThisTurn;
  if (used >= getMaxConquestsPerTurn(state, attacker)) return result;

  const defender: ColonyId = attacker === 'player' ? 'rival' : 'player';
  for (const hex of state.hexes.values()) {
    if (hex.owner !== defender) continue;
    const counts = countNeighborOwners(state.hexes, hex);
    const attackerCount = attacker === 'player' ? counts.player : counts.rival;
    const defenderCount = defender === 'player' ? counts.player : counts.rival;
    const requiredMargin = getRequiredConquestMarginForHex(
      state,
      attacker,
      defender,
      hex
    );
    if (attackerCount - defenderCount >= requiredMargin) {
      result.add(hex.key);
    }
  }
  return result;
}

export function canBuildDistrictOnHexForColony(
  state: GameState,
  colony: ColonyId,
  key: string
): boolean {
  if (state.isGameOver) return false;
  const hex = state.hexes.get(key);
  if (!hex || hex.owner !== colony || hex.isCapital || hex.district !== null) {
    return false;
  }
  return true;
}

export function canBuildSpecificDistrictForColony(
  state: GameState,
  colony: ColonyId,
  key: string,
  district: DistrictType
): boolean {
  if (!canBuildDistrictOnHexForColony(state, colony, key)) return false;
  if (district === 'starter') {
    if (countColonyHexes(state.hexes, colony) < CONFIG.yeastUnlockHexes) {
      return false;
    }
    if (hasColonyStarter(state.hexes, colony)) {
      return false;
    }
  }
  return true;
}

export function canBuildDistrictOnHex(state: GameState, key: string): boolean {
  return canBuildDistrictOnHexForColony(state, 'player', key);
}

export function canRaiseYeastForColony(
  state: GameState,
  colony: ColonyId,
  key: string
): boolean {
  if (state.isGameOver) return false;
  const hex = state.hexes.get(key);
  if (!hex || hex.owner !== colony || hex.district !== 'starter') {
    return false;
  }
  if (countColonyYeastCells(state.yeastCells, colony) >= CONFIG.yeastMaxAlive) {
    return false;
  }
  if (getYeastAtKey(state.yeastCells, key)) {
    return false;
  }
  const sugar =
    colony === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  return sugar >= CONFIG.yeastCellCost;
}

export function canRaiseYeast(state: GameState, key: string): boolean {
  return canRaiseYeastForColony(state, 'player', key);
}

export function getYeastReachableHexKeys(
  state: GameState,
  cellId: string
): Set<string> {
  const result = new Set<string>();
  if (state.isGameOver) return result;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell || cell.movedThisTurn) return result;

  const occupiedByOther = new Set<string>();
  for (const other of state.yeastCells) {
    if (other.id !== cell.id) occupiedByOther.add(other.key);
  }

  const visited = new Set<string>([cell.key]);
  const queue: Array<{ q: number; r: number; dist: number }> = [
    { q: cell.q, r: cell.r, dist: 0 },
  ];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.dist >= CONFIG.yeastMove) continue;

    for (const dir of HEX_DIRECTIONS) {
      const nq = cur.q + dir.q;
      const nr = cur.r + dir.r;
      const nKey = hexKey(nq, nr);
      if (visited.has(nKey)) continue;
      const neighbor = state.hexes.get(nKey);
      if (!neighbor || neighbor.terrain === 'crust') continue;
      if (cell.dormant && neighbor.owner !== cell.owner) continue;

      visited.add(nKey);
      if (
        !occupiedByOther.has(nKey) &&
        (cell.dormant ||
          isColonyWithinDistance(state.hexes, neighbor, cell.owner, CONFIG.yeastOutRange))
      ) {
        result.add(nKey);
      }
      queue.push({ q: nq, r: nr, dist: cur.dist + 1 });
    }
  }

  return result;
}

export function canSetYeastTargetHex(
  hexes: Map<string, HexTile>,
  owner: ColonyId,
  targetKey: string,
  excludeKey?: string
): boolean {
  if (excludeKey && targetKey === excludeKey) return false;
  const hex = hexes.get(targetKey);
  if (!hex || hex.terrain === 'crust') return false;
  return isColonyWithinDistance(hexes, hex, owner, CONFIG.yeastOutRange);
}

export function getValidYeastTargetKeys(
  state: GameState,
  cellId: string
): Set<string> {
  const result = new Set<string>();
  if (state.isGameOver) return result;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell) return result;
  for (const hex of state.hexes.values()) {
    if (canSetYeastTargetHex(state.hexes, cell.owner, hex.key, cell.key)) {
      result.add(hex.key);
    }
  }
  return result;
}

/**
 * Computes the shortest legal path from a yeast cell to its targetKey.
 * Prefers paths that completely avoid hexes inside enemy antibiotic range when one exists;
 * otherwise falls back to the shortest legal path minimizing antibiotic exposure.
 */
export function getYeastPlannedPath(
  hexes: Map<string, HexTile>,
  yeastCells: readonly YeastCell[],
  cell: Pick<YeastCell, 'id' | 'owner' | 'q' | 'r' | 'key' | 'targetKey'>,
  enemyTraits: readonly TraitId[],
  avoidOccupied: boolean = false,
  ownTerritoryOnly: boolean = false
): string[] {
  const targetKey = cell.targetKey;
  if (!targetKey || targetKey === cell.key) return [];
  const targetHex = hexes.get(targetKey);
  if (
    !targetHex ||
    targetHex.terrain === 'crust' ||
    (ownTerritoryOnly && targetHex.owner !== cell.owner) ||
    (!ownTerritoryOnly &&
      !isColonyWithinDistance(hexes, targetHex, cell.owner, CONFIG.yeastOutRange))
  ) {
    return [];
  }

  const enemyColony: ColonyId = cell.owner === 'player' ? 'rival' : 'player';
  const occupiedByOther = new Set<string>();
  for (const other of yeastCells) {
    if (other.id !== cell.id) occupiedByOther.add(other.key);
  }

  const dangerCache = new Map<string, boolean>();
  const isDanger = (h: HexTile): boolean => {
    const cached = dangerCache.get(h.key);
    if (cached !== undefined) return cached;
    const d =
      countColonyAntibioticSourcesInRange(hexes, enemyColony, enemyTraits, h) > 0;
    dangerCache.set(h.key, d);
    return d;
  };

  const runSearch = (
    forbidDanger: boolean,
    forbidOccupied: boolean
  ): string[] => {
    if (forbidDanger && isDanger(targetHex)) return [];
    if (forbidOccupied && occupiedByOther.has(targetKey)) return [];

    const dist = new Map<string, number>();
    const prev = new Map<string, string>();
    const settled = new Set<string>();
    dist.set(cell.key, 0);

    const open: Array<{ key: string; cost: number }> = [
      { key: cell.key, cost: 0 },
    ];

    while (open.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].cost < open[bestIdx].cost) bestIdx = i;
      }
      const cur = open.splice(bestIdx, 1)[0];
      if (settled.has(cur.key)) continue;
      settled.add(cur.key);

      if (cur.key === targetKey) break;

      const curHex = hexes.get(cur.key);
      if (!curHex) continue;

      for (const dir of HEX_DIRECTIONS) {
        const nKey = hexKey(curHex.q + dir.q, curHex.r + dir.r);
        if (settled.has(nKey)) continue;
        const nb = hexes.get(nKey);
        if (!nb || nb.terrain === 'crust') continue;
        if (ownTerritoryOnly) {
          if (nb.owner !== cell.owner) continue;
        } else if (
          !isColonyWithinDistance(hexes, nb, cell.owner, CONFIG.yeastOutRange)
        ) {
          continue;
        }
        if (forbidOccupied && occupiedByOther.has(nKey)) continue;
        const danger = isDanger(nb);
        if (forbidDanger && danger) continue;

        const stepCost = 1 + (danger ? 1000 : 0);
        const nextCost = cur.cost + stepCost;
        const prevBest = dist.get(nKey);
        if (prevBest === undefined || nextCost < prevBest) {
          dist.set(nKey, nextCost);
          prev.set(nKey, cur.key);
          open.push({ key: nKey, cost: nextCost });
        }
      }
    }

    if (!prev.has(targetKey)) return [];
    const path: string[] = [];
    let walk: string | undefined = targetKey;
    while (walk !== undefined) {
      path.push(walk);
      if (walk === cell.key) break;
      walk = prev.get(walk);
    }
    path.reverse();
    return path[0] === cell.key ? path : [];
  };

  if (avoidOccupied) {
    const safeFree = runSearch(true, true);
    if (safeFree.length >= 2) return safeFree;
    const safeAny = runSearch(true, false);
    if (safeAny.length >= 2) return safeAny;
    const anyFree = runSearch(false, true);
    if (anyFree.length >= 2) return anyFree;
    return runSearch(false, false);
  }

  const safePath = runSearch(true, false);
  if (safePath.length >= 2) return safePath;
  return runSearch(false, false);
}

export interface DormantYeastRoute {
  ownPath: string[];
  exitKey: string;
  afterWakePath: string[];
  needsWakeToContinue: boolean;
}

/**
 * Plans the route for a dormant yeast cell toward its targetKey.
 * If the destination is inside own territory and reachable purely through own land,
 * routes directly through own land.
 * If the destination is outside own territory (or unreachable purely on own land):
 * a) BFS distance from the destination to every legal hex (same legality rules as getYeastPlannedPath);
 * b) Among unoccupied own-land hexes reachable by walking only on own land, pick the one with
 *    smallest distance to the destination (ties broken by closeness to the yeast, then q/r);
 * c) Walk there inside own land and wait there until woken, then continue along afterWakePath.
 */
export function planDormantYeastRoute(
  hexes: Map<string, HexTile>,
  yeastCells: readonly YeastCell[],
  cell: Pick<YeastCell, 'id' | 'owner' | 'q' | 'r' | 'key' | 'targetKey'>,
  enemyTraits: readonly TraitId[],
  avoidOccupied: boolean = false
): DormantYeastRoute | null {
  const targetKey = cell.targetKey;
  if (!targetKey || targetKey === cell.key) return null;

  const targetHex = hexes.get(targetKey);
  if (
    !targetHex ||
    targetHex.terrain === 'crust' ||
    !isColonyWithinDistance(hexes, targetHex, cell.owner, CONFIG.yeastOutRange)
  ) {
    return null;
  }

  // If destination is inside own land and directly reachable walking only on own land
  if (targetHex.owner === cell.owner) {
    const directOwn = getYeastPlannedPath(
      hexes,
      yeastCells,
      cell,
      enemyTraits,
      avoidOccupied,
      true
    );
    if (directOwn.length >= 2) {
      return {
        ownPath: directOwn,
        exitKey: targetKey,
        afterWakePath: [targetKey],
        needsWakeToContinue: false,
      };
    }
  }

  // (a) BFS distance from destination to every legal hex (without own-land limit)
  const distFromDest = new Map<string, number>([[targetKey, 0]]);
  const destQueue: HexTile[] = [targetHex];
  let destHead = 0;
  while (destHead < destQueue.length) {
    const cur = destQueue[destHead++];
    const curDist = distFromDest.get(cur.key) ?? 0;
    for (const dir of HEX_DIRECTIONS) {
      const nKey = hexKey(cur.q + dir.q, cur.r + dir.r);
      if (distFromDest.has(nKey)) continue;
      const nb = hexes.get(nKey);
      if (!nb || nb.terrain === 'crust') continue;
      if (!isColonyWithinDistance(hexes, nb, cell.owner, CONFIG.yeastOutRange)) {
        continue;
      }
      distFromDest.set(nKey, curDist + 1);
      destQueue.push(nb);
    }
  }

  // (b) BFS from yeast cell walking ONLY on owner's own land
  const startHex = hexes.get(cell.key);
  if (!startHex) return null;

  const occupiedByOther = new Set<string>();
  for (const other of yeastCells) {
    if (other.id !== cell.id) occupiedByOther.add(other.key);
  }

  const distFromCell = new Map<string, number>([[cell.key, 0]]);
  const cellQueue: HexTile[] = [startHex];
  let cellHead = 0;
  while (cellHead < cellQueue.length) {
    const cur = cellQueue[cellHead++];
    const curDist = distFromCell.get(cur.key) ?? 0;
    for (const dir of HEX_DIRECTIONS) {
      const nKey = hexKey(cur.q + dir.q, cur.r + dir.r);
      if (distFromCell.has(nKey)) continue;
      const nb = hexes.get(nKey);
      if (!nb || nb.terrain === 'crust' || nb.owner !== cell.owner) continue;
      distFromCell.set(nKey, curDist + 1);
      cellQueue.push(nb);
    }
  }

  let bestExitKey: string | null = null;
  let bestExitHex: HexTile | null = null;
  let bestDistToDest = Infinity;
  let bestDistFromCell = Infinity;

  for (const [candKey, dFromCell] of distFromCell.entries()) {
    if (occupiedByOther.has(candKey)) continue;
    const dToDest = distFromDest.get(candKey);
    if (dToDest === undefined) continue;
    const candHex = hexes.get(candKey);
    if (!candHex) continue;

    if (
      dToDest < bestDistToDest ||
      (dToDest === bestDistToDest && dFromCell < bestDistFromCell) ||
      (dToDest === bestDistToDest &&
        dFromCell === bestDistFromCell &&
        bestExitHex !== null &&
        (candHex.q < bestExitHex.q ||
          (candHex.q === bestExitHex.q && candHex.r < bestExitHex.r)))
    ) {
      bestDistToDest = dToDest;
      bestDistFromCell = dFromCell;
      bestExitKey = candKey;
      bestExitHex = candHex;
    }
  }

  if (!bestExitKey || !bestExitHex) return null;

  // (c) Path inside own land to the chosen exit hex
  let ownPath: string[];
  if (bestExitKey === cell.key) {
    ownPath = [cell.key];
  } else {
    ownPath = getYeastPlannedPath(
      hexes,
      yeastCells,
      { ...cell, targetKey: bestExitKey },
      enemyTraits,
      avoidOccupied,
      true
    );
    if (ownPath.length < 2 && avoidOccupied) {
      ownPath = getYeastPlannedPath(
        hexes,
        yeastCells,
        { ...cell, targetKey: bestExitKey },
        enemyTraits,
        false,
        true
      );
    }
    if (ownPath.length < 2) {
      ownPath = [cell.key];
    }
  }

  // Continuation path from exit hex to destination once woken
  let afterWakePath = getYeastPlannedPath(
    hexes,
    yeastCells,
    {
      id: cell.id,
      owner: cell.owner,
      q: bestExitHex.q,
      r: bestExitHex.r,
      key: bestExitKey,
      targetKey,
    },
    enemyTraits,
    false,
    false
  );
  if (afterWakePath.length < 2) {
    afterWakePath = [bestExitKey, targetKey];
  }

  return {
    ownPath,
    exitKey: bestExitKey,
    afterWakePath,
    needsWakeToContinue: bestExitKey !== targetKey,
  };
}

function advanceTargetedYeastCellsForColony(
  hexes: Map<string, HexTile>,
  yeastCells: readonly YeastCell[],
  colony: ColonyId,
  enemyTraits: readonly TraitId[]
): { nextYeastCells: YeastCell[]; anyArrived: boolean } {
  const working = yeastCells.map((c) => ({ ...c }));
  const enemyColony: ColonyId = colony === 'player' ? 'rival' : 'player';
  let anyArrived = false;

  for (let i = 0; i < working.length; i++) {
    const cell = working[i];
    if (cell.owner !== colony || !cell.targetKey || cell.movedThisTurn) {
      continue;
    }

    if (cell.key === cell.targetKey) {
      cell.mode = cell.arrivalMode ?? cell.mode;
      cell.targetKey = null;
      cell.arrivalMode = undefined;
      anyArrived = true;
      continue;
    }

    let path: string[] = [];
    if (cell.dormant) {
      const route = planDormantYeastRoute(
        hexes,
        working,
        cell,
        enemyTraits,
        true
      );
      path = route ? route.ownPath : [];
    } else {
      path = getYeastPlannedPath(hexes, working, cell, enemyTraits, true, false);
    }

    if (path.length < 2) {
      continue; // Blocked, unreachable, or dormant cell waiting at the border
    }

    const occupiedByOther = new Set<string>();
    for (const other of working) {
      if (other.id !== cell.id) occupiedByOther.add(other.key);
    }

    const maxStep = Math.min(CONFIG.yeastMove, path.length - 1);
    const idealHex = hexes.get(path[maxStep]);
    const idealIsSafe =
      idealHex !== undefined &&
      countColonyAntibioticSourcesInRange(hexes, enemyColony, enemyTraits, idealHex) === 0;

    let chosenHex: HexTile | null = null;
    for (let step = maxStep; step >= 1; step--) {
      const candKey = path[step];
      if (occupiedByOther.has(candKey)) continue;
      const candHex = hexes.get(candKey);
      if (!candHex || candHex.terrain === 'crust') continue;
      if (cell.dormant) {
        if (candHex.owner !== colony) continue;
      } else if (
        !isColonyWithinDistance(hexes, candHex, colony, CONFIG.yeastOutRange)
      ) {
        continue;
      }
      // Avoid parking inside enemy antibiotic range if the full planned move was safe
      if (step < maxStep && idealIsSafe) {
        const candDanger =
          countColonyAntibioticSourcesInRange(hexes, enemyColony, enemyTraits, candHex) > 0;
        if (candDanger) continue;
      }
      chosenHex = candHex;
      break;
    }

    if (!chosenHex) {
      continue; // Way is blocked -> wait
    }

    cell.q = chosenHex.q;
    cell.r = chosenHex.r;
    cell.key = chosenHex.key;
    cell.movedThisTurn = true;
    cell.digestCounter = 0;

    if (chosenHex.key === cell.targetKey) {
      cell.mode = cell.arrivalMode ?? cell.mode;
      cell.targetKey = null;
      cell.arrivalMode = undefined;
      anyArrived = true;
    }
  }

  return { nextYeastCells: working, anyArrived };
}

export function canAttackHexForColony(
  state: GameState,
  colony: ColonyId,
  key: string
): boolean {
  if (state.isGameOver) return false;
  const hex = state.hexes.get(key);
  if (!hex) return false;
  const hasTarget =
    Boolean(getSwarmAtKey(state.swarms, key)) ||
    Boolean(getNestAtKey(state.nests, key));
  if (!hasTarget) return false;
  return isAdjacentToColony(state.hexes, hex, colony);
}

export function canAttackHex(state: GameState, key: string): boolean {
  return canAttackHexForColony(state, 'player', key);
}

export function calculateTurnIncomeForColony(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  traits: readonly TraitId[] = [],
  mold: MoldId = defaultMoldForColony(colony),
  yeastCells: readonly YeastCell[] = []
): ResourceYield {
  let sugar = 0;
  let moisture = 0;
  let spores = 0;

  for (const hex of hexes.values()) {
    if (hex.owner !== colony) continue;

    // Capital's own bonus always applies, even if leeched
    if (hex.isCapital && hex.capitalOf === colony) {
      sugar += CONFIG.capitalBonus.sugar;
      moisture += CONFIG.capitalBonus.moisture;
      spores += CONFIG.capitalBonus.spores;
    }

    const terrainYield = getTerrainYieldForColony(
      colony,
      hex.terrain,
      traits,
      mold
    );
    let hexSugar = terrainYield.sugar;
    let hexMoisture = terrainYield.moisture;
    let hexSpores = terrainYield.spores;

    if (hex.district) {
      const distYield = getDistrictYield(hex.district, hex.terrain, traits);
      hexSugar += distYield.sugar;
      hexMoisture += distYield.moisture;
      hexSpores += distYield.spores;
    }

    // Enemy hexes affected by a Leech cell produce HALF their normal output (rounded down per resource)
    if (isHexLeechedByEnemy(yeastCells, colony, hex)) {
      hexSugar = Math.floor(hexSugar * CONFIG.yeastLeechFactor);
      hexMoisture = Math.floor(hexMoisture * CONFIG.yeastLeechFactor);
      hexSpores = Math.floor(hexSpores * CONFIG.yeastLeechFactor);
    }

    sugar += hexSugar;
    moisture += hexMoisture;
    spores += hexSpores;
  }

  // DIGEST mode yeast cell standing on any Flour Dunes hex gives +2 Sugar (works anywhere it stands)
  for (const cell of yeastCells) {
    if (cell.dormant || cell.owner !== colony || cell.mode !== 'digest') continue;
    const standingHex = hexes.get(cell.key);
    if (standingHex && standingHex.terrain === 'flour_dunes') {
      sugar += CONFIG.yeastFlourSugar;
    }
  }

  return { sugar, moisture, spores };
}

export function calculateTurnIncome(
  hexes: Map<string, HexTile>,
  playerTraits: readonly TraitId[] = [],
  playerMold: MoldId = 'penicillium',
  yeastCells: readonly YeastCell[] = []
): ResourceYield {
  return calculateTurnIncomeForColony(
    hexes,
    'player',
    playerTraits,
    playerMold,
    yeastCells
  );
}

function cloneHexMap(hexes: Map<string, HexTile>): Map<string, HexTile> {
  const next = new Map<string, HexTile>();
  for (const [k, v] of hexes.entries()) {
    next.set(k, { ...v });
  }
  return next;
}

function setHexOwner(tile: HexTile, owner: MoldOwner): void {
  tile.owner = owner;
  tile.owned = owner === 'player';
}

function syncNestAwakeStates(
  nests: BacteriaNest[],
  hexes: Map<string, HexTile>
): void {
  for (const nest of nests) {
    const near = isAnyColonyWithinDistance(hexes, nest, CONFIG.nestWakeRange);
    if (!near) {
      nest.awake = false;
      nest.spawnTimer = 0;
    } else {
      nest.awake = true;
    }
  }
}

function findFarthestColonyNonCapitalKey(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  capitalCoord: AxialCoord
): string | null {
  let farthest: HexTile | null = null;
  let maxDist = -1;

  for (const hex of hexes.values()) {
    if (hex.owner !== colony || hex.isCapital) continue;
    const dist = hexDistance(hex, capitalCoord);
    if (
      dist > maxDist ||
      (dist === maxDist &&
        farthest !== null &&
        (hex.q > farthest.q || (hex.q === farthest.q && hex.r > farthest.r)))
    ) {
      maxDist = dist;
      farthest = hex;
    }
  }

  return farthest ? farthest.key : null;
}

/**
 * Returns true when a hex is a Capital whose mold still owns at least one other hex.
 * Bacteria ignore such Capitals (never waking on, moving toward, routing through, or eating them).
 */
function isProtectedCapital(
  hex: HexTile,
  hexes: Map<string, HexTile>
): boolean {
  return (
    hex.isCapital &&
    hex.owner !== null &&
    countColonyHexes(hexes, hex.owner) > 1
  );
}

/**
 * BFS shortest path from swarm's current hex toward the nearest targetable owned hex of either mold.
 * Never passes through Crust, a living nest, another living swarm, or a protected Capital.
 */
function findBfsNextStepTowardAnyColony(
  swarm: BacteriaSwarm,
  hexes: Map<string, HexTile>,
  nests: readonly BacteriaNest[],
  swarms: readonly BacteriaSwarm[],
  playerCapitalCoord: AxialCoord,
  rivalCapitalCoord: AxialCoord
): HexTile | null {
  const blocked = new Set<string>();
  for (const n of nests) blocked.add(n.key);
  for (const s of swarms) {
    if (s.id !== swarm.id) blocked.add(s.key);
  }

  interface QueueNode {
    coord: AxialCoord;
    key: string;
    firstStepKey: string;
    dist: number;
  }

  const visited = new Set<string>([swarm.key]);
  const queue: QueueNode[] = [];

  for (const dir of HEX_DIRECTIONS) {
    const nq = swarm.q + dir.q;
    const nr = swarm.r + dir.r;
    const nKey = hexKey(nq, nr);
    const neighbor = hexes.get(nKey);
    if (!neighbor) continue;
    if (neighbor.terrain === 'crust') continue;
    if (blocked.has(nKey)) continue;
    if (isProtectedCapital(neighbor, hexes)) continue;

    visited.add(nKey);
    queue.push({
      coord: { q: nq, r: nr },
      key: nKey,
      firstStepKey: nKey,
      dist: 1,
    });
  }

  let bestDist = Infinity;
  let bestTargetCapitalDist = Infinity;
  let bestFirstStepKey: string | null = null;

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    if (current.dist > bestDist) break;

    const tile = hexes.get(current.key);
    if (!tile) continue;

    if (tile.owner !== null && !isProtectedCapital(tile, hexes)) {
      const capCoord =
        tile.owner === 'player' ? playerCapitalCoord : rivalCapitalCoord;
      const capDist = hexDistance(tile, capCoord);
      if (
        current.dist < bestDist ||
        (current.dist === bestDist && capDist < bestTargetCapitalDist)
      ) {
        bestDist = current.dist;
        bestTargetCapitalDist = capDist;
        bestFirstStepKey = current.firstStepKey;
      }
      continue;
    }

    if (current.dist >= bestDist) continue;

    for (const dir of HEX_DIRECTIONS) {
      const nq = current.coord.q + dir.q;
      const nr = current.coord.r + dir.r;
      const nKey = hexKey(nq, nr);
      if (visited.has(nKey)) continue;

      const neighbor = hexes.get(nKey);
      if (!neighbor) continue;
      if (neighbor.terrain === 'crust') continue;
      if (blocked.has(nKey)) continue;
      if (isProtectedCapital(neighbor, hexes)) continue;

      visited.add(nKey);
      queue.push({
        coord: { q: nq, r: nr },
        key: nKey,
        firstStepKey: current.firstStepKey,
        dist: current.dist + 1,
      });
    }
  }

  return bestFirstStepKey ? hexes.get(bestFirstStepKey) ?? null : null;
}

/**
 * Processes start-of-turn Yeast Cell lifecycle for a colony:
 * - Removes any owned cell more than CONFIG.yeastOutRange (2) steps from its owner's territory.
 * - Every enemy Brush and enemy Capital within antibiotic range (1, or 2 with Antibiotic Halo)
 *   deals 1 damage to each owned cell; cells at 0 HP die.
 * - Ages each owned cell by 1 inside territory or CONFIG.yeastOutAge (2) outside; cells reaching
 *   age >= CONFIG.yeastLife (8) die of old age.
 * - Resets movedThisTurn to false on surviving owned cells.
 * - For surviving owned cells in DIGEST mode standing next to inner Crust or unowned Burnt Lands,
 *   increments digestCounter; every CONFIG.yeastDigestTurns (2) turns converts one neighbour to unowned Crumb.
 */
function processColonyYeastStartOfTurn(
  yeastCells: readonly YeastCell[],
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  enemyTraits: readonly TraitId[]
): {
  nextYeastCells: YeastCell[];
  anyLostContact: boolean;
  anyKilledByAntibiotics: boolean;
  anyDiedOfOldAge: boolean;
  anyDigestedObstacle: boolean;
} {
  const nextYeastCells: YeastCell[] = [];
  const enemyColony: ColonyId = colony === 'player' ? 'rival' : 'player';
  let anyLostContact = false;
  let anyKilledByAntibiotics = false;
  let anyDiedOfOldAge = false;
  let anyDigestedObstacle = false;

  for (const raw of yeastCells) {
    if (raw.owner !== colony) {
      nextYeastCells.push({ ...raw });
      continue;
    }

    const cell: YeastCell = { ...raw };

    if (!isColonyWithinDistance(hexes, cell, colony, CONFIG.yeastOutRange)) {
      anyLostContact = true;
      continue;
    }

    const hits = countColonyAntibioticSourcesInRange(
      hexes,
      enemyColony,
      enemyTraits,
      cell
    );
    if (hits > 0) {
      cell.hp -= hits * CONFIG.brushDamage;
      if (cell.hp <= 0) {
        anyKilledByAntibiotics = true;
        continue;
      }
    }

    if (cell.dormant) {
      cell.movedThisTurn = false;
      cell.digestCounter = 0;
      nextYeastCells.push(cell);
      continue;
    }

    const ageStep = isYeastOutsideTerritory(hexes, cell)
      ? CONFIG.yeastOutAge
      : 1;
    cell.age += ageStep;
    if (cell.age >= CONFIG.yeastLife) {
      anyDiedOfOldAge = true;
      continue;
    }

    cell.movedThisTurn = false;

    if (cell.mode === 'digest') {
      const target = getYeastDigestTargetHex(hexes, cell, false);
      if (target) {
        cell.digestCounter += 1;
        if (cell.digestCounter >= CONFIG.yeastDigestTurns) {
          target.terrain = 'crumb';
          setHexOwner(target, null);
          target.district = null;
          cell.digestCounter = 0;
          anyDigestedObstacle = true;
        }
      } else {
        cell.digestCounter = 0;
      }
    }

    nextYeastCells.push(cell);
  }

  return {
    nextYeastCells,
    anyLostContact,
    anyKilledByAntibiotics,
    anyDiedOfOldAge,
    anyDigestedObstacle,
  };
}

/**
 * Executes the start-of-turn sequence for the player:
 * 0. Contact, antibiotic damage, age & digest tick for player's yeast cells
 * 1. Income (+ Capital bonus + Districts + Traits + Yeast Flour / Enemy Leech)
 * 2. Upkeep: Moisture -= ceil(ownedHexCount / 5)
 * 3. Drought: if Moisture < 0 -> set 0, drought turn, lose farthest owned hex (and its district & own yeast cell) if owned > 7
 * 4. Cap Moisture at 30
 */
export function applyStartOfTurn(state: GameState): GameState {
  const nextHexes = cloneHexMap(state.hexes);
  const nextNests = state.nests.map((n) => ({ ...n }));
  const yeastTick = processColonyYeastStartOfTurn(
    state.yeastCells,
    nextHexes,
    'player',
    state.rival.traits
  );
  let nextYeastCells = yeastTick.nextYeastCells;

  const income = calculateTurnIncomeForColony(
    nextHexes,
    'player',
    state.playerTraits,
    state.playerMold,
    nextYeastCells
  );

  const sugar = state.resources.sugar + income.sugar;
  let moisture = state.resources.moisture + income.moisture;
  const spores = state.resources.spores + income.spores;

  const ownedCount = countColonyHexes(nextHexes, 'player');
  const upkeep = getNextUpkeep(ownedCount);
  moisture -= upkeep;

  let isDrought = false;
  let lastDroughtLostKey: string | null = null;
  let lastEvent = state.lastEvent;
  let lostCountDelta = 0;

  if (yeastTick.anyKilledByAntibiotics) {
    lastEvent = 'Your yeast cell was killed by antibiotics';
  } else if (yeastTick.anyLostContact) {
    lastEvent = 'Yeast cell lost contact and died';
  } else if (yeastTick.anyDiedOfOldAge) {
    lastEvent = 'Yeast cell died of old age';
  } else if (yeastTick.anyDigestedObstacle && !lastEvent) {
    lastEvent = 'Yeast digested terrain into Crumb';
  }

  if (moisture < 0) {
    moisture = 0;
    isDrought = true;
    if (ownedCount > CONFIG.droughtSafeHexCount) {
      const lostKey = findFarthestColonyNonCapitalKey(
        nextHexes,
        'player',
        state.playerCapitalCoord
      );
      if (lostKey) {
        const lostHex = nextHexes.get(lostKey);
        if (lostHex) {
          setHexOwner(lostHex, null);
          lostHex.district = null;
          nextYeastCells = nextYeastCells.filter(
            (c) => !(c.key === lostKey && c.owner === 'player')
          );
          const pruned = pruneOutOfContactYeastCells(nextYeastCells, nextHexes);
          nextYeastCells = pruned.nextYeastCells;
          lastDroughtLostKey = lostKey;
          lostCountDelta = 1;
          if (pruned.playerLostContact) {
            lastEvent = 'Yeast cell lost contact and died';
          } else if (!lastEvent) {
            lastEvent = 'Drought withered an outer hex';
          }
        }
      }
    }
  }

  if (moisture > CONFIG.moistureCap) {
    moisture = CONFIG.moistureCap;
  }

  // After ageing, damage, and drought resolution, auto-advance player yeast cells that have a travel target
  const travelStep = advanceTargetedYeastCellsForColony(
    nextHexes,
    nextYeastCells,
    'player',
    state.rival.traits
  );
  nextYeastCells = travelStep.nextYeastCells;
  if (
    travelStep.anyArrived &&
    !yeastTick.anyKilledByAntibiotics &&
    !yeastTick.anyLostContact &&
    !yeastTick.anyDiedOfOldAge
  ) {
    lastEvent = 'Yeast cell arrived';
  }

  syncNestAwakeStates(nextNests, nextHexes);

  return {
    ...state,
    isDrought,
    lastDroughtLostKey,
    playerConquestsThisTurn: 0,
    playerHexesLostTotal: state.playerHexesLostTotal + lostCountDelta,
    lastEvent,
    resources: { sugar, moisture, spores },
    hexes: nextHexes,
    nests: nextNests,
    yeastCells: nextYeastCells,
  };
}

/**
 * Executes the start-of-turn sequence for the rival (same yeast, income, upkeep, drought & cap rules).
 */
export function applyRivalStartOfTurn(state: GameState): GameState {
  if (state.isGameOver) return state;

  const nextHexes = cloneHexMap(state.hexes);
  const nextNests = state.nests.map((n) => ({ ...n }));
  const yeastTick = processColonyYeastStartOfTurn(
    state.yeastCells,
    nextHexes,
    'rival',
    state.playerTraits
  );
  let nextYeastCells = yeastTick.nextYeastCells;

  const income = calculateTurnIncomeForColony(
    nextHexes,
    'rival',
    state.rival.traits,
    state.rival.mold,
    nextYeastCells
  );

  const sugar = state.rival.resources.sugar + income.sugar;
  let moisture = state.rival.resources.moisture + income.moisture;
  const spores = state.rival.resources.spores + income.spores;

  const ownedCount = countColonyHexes(nextHexes, 'rival');
  const upkeep = getNextUpkeep(ownedCount);
  moisture -= upkeep;

  let isDrought = false;
  let lastDroughtLostKey: string | null = null;
  let lostCountDelta = 0;

  if (moisture < 0) {
    moisture = 0;
    isDrought = true;
    if (ownedCount > CONFIG.droughtSafeHexCount) {
      const lostKey = findFarthestColonyNonCapitalKey(
        nextHexes,
        'rival',
        state.rival.capitalCoord
      );
      if (lostKey) {
        const lostHex = nextHexes.get(lostKey);
        if (lostHex) {
          setHexOwner(lostHex, null);
          lostHex.district = null;
          nextYeastCells = nextYeastCells.filter(
            (c) => !(c.key === lostKey && c.owner === 'rival')
          );
          nextYeastCells = pruneOutOfContactYeastCells(
            nextYeastCells,
            nextHexes
          ).nextYeastCells;
          lastDroughtLostKey = lostKey;
          lostCountDelta = 1;
        }
      }
    }
  }

  if (moisture > CONFIG.moistureCap) {
    moisture = CONFIG.moistureCap;
  }

  syncNestAwakeStates(nextNests, nextHexes);

  return {
    ...state,
    rival: {
      ...state.rival,
      isDrought,
      lastDroughtLostKey,
      conquestsThisTurn: 0,
      hexesLostTotal: state.rival.hexesLostTotal + lostCountDelta,
      resources: { sugar, moisture, spores },
    },
    hexes: nextHexes,
    nests: nextNests,
    yeastCells: nextYeastCells,
  };
}

export function createInitialGameState(
  seed: number,
  hexes: Map<string, HexTile>,
  nests: BacteriaNest[] = [],
  playerCapitalCoord: AxialCoord = { q: CONFIG.capitalCenterDist, r: 0 },
  rivalCapitalCoord: AxialCoord = { q: -CONFIG.capitalCenterDist, r: 0 },
  playerMold: MoldId = CONFIG.defaultPlayerMold,
  rivalMold: MoldId = 'neurospora',
  difficulty: DifficultyId = CONFIG.defaultDifficulty,
  mapType: MapTypeId = CONFIG.defaultMapType
): GameState {
  const playerStartTrait = CONFIG.molds[playerMold].startingTrait;
  const rivalStartTrait = CONFIG.molds[rivalMold].startingTrait;

  const baseState: GameState = {
    seed,
    turn: 1,
    mapType,
    playerMold,
    difficulty,
    isGameOver: false,
    gameOverReason: null,
    winner: null,
    isDrought: false,
    lastDroughtLostKey: null,
    playerConquestsThisTurn: 0,
    playerCapitalCoord: { ...playerCapitalCoord },
    playerCapitalKey: hexKey(playerCapitalCoord.q, playerCapitalCoord.r),
    playerTraits: playerStartTrait ? [playerStartTrait] : [],
    playerHexesLostToConquest: 0,
    playerHexesLostTotal: 0,
    playerHexesConquered: 0,
    resources: {
      sugar: CONFIG.startingResources.sugar,
      moisture: CONFIG.startingResources.moisture,
      spores: CONFIG.startingResources.spores,
    },
    rival: {
      mold: rivalMold,
      resources: {
        sugar: CONFIG.rivalStartingResources.sugar,
        moisture: CONFIG.rivalStartingResources.moisture,
        spores: CONFIG.rivalStartingResources.spores,
      },
      isDrought: false,
      lastDroughtLostKey: null,
      districtsBuiltCount: {
        pin_forest: 0,
        dew_tap: 0,
        spore_head: 0,
        brush: 0,
        starter: 0,
      },
      conquestsThisTurn: 0,
      capitalCoord: { ...rivalCapitalCoord },
      capitalKey: hexKey(rivalCapitalCoord.q, rivalCapitalCoord.r),
      traits: rivalStartTrait ? [rivalStartTrait] : [],
      hexesLostToConquest: 0,
      hexesLostTotal: 0,
      hexesConquered: 0,
      nestsDestroyed: 0,
    },
    hexes,
    districtsBuiltCount: {
      pin_forest: 0,
      dew_tap: 0,
      spore_head: 0,
      brush: 0,
      starter: 0,
    },
    nests: nests.map((n) => ({ ...n })),
    swarms: [],
    nextSwarmSeq: 1,
    yeastCells: [],
    nextYeastSeq: 1,
    nestsDestroyed: 0,
    lastEvent: null,
    lastTurnEffects: {
      id: 0,
      swarmMoves: [],
      eatenHexKeys: [],
    },
    lastEvolutionEvent: null,
  };
  return applyStartOfTurn(baseState);
}

export function buyTraitForColony(
  state: GameState,
  colony: ColonyId,
  trait: TraitId
): GameState {
  if (state.isGameOver) return state;
  if (hasColonyTrait(state, colony, trait)) return state;
  if (CONFIG.traits[trait].tier === 2 && !isTier2Unlocked(state, colony)) {
    return state;
  }

  const cost = getTraitCurrentCost(state, colony, trait);
  const currentSpores =
    colony === 'player' ? state.resources.spores : state.rival.resources.spores;
  if (currentSpores < cost) return state;

  const traitDef = CONFIG.traits[trait];
  const nextPulseId = (state.lastEvolutionEvent?.id ?? 0) + 1;
  const evolutionEvent: EvolutionPulseEvent = {
    id: nextPulseId,
    colony,
    trait,
  };

  if (colony === 'player') {
    return {
      ...state,
      playerTraits: [...state.playerTraits, trait],
      resources: {
        ...state.resources,
        spores: state.resources.spores - cost,
      },
      lastEvent: `Evolved ${traitDef.name}`,
      lastEvolutionEvent: evolutionEvent,
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    rival: {
      ...state.rival,
      traits: [...state.rival.traits, trait],
      resources: {
        ...state.rival.resources,
        spores: state.rival.resources.spores - cost,
      },
    },
    lastEvent: `${rivalName} evolved ${traitDef.name}`,
    lastEvolutionEvent: evolutionEvent,
  };
}

export function buyTrait(state: GameState, trait: TraitId): GameState {
  return buyTraitForColony(state, 'player', trait);
}

export function claimHexForColony(
  state: GameState,
  colony: ColonyId,
  key: string
): GameState {
  if (!canClaimHexForColony(state, colony, key)) return state;
  const target = state.hexes.get(key);
  if (!target) return state;

  const cost = getClaimCostForHex(state, colony, key);
  if (cost === null) return state;

  const currentSugar =
    colony === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  if (currentSugar < cost) return state;

  const nextHexes = cloneHexMap(state.hexes);
  const nextTarget = nextHexes.get(key);
  if (!nextTarget) return state;
  const wasCrust = nextTarget.terrain === 'crust';
  if (wasCrust) {
    nextTarget.terrain = 'crumb';
    nextTarget.etchedFromCrust = true;
  }
  setHexOwner(nextTarget, colony);

  const nextNests = state.nests.map((n) => ({ ...n }));
  syncNestAwakeStates(nextNests, nextHexes);

  const domWinner = CONFIG.maps[state.mapType].checkDominationAtRoundEnd
    ? null
    : checkDominationWinner(nextHexes, state.mapType);
  const terrainName = CONFIG.terrains[nextTarget.terrain].name;

  if (colony === 'player') {
    return {
      ...state,
      isGameOver: domWinner !== null ? true : state.isGameOver,
      gameOverReason: domWinner !== null ? 'domination' : state.gameOverReason,
      winner: domWinner ?? state.winner,
      resources: {
        ...state.resources,
        sugar: state.resources.sugar - cost,
      },
      hexes: nextHexes,
      nests: nextNests,
      lastEvent: wasCrust ? 'Etched Crust into Crumb' : `Claimed ${terrainName}`,
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    isGameOver: domWinner !== null ? true : state.isGameOver,
    gameOverReason: domWinner !== null ? 'domination' : state.gameOverReason,
    winner: domWinner ?? state.winner,
    rival: {
      ...state.rival,
      resources: {
        ...state.rival.resources,
        sugar: state.rival.resources.sugar - cost,
      },
    },
    hexes: nextHexes,
    nests: nextNests,
    lastEvent: wasCrust
      ? `${rivalName} etched Crust`
      : `${rivalName} claimed ${terrainName}`,
  };
}

export function claimHex(state: GameState, key: string): GameState {
  return claimHexForColony(state, 'player', key);
}

export function conquerHexForColony(
  state: GameState,
  attacker: ColonyId,
  key: string
): GameState {
  if (!canConquerHexForColony(state, attacker, key)) return state;
  const target = state.hexes.get(key);
  if (!target) return state;

  const defender: ColonyId = attacker === 'player' ? 'rival' : 'player';
  const ownedCount = countColonyHexes(state.hexes, attacker);
  const isDrought =
    attacker === 'player' ? state.isDrought : state.rival.isDrought;
  const attackerTraits = getColonyTraits(state, attacker);
  const defenderTraits = getColonyTraits(state, defender);
  const attackerMold = getColonyMold(state, attacker);
  const cost = getConquestCostForColony(
    attacker,
    target.terrain,
    ownedCount,
    isDrought,
    attackerTraits,
    defenderTraits,
    attackerMold
  );
  const currentSugar =
    attacker === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  if (currentSugar < cost) return state;

  const nextHexes = cloneHexMap(state.hexes);
  const nextTarget = nextHexes.get(key);
  if (!nextTarget) return state;

  const capturedEnemyCapital =
    nextTarget.isCapital && nextTarget.capitalOf !== attacker;

  setHexOwner(nextTarget, attacker);
  nextTarget.district = null;

  // Only the defender's own yeast cell standing on the lost hex dies; enemy cells standing on it survive.
  // Also prune any yeast cell that is now > yeastOutRange steps from its owner's territory.
  const survivingOnTile = state.yeastCells
    .filter((c) => !(c.key === key && c.owner === defender))
    .map((c) => ({ ...c }));
  const prunedAfterConquest = pruneOutOfContactYeastCells(
    survivingOnTile,
    nextHexes
  );
  const nextYeastCells = prunedAfterConquest.nextYeastCells;

  const nextNests = state.nests.map((n) => ({ ...n }));
  syncNestAwakeStates(nextNests, nextHexes);

  let isGameOver = state.isGameOver;
  let gameOverReason = state.gameOverReason;
  let winner = state.winner;

  if (capturedEnemyCapital) {
    isGameOver = true;
    gameOverReason = 'capture';
    winner = attacker;
  } else if (!CONFIG.maps[state.mapType].checkDominationAtRoundEnd) {
    const domWinner = checkDominationWinner(nextHexes, state.mapType);
    if (domWinner !== null) {
      isGameOver = true;
      gameOverReason = 'domination';
      winner = domWinner;
    }
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;

  if (attacker === 'player') {
    return {
      ...state,
      isGameOver,
      gameOverReason,
      winner,
      playerConquestsThisTurn: state.playerConquestsThisTurn + 1,
      playerHexesConquered: state.playerHexesConquered + 1,
      resources: {
        ...state.resources,
        sugar: state.resources.sugar - cost,
      },
      rival: {
        ...state.rival,
        hexesLostToConquest: state.rival.hexesLostToConquest + 1,
        hexesLostTotal: state.rival.hexesLostTotal + 1,
      },
      hexes: nextHexes,
      nests: nextNests,
      yeastCells: nextYeastCells,
      lastEvent: capturedEnemyCapital
        ? `Captured ${rivalName}'s Capital`
        : `Conquered ${CONFIG.terrains[nextTarget.terrain].name}`,
    };
  }

  return {
    ...state,
    isGameOver,
    gameOverReason,
    winner,
    playerHexesLostToConquest: state.playerHexesLostToConquest + 1,
    playerHexesLostTotal: state.playerHexesLostTotal + 1,
    rival: {
      ...state.rival,
      conquestsThisTurn: state.rival.conquestsThisTurn + 1,
      hexesConquered: state.rival.hexesConquered + 1,
      resources: {
        ...state.rival.resources,
        sugar: state.rival.resources.sugar - cost,
      },
    },
    hexes: nextHexes,
    nests: nextNests,
    yeastCells: nextYeastCells,
    lastEvent: capturedEnemyCapital
      ? `${rivalName} captured your Capital`
      : prunedAfterConquest.playerLostContact
        ? 'Yeast cell lost contact and died'
        : `${rivalName} conquered a hex`,
  };
}

export function conquerHex(state: GameState, key: string): GameState {
  return conquerHexForColony(state, 'player', key);
}

export function buildDistrictForColony(
  state: GameState,
  colony: ColonyId,
  key: string,
  district: DistrictType
): GameState {
  if (!canBuildSpecificDistrictForColony(state, colony, key, district)) {
    return state;
  }
  const counts =
    colony === 'player'
      ? state.districtsBuiltCount
      : state.rival.districtsBuiltCount;
  const cost = getDistrictCost(district, counts);
  const currentSugar =
    colony === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  if (currentSugar < cost) return state;

  const nextHexes = cloneHexMap(state.hexes);
  const target = nextHexes.get(key);
  if (!target) return state;
  target.district = district;

  if (colony === 'player') {
    return {
      ...state,
      resources: {
        ...state.resources,
        sugar: state.resources.sugar - cost,
      },
      hexes: nextHexes,
      districtsBuiltCount: {
        ...state.districtsBuiltCount,
        [district]: state.districtsBuiltCount[district] + 1,
      },
      lastEvent: `Built ${CONFIG.districts[district].name}`,
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    rival: {
      ...state.rival,
      resources: {
        ...state.rival.resources,
        sugar: state.rival.resources.sugar - cost,
      },
      districtsBuiltCount: {
        ...state.rival.districtsBuiltCount,
        [district]: state.rival.districtsBuiltCount[district] + 1,
      },
    },
    hexes: nextHexes,
    lastEvent: `${rivalName} built ${CONFIG.districts[district].name}`,
  };
}

export function buildDistrict(
  state: GameState,
  key: string,
  district: DistrictType
): GameState {
  return buildDistrictForColony(state, 'player', key, district);
}

export function raiseYeastForColony(
  state: GameState,
  colony: ColonyId,
  key: string
): GameState {
  if (!canRaiseYeastForColony(state, colony, key)) return state;
  const hex = state.hexes.get(key);
  if (!hex) return state;

  const newCell: YeastCell = {
    id: `yeast-${state.nextYeastSeq}`,
    owner: colony,
    q: hex.q,
    r: hex.r,
    key: hex.key,
    age: 0,
    hp: CONFIG.yeastHp,
    mode: 'digest',
    movedThisTurn: false,
    digestCounter: 0,
    dormant: true,
  };

  if (colony === 'player') {
    return {
      ...state,
      resources: {
        ...state.resources,
        sugar: state.resources.sugar - CONFIG.yeastCellCost,
      },
      yeastCells: [...state.yeastCells, newCell],
      nextYeastSeq: state.nextYeastSeq + 1,
      lastEvent: 'Raised a Yeast cell',
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    rival: {
      ...state.rival,
      resources: {
        ...state.rival.resources,
        sugar: state.rival.resources.sugar - CONFIG.yeastCellCost,
      },
    },
    yeastCells: [...state.yeastCells, newCell],
    nextYeastSeq: state.nextYeastSeq + 1,
    lastEvent: `${rivalName} raised a Yeast cell`,
  };
}

export function raiseYeast(state: GameState, key: string): GameState {
  return raiseYeastForColony(state, 'player', key);
}

export function canWakeYeastForColony(
  state: GameState,
  colony: ColonyId,
  cellId: string
): boolean {
  if (state.isGameOver) return false;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell || cell.owner !== colony || !cell.dormant) return false;
  const isDrought = colony === 'player' ? state.isDrought : state.rival.isDrought;
  if (isDrought) return false;
  const moisture =
    colony === 'player' ? state.resources.moisture : state.rival.resources.moisture;
  return moisture >= CONFIG.yeastWakeMoisture;
}

export function canWakeYeast(state: GameState, cellId: string): boolean {
  return canWakeYeastForColony(state, 'player', cellId);
}

export function wakeYeastCellForColony(
  state: GameState,
  colony: ColonyId,
  cellId: string,
  mode?: YeastMode
): GameState {
  if (!canWakeYeastForColony(state, colony, cellId)) return state;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell) return state;

  const nextMode: YeastMode = mode ?? cell.mode;
  const nextYeastCells = state.yeastCells.map((c) =>
    c.id === cellId
      ? {
          ...c,
          dormant: false,
          mode: nextMode,
          digestCounter: 0,
        }
      : c
  );

  if (colony === 'player') {
    return {
      ...state,
      resources: {
        ...state.resources,
        moisture: state.resources.moisture - CONFIG.yeastWakeMoisture,
      },
      yeastCells: nextYeastCells,
      lastEvent: 'Woke a Yeast cell',
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    rival: {
      ...state.rival,
      resources: {
        ...state.rival.resources,
        moisture: state.rival.resources.moisture - CONFIG.yeastWakeMoisture,
      },
    },
    yeastCells: nextYeastCells,
    lastEvent: `${rivalName} woke a Yeast cell`,
  };
}

export function wakeYeastCell(
  state: GameState,
  cellId: string,
  mode?: YeastMode
): GameState {
  return wakeYeastCellForColony(state, 'player', cellId, mode);
}

export function moveYeastCellForColony(
  state: GameState,
  colony: ColonyId,
  cellId: string,
  destKey: string,
  preserveTarget = false
): GameState {
  if (state.isGameOver) return state;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell || cell.owner !== colony || cell.movedThisTurn) return state;
  const reachable = getYeastReachableHexKeys(state, cellId);
  if (!reachable.has(destKey)) return state;
  const destHex = state.hexes.get(destKey);
  if (!destHex) return state;

  const arrivedAtTarget = preserveTarget && cell.targetKey === destHex.key;
  const keepTarget = preserveTarget && Boolean(cell.targetKey) && !arrivedAtTarget;

  const nextYeastCells = state.yeastCells.map((c) =>
    c.id === cellId
      ? {
          ...c,
          q: destHex.q,
          r: destHex.r,
          key: destHex.key,
          movedThisTurn: true,
          digestCounter: 0,
          mode: arrivedAtTarget ? (c.arrivalMode ?? c.mode) : c.mode,
          targetKey: keepTarget ? c.targetKey : null,
          arrivalMode: keepTarget ? c.arrivalMode : undefined,
        }
      : c
  );

  return {
    ...state,
    yeastCells: nextYeastCells,
  };
}

export function moveYeastCell(
  state: GameState,
  cellId: string,
  destKey: string
): GameState {
  return moveYeastCellForColony(state, 'player', cellId, destKey);
}

export function setYeastTargetForColony(
  state: GameState,
  colony: ColonyId,
  cellId: string,
  targetKey: string,
  arrivalMode?: YeastMode
): GameState {
  if (state.isGameOver) return state;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell || cell.owner !== colony) return state;
  if (!canSetYeastTargetHex(state.hexes, colony, targetKey, cell.key)) {
    return state;
  }

  const nextArrivalMode: YeastMode = arrivalMode ?? cell.arrivalMode ?? cell.mode;
  const nextYeastCells = state.yeastCells.map((c) =>
    c.id === cellId
      ? {
          ...c,
          targetKey,
          arrivalMode: nextArrivalMode,
        }
      : c
  );

  return {
    ...state,
    yeastCells: nextYeastCells,
  };
}

export function setYeastTarget(
  state: GameState,
  cellId: string,
  targetKey: string,
  arrivalMode?: YeastMode
): GameState {
  return setYeastTargetForColony(state, 'player', cellId, targetKey, arrivalMode);
}

export function clearYeastTargetForColony(
  state: GameState,
  colony: ColonyId,
  cellId: string
): GameState {
  if (state.isGameOver) return state;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell || cell.owner !== colony || !cell.targetKey) return state;

  const nextYeastCells = state.yeastCells.map((c) =>
    c.id === cellId
      ? {
          ...c,
          targetKey: null,
          arrivalMode: undefined,
        }
      : c
  );

  return {
    ...state,
    yeastCells: nextYeastCells,
  };
}

export function clearYeastTarget(state: GameState, cellId: string): GameState {
  return clearYeastTargetForColony(state, 'player', cellId);
}

export function setYeastArrivalMode(
  state: GameState,
  cellId: string,
  arrivalMode: YeastMode
): GameState {
  if (state.isGameOver) return state;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell || cell.owner !== 'player') return state;
  if (cell.arrivalMode === arrivalMode) return state;

  const nextYeastCells = state.yeastCells.map((c) =>
    c.id === cellId
      ? {
          ...c,
          arrivalMode,
        }
      : c
  );

  return {
    ...state,
    yeastCells: nextYeastCells,
  };
}

export function setYeastModeForColony(
  state: GameState,
  colony: ColonyId,
  cellId: string,
  mode: YeastMode
): GameState {
  if (state.isGameOver) return state;
  const cell = state.yeastCells.find((c) => c.id === cellId);
  if (!cell || cell.owner !== colony || cell.mode === mode) return state;

  const nextYeastCells = state.yeastCells.map((c) =>
    c.id === cellId
      ? {
          ...c,
          mode,
          digestCounter: mode === 'leech' ? 0 : c.digestCounter,
        }
      : c
  );

  return {
    ...state,
    yeastCells: nextYeastCells,
  };
}

export function setYeastMode(
  state: GameState,
  cellId: string,
  mode: YeastMode
): GameState {
  return setYeastModeForColony(state, 'player', cellId, mode);
}

export function attackBacteriaForColony(
  state: GameState,
  colony: ColonyId,
  key: string
): GameState {
  if (!canAttackHexForColony(state, colony, key)) return state;
  const currentSugar =
    colony === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  if (currentSugar < CONFIG.attackCost) return state;

  const nextSwarms = state.swarms.map((s) => ({ ...s }));
  const nextNests = state.nests.map((n) => ({ ...n }));
  let sporesDelta = 0;
  let playerNestsDelta = 0;
  let rivalNestsDelta = 0;
  let lastEvent = state.lastEvent;

  const rivalName = CONFIG.molds[state.rival.mold].name;

  // Target swarm first if both swarm and nest occupy the same hex
  const swarmIdx = nextSwarms.findIndex((s) => s.key === key);
  if (swarmIdx !== -1) {
    const swarm = nextSwarms[swarmIdx];
    swarm.hp -= CONFIG.attackDamage;
    if (swarm.hp <= 0) {
      nextSwarms.splice(swarmIdx, 1);
      sporesDelta += CONFIG.swarmDestroyReward;
      lastEvent =
        colony === 'player'
          ? `Swarm destroyed +${CONFIG.swarmDestroyReward} Spores`
          : `${rivalName} destroyed a swarm`;
    } else {
      lastEvent =
        colony === 'player'
          ? `Attacked swarm (${swarm.hp}/${swarm.maxHp} HP)`
          : `${rivalName} attacked a swarm`;
    }
  } else {
    const nestIdx = nextNests.findIndex((n) => n.key === key);
    if (nestIdx === -1) return state;
    const nest = nextNests[nestIdx];
    nest.hp -= CONFIG.attackDamage;
    if (nest.hp <= 0) {
      nextNests.splice(nestIdx, 1);
      sporesDelta += CONFIG.nestDestroyReward;
      if (colony === 'player') playerNestsDelta += 1;
      else rivalNestsDelta += 1;
      lastEvent =
        colony === 'player'
          ? `Nest destroyed +${CONFIG.nestDestroyReward} Spores`
          : `${rivalName} destroyed a nest`;
    } else {
      lastEvent =
        colony === 'player'
          ? `Attacked nest (${nest.hp}/${nest.maxHp} HP)`
          : `${rivalName} attacked a nest`;
    }
  }

  if (colony === 'player') {
    return {
      ...state,
      resources: {
        ...state.resources,
        sugar: state.resources.sugar - CONFIG.attackCost,
        spores: state.resources.spores + sporesDelta,
      },
      swarms: nextSwarms,
      nests: nextNests,
      nestsDestroyed: state.nestsDestroyed + playerNestsDelta,
      lastEvent,
    };
  }

  return {
    ...state,
    rival: {
      ...state.rival,
      resources: {
        ...state.rival.resources,
        sugar: state.rival.resources.sugar - CONFIG.attackCost,
        spores: state.rival.resources.spores + sporesDelta,
      },
      nestsDestroyed: state.rival.nestsDestroyed + rivalNestsDelta,
    },
    swarms: nextSwarms,
    nests: nextNests,
    lastEvent,
  };
}

export function attackBacteria(state: GameState, key: string): GameState {
  return attackBacteriaForColony(state, 'player', key);
}

/**
 * Runs the Bacteria phase in exact order:
 * a. Brush damage (every Brush and both Capitals deal 1 damage to swarms & nests within range 1, or range 2 with Antibiotic Halo).
 * b. Swarms act one by one (eat closest adjacent owned hex to its owner's Capital, or BFS step toward nearest owned hex).
 * c. Awake nests spawn (on wake turn and every 4 turns while < 2 living swarms).
 */
export function runBacteriaPhase(state: GameState): GameState {
  if (state.isGameOver) return state;

  const nextHexes = cloneHexMap(state.hexes);
  let nextNests = state.nests.map((n) => ({ ...n }));
  let nextSwarms = state.swarms.map((s) => ({ ...s }));
  let nextYeastCells = state.yeastCells.map((c) => ({ ...c }));
  let nextSwarmSeq = state.nextSwarmSeq;
  let playerSpores = state.resources.spores;
  let rivalSpores = state.rival.resources.spores;
  let playerNestsDestroyed = state.nestsDestroyed;
  let rivalNestsDestroyed = state.rival.nestsDestroyed;
  let playerHexesLostTotal = state.playerHexesLostTotal;
  let rivalHexesLostTotal = state.rival.hexesLostTotal;

  const swarmMoves: SwarmMoveEvent[] = [];
  const eatenHexKeys: string[] = [];

  let priorityEvent: string | null = null;
  let minorEvent: string | null = null;

  const swarmKiller = new Map<string, ColonyId>();
  const nestKiller = new Map<string, ColonyId>();

  // (a) Brush damage: every Brush and both Capitals damage swarms & nests within distance 1 (or 2 with Antibiotic Halo),
  // dealing 1 damage (or 2 damage with Antibiotic Surge).
  for (const hex of nextHexes.values()) {
    if (hex.owner === null) continue;
    const isBrushSource = hex.isCapital || hex.district === 'brush';
    if (!isBrushSource) continue;

    const range = hasColonyTrait(state, hex.owner, 'antibiotic_halo')
      ? CONFIG.antibioticHaloRange
      : CONFIG.baseBrushRange;
    const damage = hasColonyTrait(state, hex.owner, 'antibiotic_surge')
      ? CONFIG.antibioticSurgeBrushDamage
      : CONFIG.brushDamage;

    for (const swarm of nextSwarms) {
      if (swarm.hp > 0 && hexDistance(hex, swarm) <= range) {
        swarm.hp -= damage;
        if (swarm.hp <= 0 && !swarmKiller.has(swarm.id)) {
          swarmKiller.set(swarm.id, hex.owner);
        }
        if (hex.owner === 'player') {
          minorEvent = 'Brush damaged a swarm';
        }
      }
    }

    for (const nest of nextNests) {
      if (nest.hp > 0 && hexDistance(hex, nest) <= range) {
        nest.hp -= damage;
        if (nest.hp <= 0 && !nestKiller.has(nest.id)) {
          nestKiller.set(nest.id, hex.owner);
        }
        if (hex.owner === 'player') {
          minorEvent = 'Brush damaged a nest';
        }
      }
    }
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;

  // Remove destroyed swarms & award Spores to the colony whose Brush/Capital killed them
  const survivingSwarms: BacteriaSwarm[] = [];
  for (const swarm of nextSwarms) {
    if (swarm.hp <= 0) {
      const killer = swarmKiller.get(swarm.id) ?? 'player';
      if (killer === 'player') {
        playerSpores += CONFIG.swarmDestroyReward;
        priorityEvent = `Swarm destroyed +${CONFIG.swarmDestroyReward} Spores`;
      } else {
        rivalSpores += CONFIG.swarmDestroyReward;
        priorityEvent = priorityEvent ?? `${rivalName} destroyed a swarm`;
      }
    } else {
      survivingSwarms.push(swarm);
    }
  }
  nextSwarms = survivingSwarms;

  // Remove destroyed nests & award Spores
  const survivingNests: BacteriaNest[] = [];
  for (const nest of nextNests) {
    if (nest.hp <= 0) {
      const killer = nestKiller.get(nest.id) ?? 'player';
      if (killer === 'player') {
        playerSpores += CONFIG.nestDestroyReward;
        playerNestsDestroyed += 1;
        priorityEvent = `Nest destroyed +${CONFIG.nestDestroyReward} Spores`;
      } else {
        rivalSpores += CONFIG.nestDestroyReward;
        rivalNestsDestroyed += 1;
        priorityEvent = `${rivalName} destroyed a nest`;
      }
    } else {
      survivingNests.push(nest);
    }
  }
  nextNests = survivingNests;

  // (b) Swarms act one by one (treating both molds identically).
  let consumedCapitalOwner: ColonyId | null = null;
  const actingSwarms = [...nextSwarms];

  for (const swarm of actingSwarms) {
    let eatTarget: HexTile | null = null;
    let bestCapDist = Infinity;

    for (const dir of HEX_DIRECTIONS) {
      const neighbor = nextHexes.get(hexKey(swarm.q + dir.q, swarm.r + dir.r));
      if (!neighbor || neighbor.owner === null) continue;
      if (isProtectedCapital(neighbor, nextHexes)) continue;
      const capCoord =
        neighbor.owner === 'player'
          ? state.playerCapitalCoord
          : state.rival.capitalCoord;
      const capDist = hexDistance(neighbor, capCoord);
      if (
        capDist < bestCapDist ||
        (capDist === bestCapDist &&
          eatTarget !== null &&
          (neighbor.q < eatTarget.q ||
            (neighbor.q === eatTarget.q && neighbor.r < eatTarget.r)))
      ) {
        bestCapDist = capDist;
        eatTarget = neighbor;
      }
    }

    if (eatTarget) {
      const fromKey = swarm.key;
      const victimOwner = eatTarget.owner;
      setHexOwner(eatTarget, null);
      eatTarget.district = null;
      // Only the eaten hex's own colony loses its yeast cell standing there; enemy cells survive unless out of contact
      nextYeastCells = nextYeastCells.filter(
        (c) => !(c.key === eatTarget.key && c.owner === victimOwner)
      );
      const prunedAfterEat = pruneOutOfContactYeastCells(
        nextYeastCells,
        nextHexes
      );
      nextYeastCells = prunedAfterEat.nextYeastCells;

      if (victimOwner === 'player') playerHexesLostTotal += 1;
      else if (victimOwner === 'rival') rivalHexesLostTotal += 1;

      swarm.q = eatTarget.q;
      swarm.r = eatTarget.r;
      swarm.key = eatTarget.key;

      swarmMoves.push({ swarmId: swarm.id, fromKey, toKey: eatTarget.key });
      eatenHexKeys.push(eatTarget.key);

      // Mycotoxin: a swarm that eats one of its hexes takes 1 damage
      let killedByMycotoxin = false;
      if (
        victimOwner !== null &&
        hasColonyTrait(state, victimOwner, 'mycotoxin')
      ) {
        swarm.hp -= CONFIG.mycotoxinSwarmDamage;
        if (swarm.hp <= 0) {
          killedByMycotoxin = true;
          const idx = nextSwarms.indexOf(swarm);
          if (idx !== -1) nextSwarms.splice(idx, 1);
          if (victimOwner === 'player') {
            playerSpores += CONFIG.swarmDestroyReward;
          } else {
            rivalSpores += CONFIG.swarmDestroyReward;
          }
        }
      }

      if (eatTarget.isCapital && victimOwner !== null) {
        consumedCapitalOwner = victimOwner;
        priorityEvent =
          victimOwner === 'player'
            ? 'A swarm consumed your Capital'
            : `A swarm consumed ${rivalName}'s Capital`;
        break;
      } else if (prunedAfterEat.playerLostContact) {
        priorityEvent = 'Yeast cell lost contact and died';
      } else if (killedByMycotoxin) {
        priorityEvent =
          victimOwner === 'player'
            ? `Mycotoxin killed an eating swarm +${CONFIG.swarmDestroyReward} Spores`
            : `${rivalName} Mycotoxin killed a swarm`;
      } else {
        const rivalArticle = /^[aeiou]/i.test(rivalName) ? 'an' : 'a';
        priorityEvent =
          victimOwner === 'player'
            ? 'A swarm ate your hex'
            : `A swarm ate ${rivalArticle} ${rivalName} hex`;
      }
    } else {
      const nextStep = findBfsNextStepTowardAnyColony(
        swarm,
        nextHexes,
        nextNests,
        nextSwarms,
        state.playerCapitalCoord,
        state.rival.capitalCoord
      );
      if (nextStep) {
        const fromKey = swarm.key;
        swarm.q = nextStep.q;
        swarm.r = nextStep.r;
        swarm.key = nextStep.key;
        swarmMoves.push({ swarmId: swarm.id, fromKey, toKey: nextStep.key });
      }
    }
  }

  const nextEffects: TurnVisualEffects = {
    id: state.lastTurnEffects.id + 1,
    swarmMoves,
    eatenHexKeys,
  };

  if (consumedCapitalOwner !== null) {
    return {
      ...state,
      isGameOver: true,
      gameOverReason: 'consumed',
      winner: consumedCapitalOwner === 'player' ? 'rival' : 'player',
      playerHexesLostTotal,
      resources: {
        ...state.resources,
        spores: playerSpores,
      },
      rival: {
        ...state.rival,
        resources: {
          ...state.rival.resources,
          spores: rivalSpores,
        },
        hexesLostTotal: rivalHexesLostTotal,
        nestsDestroyed: rivalNestsDestroyed,
      },
      hexes: nextHexes,
      nests: nextNests,
      swarms: nextSwarms,
      nextSwarmSeq,
      yeastCells: nextYeastCells,
      nestsDestroyed: playerNestsDestroyed,
      lastEvent: priorityEvent,
      lastTurnEffects: nextEffects,
    };
  }

  // (c) Awake nests spawn (awake if a non-ignored hex of EITHER mold is within distance 3).
  for (const nest of nextNests) {
    let near = false;
    for (const hex of nextHexes.values()) {
      if (
        hex.owner !== null &&
        !isProtectedCapital(hex, nextHexes) &&
        hexDistance(hex, nest) <= CONFIG.nestWakeRange
      ) {
        near = true;
        break;
      }
    }
    if (!near) {
      nest.awake = false;
      nest.spawnTimer = 0;
      continue;
    }

    nest.awake = true;

    const trySpawn = (): boolean => {
      const livingFromNest = nextSwarms.filter(
        (s) => s.nestId === nest.id
      ).length;
      if (livingFromNest >= CONFIG.nestMaxSwarms) return false;
      const occupiedBySwarm = nextSwarms.some((s) => s.key === nest.key);
      if (occupiedBySwarm) return false;

      nextSwarms.push({
        id: `swarm-${nextSwarmSeq++}`,
        nestId: nest.id,
        q: nest.q,
        r: nest.r,
        key: nest.key,
        hp: CONFIG.swarmMaxHp,
        maxHp: CONFIG.swarmMaxHp,
      });
      nest.spawnTimer = CONFIG.nestSpawnInterval;
      minorEvent = 'A nest spawned a swarm';
      return true;
    };

    if (nest.spawnTimer === 0) {
      trySpawn();
    } else {
      nest.spawnTimer -= 1;
      if (nest.spawnTimer === 0) {
        trySpawn();
      }
    }
  }

  const preserveRivalHighlight =
    state.lastEvent === `${rivalName} conquered a hex` ||
    state.lastEvent === `${rivalName} destroyed a nest` ||
    (state.lastEvent !== null &&
      state.lastEvent.startsWith(`${rivalName} evolved `));

  return {
    ...state,
    playerHexesLostTotal,
    resources: {
      ...state.resources,
      spores: playerSpores,
    },
    rival: {
      ...state.rival,
      resources: {
        ...state.rival.resources,
        spores: rivalSpores,
      },
      hexesLostTotal: rivalHexesLostTotal,
      nestsDestroyed: rivalNestsDestroyed,
    },
    hexes: nextHexes,
    nests: nextNests,
    swarms: nextSwarms,
    nextSwarmSeq,
    yeastCells: nextYeastCells,
    nestsDestroyed: playerNestsDestroyed,
    lastEvent:
      priorityEvent ??
      (preserveRivalHighlight ? state.lastEvent : minorEvent ?? state.lastEvent),
    lastTurnEffects: nextEffects,
  };
}

/**
 * Completes a turn after the rival's actions:
 * 1. Bacteria phase
 * 2. If turn 40 is completed, trigger Time victory (tie goes to player)
 * 3. Otherwise advance to next turn and apply player's start-of-turn income/upkeep/drought
 */
export function finishTurnAfterRival(state: GameState): GameState {
  if (state.isGameOver) return state;

  // On Leftovers and Cutting Board, check domination at the end of each full round (after the rival's turn)
  if (CONFIG.maps[state.mapType].checkDominationAtRoundEnd) {
    const domWinner = checkDominationWinner(state.hexes, state.mapType);
    if (domWinner !== null) {
      return {
        ...state,
        isGameOver: true,
        gameOverReason: 'domination',
        winner: domWinner,
      };
    }
  }

  const afterBacteria = runBacteriaPhase(state);
  if (afterBacteria.isGameOver) {
    return afterBacteria;
  }

  if (afterBacteria.turn >= CONFIG.turnLimit) {
    const playerSpores = afterBacteria.resources.spores;
    const rivalSpores = afterBacteria.rival.resources.spores;
    const winner: ColonyId = playerSpores >= rivalSpores ? 'player' : 'rival';
    return {
      ...afterBacteria,
      isGameOver: true,
      gameOverReason: 'time_up',
      winner,
    };
  }

  return applyStartOfTurn({
    ...afterBacteria,
    turn: afterBacteria.turn + 1,
  });
}

export function addDebugSugar(
  state: GameState,
  amount: number = CONFIG.debugSugarGrant
): GameState {
  if (state.isGameOver) return state;
  return {
    ...state,
    resources: {
      ...state.resources,
      sugar: state.resources.sugar + amount,
    },
  };
}

export function debugSpawnAllSwarms(state: GameState): GameState {
  if (state.isGameOver) return state;
  const nextSwarms = state.swarms.map((s) => ({ ...s }));
  const occupiedKeys = new Set(nextSwarms.map((s) => s.key));
  const nestKeys = new Set(state.nests.map((n) => n.key));
  let nextSwarmSeq = state.nextSwarmSeq;
  let spawned = 0;

  for (const nest of state.nests) {
    let spawnHex: HexTile | undefined;
    if (!occupiedKeys.has(nest.key)) {
      spawnHex = state.hexes.get(nest.key);
    } else {
      for (const dir of HEX_DIRECTIONS) {
        const nKey = hexKey(nest.q + dir.q, nest.r + dir.r);
        const neighbor = state.hexes.get(nKey);
        if (
          neighbor &&
          neighbor.terrain !== 'crust' &&
          neighbor.owner === null &&
          !occupiedKeys.has(nKey) &&
          !nestKeys.has(nKey)
        ) {
          spawnHex = neighbor;
          break;
        }
      }
    }

    if (spawnHex) {
      nextSwarms.push({
        id: `swarm-${nextSwarmSeq++}`,
        nestId: nest.id,
        q: spawnHex.q,
        r: spawnHex.r,
        key: spawnHex.key,
        hp: CONFIG.swarmMaxHp,
        maxHp: CONFIG.swarmMaxHp,
      });
      occupiedKeys.add(spawnHex.key);
      spawned += 1;
    }
  }

  return {
    ...state,
    swarms: nextSwarms,
    nextSwarmSeq,
    lastEvent:
      spawned > 0
        ? `Spawned ${spawned} ${spawned === 1 ? 'swarm' : 'swarms'}`
        : 'No room to spawn swarms',
  };
}

export function formatYieldParts(
  hex: HexTile,
  playerTraits: readonly TraitId[] = [],
  rivalTraits: readonly TraitId[] = [],
  playerMold: MoldId = 'penicillium',
  rivalMold: MoldId = 'neurospora',
  yeastCells: readonly YeastCell[] = []
): string[] {
  const effectiveColony: ColonyId = hex.owner === 'rival' ? 'rival' : 'player';
  const effectiveTraits =
    effectiveColony === 'rival' ? rivalTraits : playerTraits;
  const effectiveMold = effectiveColony === 'rival' ? rivalMold : playerMold;
  const capitalMatch = hex.isCapital && hex.owner === hex.capitalOf;
  const leeched =
    hex.owner !== null && isHexLeechedByEnemy(yeastCells, hex.owner, hex);

  let sugar = capitalMatch ? CONFIG.capitalBonus.sugar : 0;
  let moisture = capitalMatch ? CONFIG.capitalBonus.moisture : 0;
  let spores = capitalMatch ? CONFIG.capitalBonus.spores : 0;

  const baseYield = getTerrainYieldForColony(
    effectiveColony,
    hex.terrain,
    effectiveTraits,
    effectiveMold
  );
  let hexSugar = baseYield.sugar;
  let hexMoisture = baseYield.moisture;
  let hexSpores = baseYield.spores;

  if (hex.district) {
    const dy = getDistrictYield(hex.district, hex.terrain, effectiveTraits);
    hexSugar += dy.sugar;
    hexMoisture += dy.moisture;
    hexSpores += dy.spores;
  }

  if (leeched) {
    hexSugar = Math.floor(hexSugar * CONFIG.yeastLeechFactor);
    hexMoisture = Math.floor(hexMoisture * CONFIG.yeastLeechFactor);
    hexSpores = Math.floor(hexSpores * CONFIG.yeastLeechFactor);
  }

  sugar += hexSugar;
  moisture += hexMoisture;
  spores += hexSpores;

  if (hex.terrain === 'flour_dunes') {
    const cell = getYeastAtKey(yeastCells, hex.key);
    if (
      cell &&
      !cell.dormant &&
      cell.mode === 'digest' &&
      (hex.owner === null || cell.owner === hex.owner)
    ) {
      sugar += CONFIG.yeastFlourSugar;
    }
  }

  const parts: string[] = [];
  if (sugar > 0) parts.push(`+${sugar} Sugar`);
  if (moisture > 0) parts.push(`+${moisture} Moisture`);
  if (spores > 0) parts.push(`+${spores} Spores`);
  return parts;
}
