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
  | 'brush';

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

export type TraitPath = 'mycelium' | 'chemistry' | 'fermentation' | 'digestion';
export type WinTraitPath = 'mycelium' | 'fermentation' | 'chemistry';
export type MutationPath = 'spread' | 'invade' | 'endure';
export type TraitCategory = TraitPath;
export type TraitTier = 1 | 2;

export type TraitId =
  | 'apical_growth'
  | 'hyphal_fusion'
  | 'invasive_hyphae'
  | 'fairy_ring'
  | 'antibiotic_halo'
  | 'melanin_wall'
  | 'mycotoxin'
  | 'antibiotic_surge'
  | 'dimorphic_switch'
  | 'osmotic_yeast'
  | 'killer_yeast'
  | 'ferment'
  | 'amylase_burst'
  | 'osmotolerance'
  | 'airborne_conidia'
  | 'citric_etch'
  | 'rhizomorph_cords';

export type EnzymeId = 'lipase' | 'pectinase' | 'halotolerance' | 'amylase';

export interface ColonyMutations {
  spread: number;
  invade: number;
  endure: number;
}

export interface MutationDefinition {
  id: MutationPath;
  traitPath: WinTraitPath;
  name: string;
  shortText: string;
  effectPerLevel: string;
  fact: string;
  icon: string;
  color: string;
}

export type YeastStrain = 'leech' | 'dry' | 'biofilm';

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
  /** Each one you already built makes the next this much more expensive. */
  costStep: number;
  baseYield: ResourceYield;
  bonusTerrain: TerrainType | null;
  bonusYield: ResourceYield | null;
  fightsBacteria: boolean;
}

export interface TraitPathDefinition {
  id: TraitPath;
  name: string;
  subtitle: string;
  color: string;
  tier1: readonly TraitId[];
  tier2: readonly TraitId[];
}

export interface TraitDefinition {
  id: TraitId;
  tier: TraitTier;
  path: TraitPath;
  category: TraitPath;
  name: string;
  effectText: string;
  shortText: string;
  detailLines: string[];
  fact: string;
  icon: string;
  baseCost: number;
  adaptTarget: number;
  adaptConditionLabel: string;
}

export interface EnzymeDefinition {
  id: EnzymeId;
  name: string;
  terrain: TerrainType;
  color: string;
  shortText: string;
  fact: string;
  cost: number;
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
  aiNestAware: number;
  aiSporeFarm: number;
  aiBrushBias: number;
  aiSugarIncomeMult: number;
  /** The rival stops claiming empty land once it is this many hexes ahead of you. */
  aiLandLeadCap: number;
  /** Most empty hexes the rival claims in one turn. */
  aiMaxClaimsPerTurn: number;
  /** Chance (0 to 1, fixed by seed and turn) that the rival claims nothing this turn. */
  aiClaimRestChance: number;
  /** Most hexes the rival conquers in one turn (never above the shared rule limit). */
  aiMaxConquestsPerTurn: number;
  /** The rival only conquers every Nth turn. */
  aiConquestEvery: number;
  /** For this many turns the rival leaves a hex you just took from it alone (except near its Capital). */
  aiRetakeRest: number;
  /** Turns of peace: the rival does not conquer before this turn. */
  aiFirstConquestTurn: number;
  /** How much the rival is drawn to your Capital (1 = full). */
  aiCapitalDrive: number;
  /** The rival also gets support from its hexes 2 steps away, like you do. */
  aiUsesPressure: boolean;
  /** How much the rival likes Pin Forests and Spore Heads (1 = builds little). */
  aiBuildBias: number;
  /** The rival places at most one yeast every N turns. */
  aiYeastEvery: number;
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
  /** The one-time Spores of this Morsel were already taken. */
  morselEaten?: boolean;
  settledBy?: ColonyId | null;
  settledTurn?: number;
  damagedBy?: ColonyId | null;
  damagedTurn?: number;
  flipTurns?: number[];
  lostToPlayerTurn?: number;
  conqueredByRivalTurn?: number;
  biofilmDiedTurn?: number;
  biofilmDiedBy?: ColonyId | null;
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
  strain: YeastStrain;
  q: number;
  r: number;
  key: string;
  hp: number;
  maxHp: number;
  /** Remaining turns before it leaves (Leech: 4, Biofilm: 3). */
  turnsLeft: number;
  createdSeq: number;
}

export interface YeastTurnMetrics {
  /** Moisture paid for living yeast this turn. */
  upkeepPaid: number;
  starvedCount: number;
  starvedKeys: string[];
  dryMoistureDrained: number;
  expiredKeys?: string[];
  blockedKeys?: string[];
}

export interface YeastLifecycleEventInfo {
  key: string;
  owner: ColonyId;
  strain: YeastStrain;
}

export interface BrushKilledYeastInfo {
  key: string;
  owner: ColonyId;
  strain: YeastStrain;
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

export interface FermentEvent {
  id: number;
  colony: ColonyId;
}

export interface Resources {
  sugar: number;
  moisture: number;
  spores: number;
}

export interface MomentumState {
  streak: number;
  lastTurn: number;
}

export interface RivalState {
  mold: MoldId;
  resources: Resources;
  /** Spores this mold has put into evolution so far. They still count for Score. */
  sporesSpent?: number;
  isDrought: boolean;
  /** Drought turns in a row (0 or missing = none). */
  droughtTurns?: number;
  lastDroughtLostKey: string | null;
  districtsBuiltCount: Record<DistrictType, number>;
  conquestsThisTurn: number;
  yeastSpreadThisTurn: number;
  fermentedThisTurn: boolean;
  capitalCoord: AxialCoord;
  capitalKey: string;
  traits: TraitId[];
  enzymes?: EnzymeId[];
  enzymesBoughtThisTurn?: number;
  mutations?: ColonyMutations;
  mutationsBoughtThisTurn?: number;
  hexesLostToConquest: number;
  hexesLostToBacteria: number;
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
  /** Player's drought turns in a row (0 or missing = none). */
  droughtTurns?: number;
  lastDroughtLostKey: string | null;
  playerConquestsThisTurn: number;
  playerYeastSpreadThisTurn: number;
  playerFermentedThisTurn: boolean;
  playerCapitalCoord: AxialCoord;
  playerCapitalKey: string;
  playerTraits: TraitId[];
  enzymes?: EnzymeId[];
  enzymesBoughtThisTurn?: number;
  mutations?: ColonyMutations;
  mutationsBoughtThisTurn?: number;
  playerHexesLostToConquest: number;
  playerHexesLostToBacteria: number;
  playerHexesLostTotal: number;
  playerHexesConquered: number;
  resources: Resources;
  /** Spores the player has put into evolution so far. They still count for Score. */
  sporesSpent?: number;
  rival: RivalState;
  hexes: Map<string, HexTile>;
  districtsBuiltCount: Record<DistrictType, number>;
  nests: BacteriaNest[];
  swarms: BacteriaSwarm[];
  nextSwarmSeq: number;
  yeastCells: YeastCell[];
  nextYeastSeq: number;
  playerYeastTurnMetrics: YeastTurnMetrics;
  rivalYeastTurnMetrics: YeastTurnMetrics;
  lastBrushKilledYeast: BrushKilledYeastInfo[];
  lastExpiredYeast?: YeastLifecycleEventInfo[];
  lastBlockedYeast?: YeastLifecycleEventInfo[];
  nestsDestroyed: number;
  lastEvent: string | null;
  lastTurnEffects: TurnVisualEffects;
  lastEvolutionEvent: EvolutionPulseEvent | null;
  lastFermentEvent: FermentEvent | null;
  momentum?: Record<ColonyId, MomentumState>;
  lastRivalSugarMult?: number;
}

export interface ColonyScoreBreakdown {
  /** Every Spore made: the ones in hand plus the ones spent on evolution. */
  spores: number;
  hexes: number;
  land: number;
  total: number;
}

export interface AttackerPressureInfo {
  thirds: number;
  ring3Count: number;
  rawPressure: number;
  pressure: number;
  halvedByMycotoxin: boolean;
  sourceKeys: string[];
  ring3SourceKeys: string[];
}

export type ConquestBlockedCode =
  | 'none'
  | 'game_over'
  | 'not_enemy'
  | 'not_touching'
  | 'biofilm'
  | 'limit'
  | 'support'
  | 'sugar';

export interface ConquestBreakdown {
  touching: boolean;
  attackerNeighbors: number;
  defenderNeighbors: number;
  pressure: number;
  pressureThirds: number;
  pressureSourceKeys: string[];
  leechCount: number;
  yeastBonus: number;
  siegeBonus: number;
  support: number;
  baseMargin: number;
  overextendDiscount: number;
  settlingExtra: number;
  needed: number;
  usedConquests: number;
  maxConquests: number;
  cost: number;
  currentSugar: number;
  hasEnoughSupport: boolean;
  canConquerIgnoringSugar: boolean;
  canConquerWithSugar: boolean;
  blockedCode: ConquestBlockedCode;
  blockedReason: string | null;
  biofilmProtected?: boolean;
  isCladosporiumTwoHit: boolean;
  isDamagedByAttacker: boolean;
  wornLevel: number;
  wornMultiplier: number;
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

export type TraitLockReason = 'need_core' | 'need_tier1' | 'chose_other' | null;

export interface TraitStatusInfo {
  id: TraitId;
  path: TraitPath;
  tier: TraitTier;
  owned: boolean;
  locked: boolean;
  lockedReason: TraitLockReason;
  lockedByTrait: TraitId | null;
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
];

export const TRAIT_PATH_ORDER: readonly TraitPath[] = [
  'digestion',
  'mycelium',
  'fermentation',
  'chemistry',
];

export const WIN_PATH_ORDER: readonly WinTraitPath[] = [
  'mycelium',
  'fermentation',
  'chemistry',
];

export const MUTATION_PATH_ORDER: readonly MutationPath[] = [
  'spread',
  'invade',
  'endure',
];

export const TRAIT_CATEGORY_ORDER: readonly TraitPath[] = TRAIT_PATH_ORDER;

export const TRAIT_PATHS: Record<TraitPath, TraitPathDefinition> = {
  digestion: {
    id: 'digestion',
    name: 'Core',
    subtitle: 'Buy one to open the paths',
    color: '#fbbf24',
    tier1: ['amylase_burst'],
    tier2: [],
  },
  mycelium: {
    id: 'mycelium',
    name: 'Spread',
    subtitle: 'Win by territory',
    color: '#34d399',
    tier1: ['hyphal_fusion', 'airborne_conidia'],
    tier2: ['citric_etch'],
  },
  fermentation: {
    id: 'fermentation',
    name: 'Invade',
    subtitle: 'Win by taking the Capital',
    color: '#fb7185',
    tier1: ['apical_growth', 'dimorphic_switch', 'osmotic_yeast'],
    tier2: ['invasive_hyphae', 'fairy_ring'],
  },
  chemistry: {
    id: 'chemistry',
    name: 'Endure',
    subtitle: 'Win on points at turn 50',
    color: '#c084fc',
    tier1: ['melanin_wall', 'antibiotic_halo', 'rhizomorph_cords'],
    tier2: ['mycotoxin', 'ferment'],
  },
};

export const REMOVED_TRAITS: readonly TraitId[] = [
  'antibiotic_surge',
  'killer_yeast',
  'osmotolerance',
];

export const TIER1_TRAIT_ORDER: readonly TraitId[] = [
  'amylase_burst',
  'hyphal_fusion',
  'airborne_conidia',
  'apical_growth',
  'dimorphic_switch',
  'osmotic_yeast',
  'melanin_wall',
  'antibiotic_halo',
  'rhizomorph_cords',
];

export const TIER2_TRAIT_ORDER: readonly TraitId[] = [
  'citric_etch',
  'invasive_hyphae',
  'fairy_ring',
  'mycotoxin',
  'ferment',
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
    sugar: 10,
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
    spores: 2,
  },

  upkeepDivisor: 5,
  droughtSafeHexCount: 7,
  moistureCap: 30,

  claimBaseCost: 2,
  claimGrowthDivisor: 2,
  flourDunesDiscount: 1,
  rivalClaimDiscount: 0,
  bridgeExtra: 2,
  minClaimCost: 1,
  /** Claims and conquests cost this much more in a drought. */
  droughtCostMultiplier: 1.5 as number,
  /** A drought takes one hex per turn only from this drought turn on (turn 1 is a warning). */
  droughtHexLossFromTurn: 2,
  /** One-time Spores for claiming a Morsel. */
  morselSporeReward: 4,
  /** Extra yield of a building that touches another building of the same kind you own. */
  hubBonus: 1,

  // Rival traits, conquest & victory constants
  rivalBurntLandsYield: {
    sugar: 1,
    moisture: 0,
    spores: 1,
  },
  conquestCostMultiplier: 2,
  conquestGrowthFactor: 0.5,
  wornHexStep: 0.5,
  wornHexWindow: 3,
  baseConquestMargin: 1,
  /** A Capital holds this much harder than any other hex, so it falls to a siege and not to a sprint. */
  capitalConquestMargin: 1,
  /** Taking a Capital wins the game, so it is a purchase to save up for. */
  capitalConquestCostMult: 3,
  settlingExtraSupport: 2,
  /** How many of the loser's own turns a freshly taken hex stays Settling. */
  settlingTurns: 3,
  overextendGap: 10,
  maxConquestsPerTurn: 2,
  /** Each further conquest in the same turn costs this many times more Sugar. */
  extraConquestCostMultiplier: 3,
  dominationFraction: 0.3,
  landScorePerHex: 10,

  // Mold identity modifiers (all applied to final Sugar cost, Math.round, min 1)
  identity: {
    penicilliumConquestMult: 1.1,
    rhizopusClaimMult: 0.8,
    rhizopusDefendConquestMult: 0.8,
    aspergillusDefendConquestMult: 1.2,
    aspergillusClaimMult: 1.1,
    cladosporiumHitConquestMult: 0.55,
    cladosporiumAttackConquestMult: 1.5,
    cladosporiumDamageDurationTurns: 1,
    fusariumSameTerrainMult: 0.8,
    fusariumOtherTerrainMult: 1.3,
    neurosporaMomentumStep: 0.1,
    neurosporaMomentumMaxSteps: 2,
  },

  // Evolution trait effect & discount numbers
  traitHalfPriceDivisor: 2,
  tier2UnlockCount: 2,
  tier2UnlockPerPath: 2,
  amylaseCrumbSugarBonus: 1,
  /** Amylase Burst feeds on at most this many Crumb hexes. */
  amylaseCrumbCap: 8,
  glycerolJamSeaYield: {
    sugar: 2,
    moisture: 0,
    spores: 0,
  },
  saltPumpSaltFieldYield: {
    sugar: 0,
    moisture: 0,
    spores: 2,
  },
  /** Spores for the first Core item (enzyme). */
  enzymeCost: 10,
  /** Each Core item you already own makes the next enzyme this much more expensive. */
  enzymeCostStep: 15,
  /** Each trait or mutation you already own (Core excluded) adds this to the price of the next one. */
  traitCostStep: 18,
  enzymesPerTurn: 1,
  amylaseFlourDunesYield: {
    sugar: 2,
    moisture: 0,
    spores: 0,
  },
  mutationBaseCost: 60,
  mutationStepCost: 20,
  mutationMaxLevel: 3,
  mutationsPerTurn: 1,
  matClaimDiscount: 1,
  siegeSupport: 1,
  sporulationSpores: 2,
  melaninConquestMargin: 3,
  baseBrushRange: 1,
  antibioticHaloRange: 2,
  penicillinBacteriaAttackCost: 2,
  airborneClaimRange: 2,
  airborneExtraSugarCost: 2,
  rhizomorphDistrictBonus: 1,
  citricEtchExtraSugarCost: 2,
  antibioticSurgeBrushDamage: 2,
  mycotoxinConquestMultiplierBonus: 1,
  mycotoxinSwarmDamage: 1,
  hyphalFusionClaimGrowthDivisor: 3,
  invasiveHyphaeMaxConquestsPerTurn: 3,
  invasiveHyphaeConquestMultiplierReduction: 0.5,
  apicalGrowthPressureNum: 2,
  apicalGrowthPressureDen: 5,
  fairyRingPressureDivisor: 4,
  dimorphicMaxYeastBonus: 1,
  dimorphicLeechFirstBonus: 3,
  killerYeastMaxStack: 4,
  killerYeastAttackDamage: 2,
  killerYeastKillCost: 4,
  fermentSugarCost: 20,
  fermentSporeGain: 8,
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

  // Yeast 3.1: placing costs Sugar, staying alive costs Moisture, nobody can attack a yeast
  yeastMaxHp: 2,
  yeastLeechDiscount: 2,
  yeastLeechExtraDiscount: 1,
  yeastMaxStack: 3,
  yeastDryDrain: 0,
  yeastSpreadCost: 4,
  /** Moisture per turn for each living yeast. */
  yeastUpkeepCost: 2,
  yeastKillCost: 0,
  yeastSpreadTurns: 4,
  yeastPerTurn: 1,
  /** The rival never places yeast below this much Moisture. */
  aiYeastMinMoisture: 8,
  yeastLeechLifespan: 4,
  yeastBiofilmLifespan: 3,
  yeastMaxAlive: 3,
  yeastLeechFactor: 0.5,
  yeastStrongLeechFactor: 0.25,

  // Start screen & match presentation constants
  matchStartBannerMs: 2000,
  startScreenDriftSpeedPxPerSec: 12,
  startScreenStorageKey: 'mold-city-choices-v1',
  defaultPlayerMold: 'penicillium' as MoldId,
  defaultRivalChoice: 'random' as 'random' | MoldId,
  defaultDifficulty: 'easy' as DifficultyId,
  defaultMapType: 'bread_slice' as MapTypeId,
  // First Dish always opens for a brand-new player; after that it is opt-in on the setup screen
  defaultTutorialEnabled: false,
  // Paid external playtest build: minimal text, the gated tutorial is the only teaching,
  // and the survey opens after the first full game. Set to false to bring all texts back.
  playtestMinimal: true,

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
      dominationFraction: 0.3,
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
      rivalAttacksPerTurn: 3,
      aiPickTopN: 3,
      aiUseDefence: false,
      aiUseSaving: false,
      aiUseLookahead: false,
      aiNestAware: 0,
      aiSporeFarm: 0,
      aiBrushBias: 0,
      aiSugarIncomeMult: 0.85,
      aiLandLeadCap: Number.POSITIVE_INFINITY,
      aiMaxClaimsPerTurn: 3,
      aiClaimRestChance: 0.25,
      aiMaxConquestsPerTurn: 1,
      aiConquestEvery: 2,
      aiRetakeRest: 5,
      aiFirstConquestTurn: 16,
      aiCapitalDrive: 0.2,
      aiUsesPressure: false,
      aiBuildBias: 1,
      aiYeastEvery: 4,
    },
    normal: {
      id: 'normal',
      label: 'Normal',
      rivalAttacksPerTurn: 3,
      aiPickTopN: 1,
      aiUseDefence: true,
      aiUseSaving: false,
      aiUseLookahead: false,
      aiNestAware: 0.5,
      aiSporeFarm: 0,
      aiBrushBias: 0,
      aiSugarIncomeMult: 1,
      aiLandLeadCap: 12,
      aiMaxClaimsPerTurn: Number.POSITIVE_INFINITY,
      aiClaimRestChance: 0,
      aiMaxConquestsPerTurn: 1,
      aiConquestEvery: 1,
      aiRetakeRest: 3,
      aiFirstConquestTurn: 10,
      aiCapitalDrive: 0.4,
      aiUsesPressure: false,
      aiBuildBias: 2.5,
      aiYeastEvery: 2,
    },
    hard: {
      id: 'hard',
      label: 'Hard',
      rivalAttacksPerTurn: Number.POSITIVE_INFINITY,
      aiPickTopN: 1,
      aiUseDefence: true,
      aiUseSaving: true,
      aiUseLookahead: true,
      aiNestAware: 1,
      aiSporeFarm: 0.6,
      aiBrushBias: 3,
      aiSugarIncomeMult: 1,
      aiLandLeadCap: Number.POSITIVE_INFINITY,
      aiMaxClaimsPerTurn: Number.POSITIVE_INFINITY,
      aiClaimRestChance: 0,
      aiMaxConquestsPerTurn: Number.POSITIVE_INFINITY,
      aiConquestEvery: 1,
      aiRetakeRest: 3,
      aiFirstConquestTurn: 1,
      aiCapitalDrive: 1,
      aiUsesPressure: true,
      aiBuildBias: 2.5,
      aiYeastEvery: 1,
    },
  } as Record<DifficultyId, DifficultyDefinition>,

  molds: {
    penicillium: {
      id: 'penicillium',
      name: 'Penicillium',
      role: 'Hunter',
      color: '#19e3c2',
      textColor: '#7afce8',
      contrastText: '#061714',
      abilityText: 'Bacteria attacks cost 2 Sugar (was 4). Conquests cost ×1.1.',
      startingTrait: null,
      hasFireWaker: false,
    },
    neurospora: {
      id: 'neurospora',
      name: 'Neurospora',
      role: 'Sprinter',
      color: '#ff6a1a',
      textColor: '#ff9a5c',
      contrastText: '#1a0902',
      abilityText: 'Fire Waker + Momentum (−10% per streak turn, max −20%). Conquered hexes never get Settling.',
      startingTrait: null,
      hasFireWaker: true,
    },
    fusarium: {
      id: 'fusarium',
      name: 'Fusarium',
      role: 'Specialist',
      color: '#e0349a',
      textColor: '#f78acb',
      contrastText: '#ffffff',
      abilityText: 'Same terrain as an adjacent hex: ×0.8 cost. Any other terrain: ×1.3.',
      startingTrait: null,
      hasFireWaker: false,
    },
    aspergillus: {
      id: 'aspergillus',
      name: 'Aspergillus',
      role: 'Bastion',
      color: '#f2b632',
      textColor: '#fbd16b',
      contrastText: '#191202',
      abilityText: 'Enemy pays ×1.2 to conquer your hexes. Claiming costs ×1.1.',
      startingTrait: null,
      hasFireWaker: false,
    },
    rhizopus: {
      id: 'rhizopus',
      name: 'Rhizopus',
      role: 'Sprawler',
      color: '#dfe7ee',
      textColor: '#edf3f8',
      contrastText: '#0c131d',
      abilityText: 'Claiming costs ×0.8. Enemy conquers your hexes at ×0.8 cost.',
      startingTrait: null,
      hasFireWaker: false,
    },
    cladosporium: {
      id: 'cladosporium',
      name: 'Cladosporium',
      role: 'Fortress',
      color: '#6f5cff',
      textColor: '#b0a6ff',
      contrastText: '#ffffff',
      abilityText: 'Hexes need 2 hits to fall (×0.55/hit; not Capital). Own conquests cost ×1.5.',
      startingTrait: null,
      hasFireWaker: false,
    },
  } as Record<MoldId, MoldDefinition>,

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
  swarmMaxHp: 2,
  brushDamage: 1,
  attackCost: 4,
  attackDamage: 1,
  swarmDestroyReward: 3,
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
  /** Bread Slice: one Morsel per mold at each of these distances from its Capital. */
  startMorselDistances: [3, 4] as readonly number[],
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
    yeastDryFill: '#bae6fd',
    yeastDryRing: '#38bdf8',
    yeastBiofilmFill: '#ccfbf1',
    yeastBiofilmRing: '#2dd4bf',
  },

  traits: {
    apical_growth: {
      id: 'apical_growth',
      tier: 1,
      path: 'fermentation',
      category: 'fermentation',
      name: 'Apical Growth',
      effectText:
        'Your pressure gets stronger: every 5 of your hexes 2 steps from a target give 2 support (instead of every 3 giving 1).',
      shortText: 'Stronger push from 2 away',
      detailLines: [
        'Hexes 2 steps away help you take a hex',
        '5 of them = 2 support (was 3 = 1)',
      ],
      fact: 'Real mold grows only from the tips of its threads.',
      icon: 'MoveUpRight',
      baseCost: 30,
      adaptTarget: 5,
      adaptConditionLabel: 'touch the enemy with 5 hexes',
    },
    hyphal_fusion: {
      id: 'hyphal_fusion',
      tier: 1,
      path: 'mycelium',
      category: 'mycelium',
      name: 'Hyphal Fusion',
      effectText:
        'New claims get more expensive slower (every 3 hexes instead of every 2).',
      shortText: 'New hexes stay cheap',
      detailLines: ['Claim price goes up every 3 hexes, not every 2'],
      fact: 'Threads of one mold fuse into a single network.',
      icon: 'Network',
      baseCost: 40,
      adaptTarget: 40,
      adaptConditionLabel: 'own 40 hexes',
    },
    invasive_hyphae: {
      id: 'invasive_hyphae',
      tier: 2,
      path: 'fermentation',
      category: 'fermentation',
      name: 'Invasive Hyphae',
      effectText: 'Conquer up to 3 hexes per turn, and conquests cost 25% less.',
      shortText: '3 conquests a turn',
      detailLines: ['Conquer up to 3 hexes per turn', 'Conquests cost 25% less'],
      fact: 'Some molds drive their threads straight into living tissue.',
      icon: 'ChevronsRight',
      baseCost: 130,
      adaptTarget: 4,
      adaptConditionLabel: 'conquer 4 hexes',
    },
    fairy_ring: {
      id: 'fairy_ring',
      tier: 2,
      path: 'fermentation',
      category: 'fermentation',
      name: 'Fairy Ring',
      effectText:
        'Your hexes 3 steps away also add pressure: every 4 of them give 1 support.',
      shortText: 'Push from 3 away',
      detailLines: [
        'Hexes 3 steps away help you take a hex',
        '4 of them = 1 support',
      ],
      fact: 'Mushroom rings in grass are one mold growing outward.',
      icon: 'CircleDot',
      baseCost: 110,
      adaptTarget: 30,
      adaptConditionLabel: 'own 30 hexes',
    },
    antibiotic_halo: {
      id: 'antibiotic_halo',
      tier: 1,
      path: 'chemistry',
      category: 'chemistry',
      name: 'Antibiotic Halo',
      effectText:
        'Your Brushes and Capital hit bacteria up to 2 hexes away.',
      shortText: 'Brushes reach 2 hexes',
      detailLines: ['Brushes and Capital hit bacteria 2 hexes away'],
      fact: 'Penicillium kills bacteria in a clear ring around it.',
      icon: 'Radar',
      baseCost: 25,
      adaptTarget: 1,
      adaptConditionLabel: 'destroy 1 nest',
    },
    melanin_wall: {
      id: 'melanin_wall',
      tier: 1,
      path: 'chemistry',
      category: 'chemistry',
      name: 'Melanin Wall',
      effectText:
        'The enemy needs 3 more neighbours than you to take your hexes.',
      shortText: 'Hard to take your hexes',
      detailLines: ['Enemy needs 3 more neighbours than you to take a hex'],
      fact: 'Black melanin armours mold cells, even against radiation.',
      icon: 'Shield',
      baseCost: 25,
      adaptTarget: 2,
      adaptConditionLabel: 'lose 2 hexes to conquest',
    },
    mycotoxin: {
      id: 'mycotoxin',
      tier: 2,
      path: 'chemistry',
      category: 'chemistry',
      name: 'Mycotoxin',
      effectText:
        'The enemy pays 50% more to conquer your hexes, enemy pressure against you is halved, and swarms that eat your hex take 1 damage.',
      shortText: 'Attacking you hurts',
      detailLines: [
        'Enemy pays +50% to conquer you',
        'Enemy push against you is halved',
        'Swarms that eat you take 1 damage',
      ],
      fact: "Aspergillus makes aflatoxin, one of nature's strongest poisons.",
      icon: 'Droplet',
      baseCost: 110,
      adaptTarget: 5,
      adaptConditionLabel: 'lose 5 hexes',
    },
    antibiotic_surge: {
      id: 'antibiotic_surge',
      tier: 2,
      path: 'chemistry',
      category: 'chemistry',
      name: 'Antibiotic Surge',
      effectText:
        'Your Brushes and Capital deal 2 damage to bacteria instead of 1.',
      shortText: 'Brushes hit ×2',
      detailLines: ['Brushes and Capital deal 2 damage to bacteria, not 1'],
      fact: 'Stressed molds make more antibiotics.',
      icon: 'Zap',
      baseCost: 100,
      adaptTarget: 3,
      adaptConditionLabel: 'destroy 3 nests',
    },
    dimorphic_switch: {
      id: 'dimorphic_switch',
      tier: 1,
      path: 'fermentation',
      category: 'fermentation',
      name: 'Dimorphic Switch',
      effectText:
        '+1 max yeast, your first yeast costs no upkeep, and your first Leech yeast on a hex gives −3 instead of −2.',
      shortText: '+1 yeast, cheaper',
      detailLines: [
        '+1 max yeast',
        'First yeast has no upkeep',
        'First Leech yeast on a hex gives −3, not −2',
      ],
      fact: 'Some fungi switch between thread form and yeast form.',
      icon: 'Egg',
      baseCost: 30,
      adaptTarget: 2,
      adaptConditionLabel: 'have 2 yeast alive',
    },
    osmotic_yeast: {
      id: 'osmotic_yeast',
      tier: 1,
      path: 'fermentation',
      category: 'fermentation',
      name: 'Osmotic Yeast',
      effectText:
        'Strong Leech: enemy hexes next to your Leech yeast produce a quarter instead of half.',
      shortText: 'Strong Leech (¼ yield)',
      detailLines: [
        'Strong Leech: enemy hexes next to your Leech yeast produce a quarter instead of half.',
      ],
      fact: 'Yeast full of sugar pulls water out of what it touches.',
      icon: 'DropletOff',
      baseCost: 30,
      adaptTarget: 3,
      adaptConditionLabel: 'touch the enemy with 3 hexes',
    },
    killer_yeast: {
      id: 'killer_yeast',
      tier: 2,
      path: 'fermentation',
      category: 'fermentation',
      name: 'Killer Yeast',
      effectText:
        'Up to 4 of your yeasts can stack on one hex, and your attacks on enemy yeast deal 2 damage.',
      shortText: 'Yeast stacks, hits ×2',
      detailLines: ['Up to 4 yeast on one hex', '2 damage to enemy yeast'],
      fact: 'Killer yeasts release toxins that kill other yeasts.',
      icon: 'Grid2x2',
      baseCost: 100,
      adaptTarget: 3,
      adaptConditionLabel: 'have 3 yeast alive',
    },
    ferment: {
      id: 'ferment',
      tier: 2,
      path: 'chemistry',
      category: 'chemistry',
      name: 'Ferment',
      effectText: 'Once per turn: turn 20 Sugar into 8 Spores.',
      shortText: 'Sugar into Spores',
      detailLines: ['Once a turn: 20 Sugar → 8 Spores'],
      fact: 'Fermentation turns sugar into alcohol and gas.',
      icon: 'Repeat',
      baseCost: 90,
      adaptTarget: 25,
      adaptConditionLabel: 'earn 25 Sugar/turn',
    },
    amylase_burst: {
      id: 'amylase_burst',
      tier: 1,
      path: 'digestion',
      category: 'digestion',
      name: 'Amylase Burst',
      effectText: '+1 Sugar per turn from each Crumb hex you own, up to +8.',
      shortText: '+1 Sugar per Crumb, max 8',
      detailLines: ['+1 Sugar a turn from each Crumb hex', 'Up to +8'],
      fact: 'Mold amylase breaks bread starch into sugar.',
      icon: 'Plus',
      baseCost: 25,
      adaptTarget: 12,
      adaptConditionLabel: 'own 12 Crumb',
    },
    osmotolerance: {
      id: 'osmotolerance',
      tier: 1,
      path: 'digestion',
      category: 'digestion',
      name: 'Osmotolerance',
      effectText:
        'You can claim Jam Sea (+2 Sugar each) and Salt Fields (+2 Spores each).',
      shortText: 'Eat Jam and Salt',
      detailLines: [
        'You can claim Jam Sea (+2 Sugar each)',
        'and Salt Fields (+2 Spores each)',
      ],
      fact: 'A few tough molds grow on jam and salted food.',
      icon: 'CupSoda',
      baseCost: 45,
      adaptTarget: 3,
      adaptConditionLabel: '3 hexes touch Jam Sea or Salt',
    },
    airborne_conidia: {
      id: 'airborne_conidia',
      tier: 1,
      path: 'mycelium',
      category: 'mycelium',
      name: 'Airborne Conidia',
      effectText:
        'You can claim free hexes 2 steps away, for +2 extra Sugar.',
      shortText: 'Jump 2 hexes',
      detailLines: ['Claim free hexes 2 steps away', '+2 extra Sugar each'],
      fact: 'Mold spores travel through the air.',
      icon: 'Wind',
      baseCost: 25,
      adaptTarget: 20,
      adaptConditionLabel: 'own 20 hexes',
    },
    citric_etch: {
      id: 'citric_etch',
      tier: 2,
      path: 'mycelium',
      category: 'mycelium',
      name: 'Citric Etch',
      effectText:
        'You can claim Crust for +2 extra Sugar. It turns into Crumb.',
      shortText: 'Eat the Crust',
      detailLines: [
        'You can claim Crust (+2 extra Sugar)',
        'It turns into Crumb',
      ],
      fact: "Aspergillus niger makes most of the world's citric acid.",
      icon: 'Pickaxe',
      baseCost: 130,
      adaptTarget: 4,
      adaptConditionLabel: '4 hexes touch Crust',
    },
    rhizomorph_cords: {
      id: 'rhizomorph_cords',
      tier: 1,
      path: 'chemistry',
      category: 'chemistry',
      name: 'Rhizomorph Cords',
      effectText: '+1 yield from every Pin Forest, Dew Tap and Spore Head.',
      shortText: '+1 per building',
      detailLines: ['+1 yield from every Pin Forest, Dew Tap and Spore Head'],
      fact: 'Honey fungus cords carry food for meters underground.',
      icon: 'Cable',
      baseCost: 110,
      adaptTarget: 10,
      adaptConditionLabel: 'own 10 districts',
    },
  } as Record<TraitId, TraitDefinition>,

  districts: {
    pin_forest: {
      id: 'pin_forest',
      name: 'Pin Forest',
      baseCost: 6,
      costStep: 4,
      baseYield: { sugar: 2, moisture: 0, spores: 0 },
      bonusTerrain: 'seed_hills',
      bonusYield: { sugar: 3, moisture: 0, spores: 0 },
      fightsBacteria: false,
    },
    dew_tap: {
      id: 'dew_tap',
      name: 'Dew Tap',
      baseCost: 6,
      costStep: 2,
      baseYield: { sugar: 0, moisture: 2, spores: 0 },
      bonusTerrain: 'marsh',
      bonusYield: { sugar: 0, moisture: 3, spores: 0 },
      fightsBacteria: false,
    },
    spore_head: {
      id: 'spore_head',
      name: 'Spore Head',
      baseCost: 10,
      costStep: 4,
      baseYield: { sugar: 0, moisture: 0, spores: 1 },
      bonusTerrain: 'butter_plains',
      bonusYield: { sugar: 0, moisture: 0, spores: 2 },
      fightsBacteria: false,
    },
    brush: {
      id: 'brush',
      name: 'Brush',
      baseCost: 8,
      costStep: 2,
      baseYield: { sugar: 0, moisture: 0, spores: 0 },
      bonusTerrain: null,
      bonusYield: null,
      fightsBacteria: true,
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

  enzymes: {
    lipase: {
      id: 'lipase',
      name: 'Lipase',
      terrain: 'butter_plains',
      color: '#f1dd7a',
      shortText: 'Eat Butter.',
      fact: 'Lipases break fat into food the mold can use.',
      cost: 10,
    },
    pectinase: {
      id: 'pectinase',
      name: 'Pectinase',
      terrain: 'jam_sea',
      color: '#c83760',
      shortText: 'Eat Jam, +2 Sugar each.',
      fact: 'Pectinase is how mold softens fruit.',
      cost: 10,
    },
    halotolerance: {
      id: 'halotolerance',
      name: 'Halotolerance',
      terrain: 'salt_field',
      color: '#cfe3ee',
      shortText: 'Grow on Salt, +2 Spores each.',
      fact: 'Some molds pump out salt to survive in it.',
      cost: 10,
    },
    amylase: {
      id: 'amylase',
      name: 'Amylase',
      terrain: 'flour_dunes',
      color: '#efe9dc',
      shortText: 'Flour gives +2 Sugar.',
      fact: 'Amylase turns starch into sugar.',
      cost: 10,
    },
  } as Record<EnzymeId, EnzymeDefinition>,

  mutations: {
    spread: {
      id: 'spread',
      traitPath: 'mycelium',
      name: 'Mycelial Mat',
      shortText: '−1 claim cost per level',
      effectPerLevel: 'Claiming an empty hex costs 1 less Sugar (min 1)',
      fact: 'Mycelium can cover a surface as one thick mat.',
      icon: 'Layers',
      color: '#34d399',
    },
    invade: {
      id: 'invade',
      traitPath: 'fermentation',
      name: 'Siege Hyphae',
      shortText: '+1 support near Capital',
      effectPerLevel:
        '+1 support when conquering the enemy Capital or a hex next to it',
      fact: "Some fungi push hyphae straight through a host's defenses.",
      icon: 'Swords',
      color: '#fb7185',
    },
    endure: {
      id: 'endure',
      traitPath: 'chemistry',
      name: 'Sporulation',
      shortText: '+2 Spores/turn per level',
      effectPerLevel: '+2 Spores per turn',
      fact: 'A mature colony releases millions of spores.',
      icon: 'Sprout',
      color: '#c084fc',
    },
  } as Record<MutationPath, MutationDefinition>,
} as const;

export const ENZYME_ORDER: readonly EnzymeId[] = [
  'lipase',
  'pectinase',
  'halotolerance',
  'amylase',
];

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

export const HEX_RING2_OFFSETS: readonly AxialCoord[] = [
  { q: 2, r: 0 },
  { q: 2, r: -1 },
  { q: 2, r: -2 },
  { q: 1, r: -2 },
  { q: 0, r: -2 },
  { q: -1, r: -1 },
  { q: -2, r: 0 },
  { q: -2, r: 1 },
  { q: -2, r: 2 },
  { q: -1, r: 2 },
  { q: 0, r: 2 },
  { q: 1, r: 1 },
];

export const HEX_RING3_OFFSETS: readonly AxialCoord[] = [
  { q: 3, r: 0 },
  { q: 3, r: -1 },
  { q: 3, r: -2 },
  { q: 3, r: -3 },
  { q: 2, r: -3 },
  { q: 1, r: -3 },
  { q: 0, r: -3 },
  { q: -1, r: -2 },
  { q: -2, r: -1 },
  { q: -3, r: 0 },
  { q: -3, r: 1 },
  { q: -3, r: 2 },
  { q: -3, r: 3 },
  { q: -2, r: 3 },
  { q: -1, r: 3 },
  { q: 0, r: 3 },
  { q: 1, r: 2 },
  { q: 2, r: 1 },
];

const HEX_KEY_SPAN = 32;
const hexKeyCache: (string | undefined)[] = [];

export function hexKey(q: number, r: number): string {
  if (q >= -HEX_KEY_SPAN && q < HEX_KEY_SPAN && r >= -HEX_KEY_SPAN && r < HEX_KEY_SPAN) {
    // Reusing the same string objects keeps map lookups fast on phones
    const i = (q + HEX_KEY_SPAN) * HEX_KEY_SPAN * 2 + r + HEX_KEY_SPAN;
    return (hexKeyCache[i] ??= `${q},${r}`);
  }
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

export function getEnzymeDefinition(enzyme: EnzymeId): EnzymeDefinition {
  return CONFIG.enzymes[enzyme];
}

export function getRequiredEnzymeForTerrain(
  terrain: TerrainType
): EnzymeId | null {
  if (terrain === 'butter_plains') return 'lipase';
  if (terrain === 'jam_sea') return 'pectinase';
  if (terrain === 'salt_field') return 'halotolerance';
  return null;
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

export function getColonyEnzymes(
  state: Pick<GameState, 'enzymes' | 'rival'>,
  colony: ColonyId
): readonly EnzymeId[] {
  return (colony === 'player' ? state.enzymes : state.rival.enzymes) ?? [];
}

export function hasColonyEnzyme(
  state: Pick<GameState, 'enzymes' | 'rival'>,
  colony: ColonyId,
  enzyme: EnzymeId
): boolean {
  return getColonyEnzymes(state, colony).includes(enzyme);
}

export function getEnzymesBoughtThisTurn(
  state: Pick<GameState, 'enzymesBoughtThisTurn' | 'rival'>,
  colony: ColonyId
): number {
  return (
    (colony === 'player'
      ? state.enzymesBoughtThisTurn
      : state.rival.enzymesBoughtThisTurn) ?? 0
  );
}

export function getMutationDefinition(path: MutationPath): MutationDefinition {
  return CONFIG.mutations[path];
}

export function traitPathToMutationPath(path: TraitPath): MutationPath | null {
  if (path === 'mycelium') return 'spread';
  if (path === 'fermentation') return 'invade';
  if (path === 'chemistry') return 'endure';
  return null;
}

export function mutationPathToTraitPath(path: MutationPath): WinTraitPath {
  if (path === 'spread') return 'mycelium';
  if (path === 'invade') return 'fermentation';
  return 'chemistry';
}

export function getColonyMutations(
  state: Pick<GameState, 'mutations' | 'rival'>,
  colony: ColonyId
): ColonyMutations {
  const raw = colony === 'player' ? state.mutations : state.rival.mutations;
  return {
    spread: raw?.spread ?? 0,
    invade: raw?.invade ?? 0,
    endure: raw?.endure ?? 0,
  };
}

export function getMutationLevel(
  state: Pick<GameState, 'mutations' | 'rival'>,
  colony: ColonyId,
  path: MutationPath
): number {
  return getColonyMutations(state, colony)[path];
}

export function getMutationsBoughtThisTurn(
  state: Pick<GameState, 'mutationsBoughtThisTurn' | 'rival'>,
  colony: ColonyId
): number {
  return (
    (colony === 'player'
      ? state.mutationsBoughtThisTurn
      : state.rival.mutationsBoughtThisTurn) ?? 0
  );
}

/** Core items owned: enzymes plus Amylase Burst. */
export function countColonyCoreItems(
  state: Pick<GameState, 'playerTraits' | 'enzymes' | 'rival'>,
  colony: ColonyId
): number {
  return (
    getColonyEnzymes(state, colony).length +
    (hasColonyTrait(state, colony, 'amylase_burst') ? 1 : 0)
  );
}

/** Spores for this colony's next enzyme. */
export function getEnzymeCost(
  state: Pick<GameState, 'playerTraits' | 'enzymes' | 'rival'>,
  colony: ColonyId
): number {
  return (
    CONFIG.enzymeCost +
    countColonyCoreItems(state, colony) * CONFIG.enzymeCostStep
  );
}

/** Price added to every path trait because of the path traits already owned. */
export function getTraitCostSurcharge(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId,
  trait: TraitId
): number {
  if (CONFIG.traits[trait].path === 'digestion') return 0;
  let owned = 0;
  for (const t of getColonyTraits(state, colony)) {
    if (CONFIG.traits[t]?.path !== 'digestion') owned++;
  }
  return owned * CONFIG.traitCostStep;
}

export function getMutationCost(levelOwned: number): number {
  return CONFIG.mutationBaseCost + levelOwned * CONFIG.mutationStepCost;
}

export function hasColonyCoreUnlocked(
  state: Pick<GameState, 'playerTraits' | 'enzymes' | 'rival'>,
  colony: ColonyId
): boolean {
  return (
    hasColonyTrait(state, colony, 'amylase_burst') ||
    getColonyEnzymes(state, colony).length > 0
  );
}

export function isTraitRemovedFromTree(trait: TraitId): boolean {
  return REMOVED_TRAITS.includes(trait);
}

export function countPathTier1TraitsOwned(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId,
  path: TraitPath
): number {
  const traits = getColonyTraits(state, colony);
  const activeTier1 = TRAIT_PATHS[path].tier1;
  let count = 0;
  for (const t of traits) {
    if (activeTier1.includes(t)) {
      count++;
    }
  }
  return count;
}

export function isPathTier2Unlocked(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId,
  path: TraitPath
): boolean {
  if (path === 'digestion') return false;
  return countPathTier1TraitsOwned(state, colony, path) >= CONFIG.tier2UnlockPerPath;
}

export function isMutationUnlocked(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId,
  path: MutationPath
): boolean {
  return isPathTier2Unlocked(state, colony, mutationPathToTraitPath(path));
}

export function getOppositeTier2Trait(trait: TraitId): TraitId | null {
  const def = CONFIG.traits[trait];
  if (def.tier !== 2) return null;
  const pathTier2 = TRAIT_PATHS[def.path].tier2;
  for (const candidate of pathTier2) {
    if (candidate !== trait) return candidate;
  }
  return null;
}

export function getLockedByTier2Trait(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId,
  trait: TraitId
): TraitId | null {
  const def = CONFIG.traits[trait];
  if (def.tier !== 2) return null;
  if (hasColonyTrait(state, colony, trait)) return null;
  const pathTier2 = TRAIT_PATHS[def.path].tier2;
  const traits = getColonyTraits(state, colony);
  for (const owned of traits) {
    if (owned !== trait && pathTier2.includes(owned)) {
      return owned;
    }
  }
  return null;
}

export function getColonyPathsOwned(
  traits: readonly TraitId[]
): Record<TraitPath, TraitId[]> {
  const result: Record<TraitPath, TraitId[]> = {
    mycelium: [],
    chemistry: [],
    fermentation: [],
    digestion: [],
  };
  for (const t of traits) {
    const def = CONFIG.traits[t];
    if (def) {
      result[def.path].push(t);
    }
  }
  return result;
}

export function countTier1TraitsOwned(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId,
  path?: TraitPath
): number {
  if (path) {
    return countPathTier1TraitsOwned(state, colony, path);
  }
  let count = 0;
  for (const t of getColonyTraits(state, colony)) {
    if (CONFIG.traits[t]?.tier === 1) count++;
  }
  return count;
}

export function isTier2Unlocked(
  state: Pick<GameState, 'playerTraits' | 'rival'>,
  colony: ColonyId,
  path?: TraitPath
): boolean {
  if (path) {
    return isPathTier2Unlocked(state, colony, path);
  }
  return TRAIT_PATH_ORDER.some((p) => isPathTier2Unlocked(state, colony, p));
}

export function isHabitableTerrain(terrain: TerrainType): boolean {
  return CONFIG.terrains[terrain].habitable;
}

export function isHabitableForColony(
  colony: ColonyId,
  terrain: TerrainType,
  traits: readonly TraitId[] = [],
  mold: MoldId = defaultMoldForColony(colony),
  enzymes: readonly EnzymeId[] = []
): boolean {
  if (hasFireWaker(mold) && terrain === 'burnt_lands') {
    return true;
  }
  if (terrain === 'butter_plains') {
    return enzymes.includes('lipase');
  }
  if (terrain === 'jam_sea') {
    return traits.includes('osmotolerance') || enzymes.includes('pectinase');
  }
  if (terrain === 'salt_field') {
    return traits.includes('osmotolerance') || enzymes.includes('halotolerance');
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
  mold: MoldId = defaultMoldForColony(colony),
  enzymes: readonly EnzymeId[] = []
): ResourceYield {
  if (hasFireWaker(mold) && terrain === 'burnt_lands') {
    return CONFIG.rivalBurntLandsYield;
  }
  if (
    terrain === 'jam_sea' &&
    (traits.includes('osmotolerance') || enzymes.includes('pectinase'))
  ) {
    return CONFIG.glycerolJamSeaYield;
  }
  if (
    terrain === 'salt_field' &&
    (traits.includes('osmotolerance') || enzymes.includes('halotolerance'))
  ) {
    return CONFIG.saltPumpSaltFieldYield;
  }
  if (terrain === 'flour_dunes' && enzymes.includes('amylase')) {
    return CONFIG.amylaseFlourDunesYield;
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

const hexCountCache = new WeakMap<
  Map<string, HexTile>,
  Record<ColonyId, number>
>();

/**
 * Hex counts of a finished GameState (its hex map is never changed in place), counted once.
 * Never call this on a map that is still being edited.
 */
function getStateHexCounts(
  state: Pick<GameState, 'hexes'>
): Record<ColonyId, number> {
  let counts = hexCountCache.get(state.hexes);
  if (!counts) {
    counts = { player: 0, rival: 0 };
    for (const hex of state.hexes.values()) {
      if (hex.owner !== null) counts[hex.owner] += 1;
    }
    hexCountCache.set(state.hexes, counts);
  }
  return counts;
}

function isStateColonyOverextended(
  state: Pick<GameState, 'hexes'>,
  colony: ColonyId
): boolean {
  const counts = getStateHexCounts(state);
  const enemy: ColonyId = colony === 'player' ? 'rival' : 'player';
  return counts[colony] - counts[enemy] >= CONFIG.overextendGap;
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

export function countColonyHexesTouchingEnemy(
  hexes: Map<string, HexTile>,
  colony: ColonyId
): number {
  const enemy: ColonyId = colony === 'player' ? 'rival' : 'player';
  let count = 0;
  for (const hex of hexes.values()) {
    if (hex.owner !== colony) continue;
    for (const dir of HEX_DIRECTIONS) {
      const nb = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (nb && nb.owner === enemy) {
        count++;
        break;
      }
    }
  }
  return count;
}

export function getColonyScoreBreakdown(
  state: Pick<GameState, 'hexes' | 'resources' | 'sporesSpent' | 'rival'>,
  colony: ColonyId
): ColonyScoreBreakdown {
  // Evolving never costs Score: spent Spores stay counted
  const spores =
    colony === 'player'
      ? state.resources.spores + (state.sporesSpent ?? 0)
      : state.rival.resources.spores + (state.rival.sporesSpent ?? 0);
  const hexes = countColonyHexes(state.hexes, colony);
  const land = hexes * CONFIG.landScorePerHex;
  return {
    spores,
    hexes,
    land,
    total: spores + land,
  };
}

export function countColonyHexesTouchingAnyTerrain(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  terrains: readonly TerrainType[]
): number {
  let count = 0;
  for (const hex of hexes.values()) {
    if (hex.owner !== colony) continue;
    let touches = false;
    for (const dir of HEX_DIRECTIONS) {
      const neighbor = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (neighbor && terrains.includes(neighbor.terrain)) {
        touches = true;
        break;
      }
    }
    if (touches) count++;
  }
  return count;
}

export function getTraitAdaptationProgress(
  state: GameState,
  colony: ColonyId,
  trait: TraitId
): number {
  switch (trait) {
    case 'apical_growth':
      return countColonyHexesTouchingEnemy(state.hexes, colony);
    case 'hyphal_fusion':
      return countColonyHexes(state.hexes, colony);
    case 'invasive_hyphae':
      return colony === 'player'
        ? state.playerHexesConquered
        : state.rival.hexesConquered;
    case 'fairy_ring':
      return countColonyHexes(state.hexes, colony);
    case 'antibiotic_halo':
      return colony === 'player'
        ? state.nestsDestroyed
        : state.rival.nestsDestroyed;
    case 'melanin_wall':
      return colony === 'player'
        ? state.playerHexesLostToConquest
        : state.rival.hexesLostToConquest;
    case 'mycotoxin':
      return colony === 'player'
        ? state.playerHexesLostTotal
        : state.rival.hexesLostTotal;
    case 'antibiotic_surge':
      return colony === 'player'
        ? state.nestsDestroyed
        : state.rival.nestsDestroyed;
    case 'dimorphic_switch':
      return countColonyYeastCells(state.yeastCells, colony);
    case 'osmotic_yeast':
      return countColonyHexesTouchingEnemy(state.hexes, colony);
    case 'killer_yeast':
      return countColonyYeastCells(state.yeastCells, colony);
    case 'ferment': {
      const enemy: ColonyId = colony === 'player' ? 'rival' : 'player';
      const income = calculateTurnIncomeForColony(
        state.hexes,
        colony,
        getColonyTraits(state, colony),
        getColonyMold(state, colony),
        state.yeastCells,
        getColonyEnzymes(state, colony),
        getColonyMutations(state, colony),
        getColonyTraits(state, enemy)
      );
      return income.sugar;
    }
    case 'amylase_burst':
      return countColonyTerrainHexes(state.hexes, colony, 'crumb');
    case 'osmotolerance':
      return countColonyHexesTouchingAnyTerrain(state.hexes, colony, [
        'jam_sea',
        'salt_field',
      ]);
    case 'airborne_conidia':
      return countColonyHexes(state.hexes, colony);
    case 'citric_etch':
      return countColonyHexesTouchingTerrain(state.hexes, colony, 'crust');
    case 'rhizomorph_cords':
      return countColonyDistricts(state.hexes, colony);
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
  const fullCost =
    CONFIG.traits[trait].baseCost + getTraitCostSurcharge(state, colony, trait);
  if (isTraitHalfPrice(state, colony, trait)) {
    return Math.ceil(fullCost / CONFIG.traitHalfPriceDivisor);
  }
  return fullCost;
}

export function getTraitStatusInfo(
  state: GameState,
  colony: ColonyId,
  trait: TraitId
): TraitStatusInfo {
  const def = CONFIG.traits[trait];
  const owned = hasColonyTrait(state, colony, trait);
  const removed = isTraitRemovedFromTree(trait);
  const pathTier1Owned = countPathTier1TraitsOwned(state, colony, def.path);
  const needsCore =
    !owned &&
    def.tier === 1 &&
    def.path !== 'digestion' &&
    !hasColonyCoreUnlocked(state, colony);
  const lockedByTrait =
    def.tier === 2 && !owned ? getLockedByTier2Trait(state, colony, trait) : null;
  const needsTier1 =
    def.tier === 2 &&
    !owned &&
    !lockedByTrait &&
    pathTier1Owned < CONFIG.tier2UnlockPerPath;
  const lockedReason: TraitLockReason = needsCore
    ? 'need_core'
    : lockedByTrait
      ? 'chose_other'
      : needsTier1
        ? 'need_tier1'
        : null;
  const locked = removed || lockedReason !== null;
  const progress = getTraitAdaptationProgress(state, colony, trait);
  const halfPrice = progress >= def.adaptTarget;
  const fullCost = def.baseCost + getTraitCostSurcharge(state, colony, trait);
  const currentCost = halfPrice
    ? Math.ceil(fullCost / CONFIG.traitHalfPriceDivisor)
    : fullCost;
  const spores =
    colony === 'player' ? state.resources.spores : state.rival.resources.spores;
  return {
    id: trait,
    path: def.path,
    tier: def.tier,
    owned,
    locked,
    lockedReason,
    lockedByTrait,
    tier1OwnedCount: Math.min(CONFIG.tier2UnlockPerPath, pathTier1Owned),
    unlockTarget: CONFIG.tier2UnlockPerPath,
    baseCost: fullCost,
    currentCost,
    isHalfPrice: halfPrice,
    progress,
    target: def.adaptTarget,
    affordable:
      !owned && !removed && !locked && !state.isGameOver && spores >= currentCost,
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
  for (const mutPath of MUTATION_PATH_ORDER) {
    if (canBuyMutationForColony(state, colony, mutPath)) {
      return true;
    }
  }
  return false;
}

export function getHabitableControlSummary(
  hexes: Map<string, HexTile>,
  _mapType: MapTypeId = 'bread_slice'
): HabitableControlSummary {
  let totalHabitable = 0;
  let playerHabitable = 0;
  let rivalHabitable = 0;

  for (const hex of hexes.values()) {
    // Crust hexes etched into Crumb via Citric Etch never count for Domination.
    // Counter (bridge) hexes never count for Domination.
    if (hex.etchedFromCrust) continue;
    // Everything else counts on every map, also Burnt Lands, Jam and Salt:
    // the land you hold is the same number in the territory race and in the Score.
    if (hex.terrain === 'crust' || hex.terrain === 'counter') continue;
    totalHabitable++;
    if (hex.owner === 'player') playerHabitable++;
    else if (hex.owner === 'rival') rivalHabitable++;
  }

  return { totalHabitable, playerHabitable, rivalHabitable };
}

/** Share of the land that wins. The tiny tutorial dish asks for more, so its Capital falls first. */
export function getDominationFraction(
  mapType: MapTypeId,
  totalHabitable: number
): number {
  return totalHabitable < 80 ? 0.7 : CONFIG.maps[mapType].dominationFraction;
}

export function checkDominationWinner(
  hexes: Map<string, HexTile>,
  mapType: MapTypeId = 'bread_slice'
): ColonyId | null {
  const { totalHabitable, playerHabitable, rivalHabitable } =
    getHabitableControlSummary(hexes, mapType);
  if (totalHabitable === 0) return null;
  const mapDef = CONFIG.maps[mapType];
  const threshold = totalHabitable * getDominationFraction(mapType, totalHabitable);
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
  const def = CONFIG.districts[district];
  return def.baseCost + districtsBuiltCount[district] * def.costStep;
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

/** True when this building touches another building of the same kind with the same owner. */
export function isHubDistrict(
  hexes: Map<string, HexTile>,
  hex: Pick<HexTile, 'q' | 'r' | 'owner'>,
  district: DistrictType | null
): boolean {
  if (!district || hex.owner === null || CONFIG.districts[district].fightsBacteria) {
    return false;
  }
  for (const dir of HEX_DIRECTIONS) {
    const nb = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
    if (nb && nb.owner === hex.owner && nb.district === district) return true;
  }
  return false;
}

/** What a building gives on this exact hex, hub bonus included. */
export function getDistrictYieldOnHex(
  hexes: Map<string, HexTile>,
  hex: Pick<HexTile, 'q' | 'r' | 'owner' | 'terrain'>,
  district: DistrictType,
  traits: readonly TraitId[] = []
): ResourceYield {
  const base = getDistrictYield(district, hex.terrain, traits);
  if (!isHubDistrict(hexes, hex, district)) return base;
  const bonus = CONFIG.hubBonus;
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
    ? Math.ceil(adjusted * CONFIG.droughtCostMultiplier)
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

export const DEFAULT_MOMENTUM: MomentumState = {
  streak: 0,
  lastTurn: -9,
};

export function getColonyMomentum(
  state: Pick<GameState, 'momentum'>,
  colony: ColonyId
): MomentumState {
  return state.momentum?.[colony] ?? DEFAULT_MOMENTUM;
}

export function getNeurosporaMomentumSteps(
  state: Pick<GameState, 'turn' | 'momentum' | 'playerMold' | 'rival'>,
  colony: ColonyId
): number {
  if (getColonyMold(state, colony) !== 'neurospora') return 0;
  const mom = getColonyMomentum(state, colony);
  let k = 0;
  if (mom.lastTurn === state.turn - 1) {
    k = mom.streak;
  } else if (mom.lastTurn === state.turn) {
    k = Math.max(0, mom.streak - 1);
  }
  return Math.min(CONFIG.identity.neurosporaMomentumMaxSteps, Math.max(0, k));
}

export function getNeurosporaMomentumDiscount(
  state: Pick<GameState, 'turn' | 'momentum' | 'playerMold' | 'rival'>,
  colony: ColonyId
): number {
  const steps = getNeurosporaMomentumSteps(state, colony);
  return steps * CONFIG.identity.neurosporaMomentumStep;
}

export function hasAdjacentSameTerrain(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  hex: HexTile
): boolean {
  for (const dir of HEX_DIRECTIONS) {
    const nb = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
    if (nb && nb.owner === colony && nb.terrain === hex.terrain) {
      return true;
    }
  }
  return false;
}

export function isHexDamagedBy(
  state: Pick<GameState, 'turn'>,
  hex: HexTile,
  attacker: ColonyId
): boolean {
  if (!hex.damagedBy || hex.damagedBy !== attacker || hex.damagedTurn == null) {
    return false;
  }
  return (
    state.turn >= hex.damagedTurn &&
    state.turn <= hex.damagedTurn + CONFIG.identity.cladosporiumDamageDurationTurns
  );
}

export function getMoldClaimMultiplier(
  state: GameState,
  colony: ColonyId,
  hex: HexTile
): number {
  const mold = getColonyMold(state, colony);
  if (mold === 'rhizopus') return CONFIG.identity.rhizopusClaimMult;
  if (mold === 'aspergillus') return CONFIG.identity.aspergillusClaimMult;
  if (mold === 'fusarium') {
    return hasAdjacentSameTerrain(state.hexes, colony, hex)
      ? CONFIG.identity.fusariumSameTerrainMult
      : CONFIG.identity.fusariumOtherTerrainMult;
  }
  return 1;
}

export function getMoldConquestMultiplier(
  state: GameState,
  attacker: ColonyId,
  hex: HexTile
): number {
  const defender: ColonyId = attacker === 'player' ? 'rival' : 'player';
  const attackerMold = getColonyMold(state, attacker);
  const defenderMold = getColonyMold(state, defender);

  let mult = 1;

  // Attacker identity modifiers
  if (attackerMold === 'penicillium') {
    mult *= CONFIG.identity.penicilliumConquestMult;
  } else if (attackerMold === 'cladosporium') {
    mult *= CONFIG.identity.cladosporiumAttackConquestMult;
  } else if (attackerMold === 'fusarium') {
    mult *= hasAdjacentSameTerrain(state.hexes, attacker, hex)
      ? CONFIG.identity.fusariumSameTerrainMult
      : CONFIG.identity.fusariumOtherTerrainMult;
  } else if (attackerMold === 'neurospora') {
    mult *= 1 - getNeurosporaMomentumDiscount(state, attacker);
  }

  // Defender identity modifiers
  if (defenderMold === 'rhizopus') {
    mult *= CONFIG.identity.rhizopusDefendConquestMult;
  } else if (defenderMold === 'aspergillus') {
    mult *= CONFIG.identity.aspergillusDefendConquestMult;
  } else if (defenderMold === 'cladosporium' && !hex.isCapital) {
    mult *= CONFIG.identity.cladosporiumHitConquestMult;
  }

  return mult;
}

export function getClaimCostForHex(
  state: GameState,
  colony: ColonyId,
  key: string
): number | null {
  const hex = state.hexes.get(key);
  if (!hex) return null;
  const ownedCount = getStateHexCounts(state)[colony];
  const isDrought = colony === 'player' ? state.isDrought : state.rival.isDrought;
  const traits = getColonyTraits(state, colony);
  const mold = getColonyMold(state, colony);
  const adjacent = isAdjacentToColony(state.hexes, hex, colony);
  const isAirborneDist2 =
    !adjacent &&
    traits.includes('airborne_conidia') &&
    isColonyWithinDistance(state.hexes, hex, colony, CONFIG.airborneClaimRange);

  const baseCost = getClaimCostForColony(
    colony,
    hex.terrain,
    ownedCount,
    isDrought,
    isAirborneDist2,
    traits,
    mold
  );
  const identityMult = getMoldClaimMultiplier(state, colony, hex);
  const matDiscount =
    getMutationLevel(state, colony, 'spread') * CONFIG.matClaimDiscount;
  return Math.max(1, Math.round(baseCost * identityMult) - matDiscount);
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

export function getHexWornLevel(
  hex: Pick<HexTile, 'flipTurns'>,
  currentTurn: number
): number {
  const flips = hex.flipTurns;
  if (!flips || flips.length === 0) return 0;
  let n = 0;
  let prev = currentTurn;
  for (let i = flips.length - 1; i >= 0; i--) {
    const t = flips[i];
    if (t > currentTurn) continue;
    if (prev - t <= CONFIG.wornHexWindow) {
      n += 1;
      prev = t;
    } else {
      break;
    }
  }
  return n;
}

export function getHexWornMultiplier(wornLevel: number): number {
  return 1 + CONFIG.wornHexStep * Math.max(0, wornLevel);
}

export function formatWornMultiplier(mult: number): string {
  return Number.isInteger(mult) ? String(mult) : mult.toFixed(1);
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
  const scaledOwnedCount = Math.floor(ownedHexCount * CONFIG.conquestGrowthFactor);
  const claimCost = getClaimCostForColony(
    colony,
    terrain,
    scaledOwnedCount,
    isDrought,
    false,
    attackerTraits,
    attackerMold
  );
  const multiplier = getConquestMultiplier(attackerTraits, defenderTraits);
  return Math.ceil(claimCost * multiplier);
}

export function isHexExemptFromWorn(
  state: Pick<GameState, 'playerCapitalCoord' | 'rival'>,
  hex: AxialCoord
): boolean {
  return (
    hexDistance(hex, state.playerCapitalCoord) <= 2 ||
    hexDistance(hex, state.rival.capitalCoord) <= 2
  );
}

export function getConquestCostForHex(
  state: GameState,
  attacker: ColonyId,
  key: string
): number {
  const hex = state.hexes.get(key);
  if (!hex) return 0;
  const defender: ColonyId = attacker === 'player' ? 'rival' : 'player';
  const ownedCount = getStateHexCounts(state)[attacker];
  const isDrought =
    attacker === 'player' ? state.isDrought : state.rival.isDrought;
  const attackerTraits = getColonyTraits(state, attacker);
  const defenderTraits = getColonyTraits(state, defender);
  const attackerMold = getColonyMold(state, attacker);
  const baseCost = getConquestCostForColony(
    attacker,
    hex.terrain,
    ownedCount,
    isDrought,
    attackerTraits,
    defenderTraits,
    attackerMold
  );
  const identityMult = getMoldConquestMultiplier(state, attacker, hex);
  const effectiveWornLevel = isHexExemptFromWorn(state, hex)
    ? 0
    : getHexWornLevel(hex, state.turn);
  const wornMult = getHexWornMultiplier(effectiveWornLevel);
  const usedThisTurn =
    attacker === 'player'
      ? state.playerConquestsThisTurn
      : state.rival.conquestsThisTurn;
  const extraMult = Math.pow(CONFIG.extraConquestCostMultiplier, usedThisTurn);
  const capitalMult =
    hex.isCapital && state.hexes.size >= 120 ? CONFIG.capitalConquestCostMult : 1;
  return Math.max(1, Math.round(
    capitalMult * baseCost * identityMult * wornMult * extraMult));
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

export function isColonyOverextended(
  hexes: Map<string, HexTile>,
  colony: ColonyId
): boolean {
  const ownCount = countColonyHexes(hexes, colony);
  const enemy: ColonyId = colony === 'player' ? 'rival' : 'player';
  const enemyCount = countColonyHexes(hexes, enemy);
  return ownCount - enemyCount >= CONFIG.overextendGap;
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

export function countColonyYeastCellsByStrain(
  yeastCells: readonly YeastCell[],
  colony: ColonyId
): { leech: number; dry: number; biofilm: number } {
  let leech = 0;
  let dry = 0;
  let biofilm = 0;
  for (const cell of yeastCells) {
    if (cell.owner !== colony) continue;
    if (cell.strain === 'dry') dry++;
    else if (cell.strain === 'biofilm') biofilm++;
    else leech++;
  }
  return { leech, dry, biofilm };
}

export function getMaxYeastAlive(
  traits: readonly TraitId[] = []
): number {
  return (
    CONFIG.yeastMaxAlive +
    (traits.includes('dimorphic_switch') ? CONFIG.dimorphicMaxYeastBonus : 0)
  );
}

export function getYeastMaxStack(
  traits: readonly TraitId[] = []
): number {
  return traits.includes('killer_yeast')
    ? CONFIG.killerYeastMaxStack
    : CONFIG.yeastMaxStack;
}

export function getBacteriaAttackCost(mold: MoldId): number {
  return mold === 'penicillium'
    ? CONFIG.penicillinBacteriaAttackCost
    : CONFIG.attackCost;
}

export function getBacteriaAttackCostForColony(
  state: GameState,
  colony: ColonyId
): number {
  const mold = colony === 'player' ? state.playerMold : state.rival.mold;
  return getBacteriaAttackCost(mold);
}

export function getYeastAttackCost(): number {
  return CONFIG.yeastKillCost;
}

export function getYeastAttackDamage(
  traits: readonly TraitId[] = []
): number {
  return traits.includes('killer_yeast')
    ? CONFIG.killerYeastAttackDamage
    : CONFIG.attackDamage;
}

/** Moisture this colony pays per turn for its living yeast (first one free with Dimorphic Switch). */
export function getColonyYeastUpkeep(
  yeastCells: readonly YeastCell[],
  colony: ColonyId,
  traits: readonly TraitId[] = []
): number {
  const count = countColonyYeastCells(yeastCells, colony);
  const freeCount = traits.includes('dimorphic_switch') ? 1 : 0;
  return Math.max(0, count - freeCount) * CONFIG.yeastUpkeepCost;
}

export function getYeastMaxLifespan(strain: YeastStrain): number {
  return strain === 'biofilm'
    ? CONFIG.yeastBiofilmLifespan
    : CONFIG.yeastLeechLifespan;
}

/** An enemy Biofilm on or next to a Leech switches that Leech off. */
export function isYeastBlocked(
  yeastCells: readonly YeastCell[],
  cell: YeastCell
): boolean {
  if (cell.strain !== 'leech') return false;
  for (const other of yeastCells) {
    if (other.owner === cell.owner) continue;
    if (other.strain !== 'biofilm') continue;
    if (hexDistance(cell, other) <= 1) {
      return true;
    }
  }
  return false;
}

export function hasLivingBiofilmOnHex(
  yeastCells: readonly YeastCell[],
  owner: ColonyId,
  key: string
): boolean {
  return yeastCells.some(
    (c) => c.key === key && c.owner === owner && c.strain === 'biofilm'
  );
}

export function isYeastReachableByColony(
  hexes: Map<string, HexTile>,
  cell: Pick<YeastCell, 'q' | 'r' | 'key'>,
  colony: ColonyId
): boolean {
  const standing = hexes.get(cell.key);
  if (standing && standing.owner === colony) return true;
  return isAdjacentToColony(hexes, cell, colony);
}

export function countAdjacentColonyYeastByStrain(
  yeastCells: readonly YeastCell[],
  colony: ColonyId,
  coord: AxialCoord,
  strain: YeastStrain
): number {
  let count = 0;
  for (const cell of yeastCells) {
    const cellStrain: YeastStrain =
      cell.strain === 'dry'
        ? 'dry'
        : cell.strain === 'biofilm'
          ? 'biofilm'
          : 'leech';
    if (cell.owner !== colony || cellStrain !== strain) continue;
    if (cellStrain === 'leech' && isYeastBlocked(yeastCells, cell)) continue;
    if (hexDistance(cell, coord) <= 1) {
      count++;
    }
  }
  return count;
}

export function getLeechYeastBonus(
  leechCount: number,
  attackerTraits: readonly TraitId[] = []
): number {
  const maxStack = getYeastMaxStack(attackerTraits);
  const capped = Math.min(maxStack, Math.max(0, leechCount));
  if (capped <= 0) return 0;
  const firstBonus = attackerTraits.includes('dimorphic_switch')
    ? CONFIG.dimorphicLeechFirstBonus
    : CONFIG.yeastLeechDiscount;
  return firstBonus + (capped - 1) * CONFIG.yeastLeechExtraDiscount;
}

export function hasAdjacentColonyLeech(
  yeastCells: readonly YeastCell[],
  colony: ColonyId,
  coord: AxialCoord
): boolean {
  return countAdjacentColonyYeastByStrain(yeastCells, colony, coord, 'leech') > 0;
}

export function isHexLeechedByEnemy(
  yeastCells: readonly YeastCell[],
  owner: ColonyId,
  coord: AxialCoord
): boolean {
  const enemy: ColonyId = owner === 'player' ? 'rival' : 'player';
  return hasAdjacentColonyLeech(yeastCells, enemy, coord);
}

export function getEnemyLeechStackCount(
  yeastCells: readonly YeastCell[],
  victimColony: ColonyId,
  coord: AxialCoord,
  enemyTraits: readonly TraitId[] = []
): number {
  const enemy: ColonyId = victimColony === 'player' ? 'rival' : 'player';
  return Math.min(
    getYeastMaxStack(enemyTraits),
    countAdjacentColonyYeastByStrain(yeastCells, enemy, coord, 'leech')
  );
}

/** @deprecated Dry yeast no longer exists; always 0. */
export function getEnemyDryStackCount(
  _yeastCells: readonly YeastCell[],
  _victimColony: ColonyId,
  _coord: AxialCoord,
  _enemyTraits: readonly TraitId[] = []
): number {
  return 0;
}

/** @deprecated Dry yeast no longer exists; always 0. */
export function getTotalDryMoistureDrainForColony(
  _hexes: Map<string, HexTile>,
  _yeastCells: readonly YeastCell[],
  _victimColony: ColonyId,
  _enemyTraits: readonly TraitId[] = []
): number {
  return 0;
}

export function getAttackerPressure(
  hexes: Map<string, HexTile>,
  attacker: ColonyId,
  targetHex: HexTile,
  difficulty: DifficultyId = 'hard',
  attackerTraits: readonly TraitId[] = [],
  defenderTraits: readonly TraitId[] = []
): AttackerPressureInfo {
  if (targetHex.isCapital) {
    return {
      thirds: 0,
      ring3Count: 0,
      rawPressure: 0,
      pressure: 0,
      halvedByMycotoxin: false,
      sourceKeys: [],
      ring3SourceKeys: [],
    };
  }
  if (attacker === 'rival' && !CONFIG.difficulties[difficulty].aiUsesPressure) {
    return {
      thirds: 0,
      ring3Count: 0,
      rawPressure: 0,
      pressure: 0,
      halvedByMycotoxin: false,
      sourceKeys: [],
      ring3SourceKeys: [],
    };
  }
  let thirds = 0;
  const sourceKeys: string[] = [];
  for (const offset of HEX_RING2_OFFSETS) {
    const nb = hexes.get(hexKey(targetHex.q + offset.q, targetHex.r + offset.r));
    if (!nb || nb.owner !== attacker) continue;
    thirds += nb.district !== null ? 2 : 1;
    sourceKeys.push(nb.key);
  }
  const hasApical = attackerTraits.includes('apical_growth');
  const dist2Pressure = hasApical
    ? Math.floor(
        (thirds * CONFIG.apicalGrowthPressureNum) /
          CONFIG.apicalGrowthPressureDen
      )
    : Math.floor(thirds / 3);

  let ring3Count = 0;
  const ring3SourceKeys: string[] = [];
  if (attackerTraits.includes('fairy_ring')) {
    for (const offset of HEX_RING3_OFFSETS) {
      const nb = hexes.get(
        hexKey(targetHex.q + offset.q, targetHex.r + offset.r)
      );
      if (!nb || nb.owner !== attacker) continue;
      ring3Count += 1;
      ring3SourceKeys.push(nb.key);
    }
  }
  const ring3Pressure = Math.floor(
    ring3Count / CONFIG.fairyRingPressureDivisor
  );
  const rawPressure = dist2Pressure + ring3Pressure;
  const halvedByMycotoxin = defenderTraits.includes('mycotoxin');
  const pressure = halvedByMycotoxin
    ? Math.floor(rawPressure / 2)
    : rawPressure;

  return {
    thirds,
    ring3Count,
    rawPressure,
    pressure,
    halvedByMycotoxin,
    sourceKeys:
      ring3SourceKeys.length > 0
        ? [...sourceKeys, ...ring3SourceKeys]
        : sourceKeys,
    ring3SourceKeys,
  };
}

/**
 * Returns non-Capital enemy hexes at distance 2 (and distance 3 with Fairy Ring)
 * from an owned hex that touch the colony.
 */
export function getPressureTargetKeysFromHex(
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  sourceHex: HexTile,
  colonyTraits: readonly TraitId[] = []
): string[] {
  if (sourceHex.owner !== colony) return [];
  const enemy: ColonyId = colony === 'player' ? 'rival' : 'player';
  const result: string[] = [];
  const offsets = colonyTraits.includes('fairy_ring')
    ? [...HEX_RING2_OFFSETS, ...HEX_RING3_OFFSETS]
    : HEX_RING2_OFFSETS;
  for (const offset of offsets) {
    const target = hexes.get(
      hexKey(sourceHex.q + offset.q, sourceHex.r + offset.r)
    );
    if (!target || target.owner !== enemy || target.isCapital) continue;
    if (isAdjacentToColony(hexes, target, colony)) {
      result.push(target.key);
    }
  }
  return result;
}

/** Extra strength of a Capital. The tiny tutorial dish keeps its Capital soft. */
export function getCapitalWalls(
  state: Pick<GameState, 'hexes'>,
  hex: Pick<HexTile, 'isCapital'> | undefined
): number {
  return hex?.isCapital && state.hexes.size >= 120
    ? CONFIG.capitalConquestMargin
    : 0;
}

export function getRequiredConquestMarginForHex(
  state: Pick<GameState, 'hexes' | 'playerTraits' | 'rival' | 'yeastCells'>,
  attacker: ColonyId,
  defender: ColonyId,
  coord: AxialCoord
): number {
  const base =
    getRequiredConquestMargin(state, defender) +
    getCapitalWalls(state, state.hexes.get(hexKey(coord.q, coord.r)));
  const attackerTraits = getColonyTraits(state, attacker);
  const leechCount = countAdjacentColonyYeastByStrain(
    state.yeastCells,
    attacker,
    coord,
    'leech'
  );
  const leechDiscount = getLeechYeastBonus(leechCount, attackerTraits);
  const overextendDiscount = isStateColonyOverextended(state, defender) ? 1 : 0;
  return base - leechDiscount - overextendDiscount;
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
  const enzymes = getColonyEnzymes(state, colony);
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
      if (isAdjacentToColony(state.hexes, hex, colony)) claimable.add(hex.key);
      continue;
    }

    if (!isHabitableForColony(colony, hex.terrain, traits, mold, enzymes)) continue;

    if (isAdjacentToColony(state.hexes, hex, colony)) {
      claimable.add(hex.key);
      continue;
    }
    if (maxRange <= 1) continue;
    for (const owned of ownedTiles) {
      if (hexDistance(owned, hex) <= maxRange) {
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
  const enzymes = getColonyEnzymes(state, colony);
  if (!isHabitableForColony(colony, hex.terrain, traits, mold, enzymes)) {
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

export function isHexSettlingAgainst(
  state: GameState,
  hex: HexTile,
  attacker: ColonyId
): boolean {
  if (!hex.settledBy || hex.settledBy === attacker || hex.settledTurn == null) {
    return false;
  }
  if (getColonyMold(state, hex.settledBy) === 'neurospora') {
    return false;
  }
  // The rival moves after the player in the same turn, so its first chance to retake is that turn
  const firstTry =
    hex.settledBy === 'player' ? hex.settledTurn : hex.settledTurn + 1;
  return (
    state.turn >= firstTry && state.turn < firstTry + CONFIG.settlingTurns
  );
}

export function getConquestBreakdown(
  state: GameState,
  attacker: ColonyId,
  key: string
): ConquestBreakdown {
  const defender: ColonyId = attacker === 'player' ? 'rival' : 'player';
  const usedConquests =
    attacker === 'player'
      ? state.playerConquestsThisTurn
      : state.rival.conquestsThisTurn;
  const maxConquests = getMaxConquestsPerTurn(state, attacker);
  const currentSugar =
    attacker === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  const baseMargin =
    getRequiredConquestMargin(state, defender) + getCapitalWalls(state, state.hexes.get(key));
  const overextendDiscount = isStateColonyOverextended(state, defender) ? 1 : 0;
  const baseNeeded = baseMargin - overextendDiscount;

  const hex = state.hexes.get(key);
  if (state.isGameOver) {
    return {
      touching: false,
      attackerNeighbors: 0,
      defenderNeighbors: 0,
      pressure: 0,
      pressureThirds: 0,
      pressureSourceKeys: [],
      leechCount: 0,
      yeastBonus: 0,
      siegeBonus: 0,
      support: 0,
      baseMargin,
      overextendDiscount,
      settlingExtra: 0,
      needed: baseNeeded,
      usedConquests,
      maxConquests,
      cost: 0,
      currentSugar,
      hasEnoughSupport: false,
      canConquerIgnoringSugar: false,
      canConquerWithSugar: false,
      blockedCode: 'game_over',
      blockedReason: null,
      isCladosporiumTwoHit: false,
      isDamagedByAttacker: false,
      wornLevel: 0,
      wornMultiplier: 1,
    };
  }

  if (!hex || hex.owner !== defender) {
    return {
      touching: false,
      attackerNeighbors: 0,
      defenderNeighbors: 0,
      pressure: 0,
      pressureThirds: 0,
      pressureSourceKeys: [],
      leechCount: 0,
      yeastBonus: 0,
      siegeBonus: 0,
      support: 0,
      baseMargin,
      overextendDiscount,
      settlingExtra: 0,
      needed: baseNeeded,
      usedConquests,
      maxConquests,
      cost: 0,
      currentSugar,
      hasEnoughSupport: false,
      canConquerIgnoringSugar: false,
      canConquerWithSugar: false,
      blockedCode: 'not_enemy',
      blockedReason: null,
      isCladosporiumTwoHit: false,
      isDamagedByAttacker: false,
      wornLevel: 0,
      wornMultiplier: 1,
    };
  }

  const settling = isHexSettlingAgainst(state, hex, attacker);
  const settlingExtra = settling ? CONFIG.settlingExtraSupport : 0;
  const needed = baseNeeded + settlingExtra;

  const counts = countNeighborOwners(state.hexes, hex);
  const attackerNeighbors = attacker === 'player' ? counts.player : counts.rival;
  const defenderNeighbors = defender === 'player' ? counts.player : counts.rival;
  const touching = attackerNeighbors > 0;

  const attackerTraits = getColonyTraits(state, attacker);
  const defenderTraits = getColonyTraits(state, defender);
  const pressureInfo = getAttackerPressure(
    state.hexes,
    attacker,
    hex,
    state.difficulty,
    attackerTraits,
    defenderTraits
  );
  const leechCount = Math.min(
    getYeastMaxStack(attackerTraits),
    countAdjacentColonyYeastByStrain(state.yeastCells, attacker, hex, 'leech')
  );
  const yeastBonus = getLeechYeastBonus(leechCount, attackerTraits);
  const defenderCap = getColonyCapitalCoord(state, defender);
  const isNearDefenderCapital = hex.isCapital || hexDistance(hex, defenderCap) <= 1;
  const siegeBonus = isNearDefenderCapital
    ? getMutationLevel(state, attacker, 'invade') * CONFIG.siegeSupport
    : 0;
  const support =
    attackerNeighbors -
    defenderNeighbors +
    pressureInfo.pressure +
    yeastBonus +
    siegeBonus;
  const hasEnoughSupport = touching && support >= needed;

  const cost = getConquestCostForHex(state, attacker, key);
  const wornLevel = isHexExemptFromWorn(state, hex)
    ? 0
    : getHexWornLevel(hex, state.turn);
  const wornMultiplier = getHexWornMultiplier(wornLevel);
  const isCladosporiumTwoHit =
    getColonyMold(state, defender) === 'cladosporium' && !hex.isCapital;
  const isDamagedByAttacker =
    isCladosporiumTwoHit && isHexDamagedBy(state, hex, attacker);
  const biofilmProtected = hasLivingBiofilmOnHex(state.yeastCells, defender, key);

  const canConquerIgnoringSugar =
    !biofilmProtected && touching && usedConquests < maxConquests && hasEnoughSupport;
  const canConquerWithSugar = canConquerIgnoringSugar && currentSugar >= cost;

  let blockedCode: ConquestBlockedCode = 'none';
  let blockedReason: string | null = null;

  if (biofilmProtected) {
    blockedCode = 'biofilm';
    blockedReason = 'Protected by Biofilm. Wait until it leaves.';
  } else if (!touching) {
    blockedCode = 'not_touching';
    blockedReason = 'Not touching your colony.';
  } else if (usedConquests >= maxConquests) {
    blockedCode = 'limit';
    blockedReason = `Already conquered this turn (${usedConquests}/${maxConquests}).`;
  } else if (!hasEnoughSupport) {
    blockedCode = 'support';
    const nbPart =
      defenderNeighbors === 0
        ? `${attackerNeighbors} ${attackerNeighbors === 1 ? 'neighbour' : 'neighbours'}`
        : `${attackerNeighbors}−${defenderNeighbors} neighbours`;
    const yeastPart = yeastBonus > 0 ? `, +${yeastBonus} yeast` : '';
    const siegePart = siegeBonus > 0 ? `, +${siegeBonus} siege` : '';
    const settlingPart =
      settlingExtra > 0 ? ` (+${settlingExtra} Settling)` : '';
    blockedReason = `Need ${needed} support${settlingPart}, you have ${support} (${nbPart}, ${pressureInfo.pressure} pressure${yeastPart}${siegePart}).`;
  } else if (currentSugar < cost) {
    blockedCode = 'sugar';
    blockedReason = `Not enough Sugar (need ${cost}).`;
  }

  return {
    touching,
    attackerNeighbors,
    defenderNeighbors,
    pressure: pressureInfo.pressure,
    pressureThirds: pressureInfo.thirds,
    pressureSourceKeys: pressureInfo.sourceKeys,
    leechCount,
    yeastBonus,
    siegeBonus,
    support,
    baseMargin,
    overextendDiscount,
    settlingExtra,
    needed,
    usedConquests,
    maxConquests,
    cost,
    currentSugar,
    hasEnoughSupport,
    canConquerIgnoringSugar,
    canConquerWithSugar,
    blockedCode,
    blockedReason,
    biofilmProtected,
    isCladosporiumTwoHit,
    isDamagedByAttacker,
    wornLevel,
    wornMultiplier,
  };
}

export interface ConquestReason {
  /** 1-3 word English label, e.g. "Your hexes". */
  label: string;
  /** Always a positive integer. */
  amount: number;
}

export interface ConquestReadout {
  /** Everything helping the attacker, added up. Never negative. */
  push: number;
  /** What the hex demands. Never negative. push >= need means the hex can be taken. */
  need: number;
  /** max(0, need - push) */
  missing: number;
  /** True when tapping Conquer right now works (push, turn limit, Biofilm and Sugar all fine). */
  canConquer: boolean;
  cost: number;
  /** What adds up to `push`. */
  reasons: ConquestReason[];
  /** What adds up to `need`. */
  needReasons: ConquestReason[];
  /** Why it is blocked when canConquer is false ('support' = push too low). */
  blockedCode: ConquestBlockedCode;
}

/**
 * The one conquest summary the UI and the canvas show. `side` is the attacker.
 * It is the same rule as getConquestBreakdown, with every minus moved to the other side,
 * so both numbers are plain positive integers.
 */
export function getConquestReadout(
  state: GameState,
  key: string,
  side: ColonyId
): ConquestReadout {
  const bd = getConquestBreakdown(state, side, key);
  const add = (list: ConquestReason[], label: string, amount: number) => {
    if (amount > 0) list.push({ label, amount });
  };
  const reasons: ConquestReason[] = [];
  const needReasons: ConquestReason[] = [];
  const touchesTarget = bd.touching;
  add(reasons, 'Touching hexes', bd.attackerNeighbors);
  add(reasons, 'Hexes behind', bd.pressure);
  add(reasons, 'Leech', bd.yeastBonus);
  add(reasons, 'Siege', bd.siegeBonus);
  add(reasons, 'Enemy overstretched', touchesTarget ? bd.overextendDiscount : 0);
  if (touchesTarget) {
    add(needReasons, 'Enemy hexes', bd.defenderNeighbors);
    add(needReasons, 'Base', CONFIG.baseConquestMargin);
    const walls = getCapitalWalls(state, state.hexes.get(key));
    add(needReasons, 'Capital', walls);
    add(needReasons, 'Melanin Wall', bd.baseMargin - walls - CONFIG.baseConquestMargin);
    add(needReasons, 'Settling', bd.settlingExtra);
  }
  const sum = (list: ConquestReason[]) => list.reduce((n, r) => n + r.amount, 0);
  const push = sum(reasons);
  const need = sum(needReasons);
  return {
    push,
    need,
    missing: Math.max(0, need - push),
    canConquer: bd.canConquerWithSugar,
    cost: bd.cost,
    reasons,
    needReasons,
    blockedCode: bd.blockedCode,
  };
}

/** `turnsLeft` value that means "no drought in sight". */
export const MOISTURE_SAFE_TURNS = 99;

export interface MoistureForecast {
  /** Moisture change at the start of this side's next turn (can be negative). */
  net: number;
  /**
   * Turns until drought starts if nothing changes: 1 = next turn, 0 = in drought now
   * and still losing Moisture, MOISTURE_SAFE_TURNS = never.
   */
  turnsLeft: number;
}

/**
 * Yeast still on the board when `side` gets its t-th income from now, seen from the player's turn.
 * Leeches count down before their owner's income, Biofilms when their owner's turn ends.
 */
export function getYeastAtIncome(
  yeastCells: readonly YeastCell[],
  side: ColonyId,
  t = 1
): YeastCell[] {
  return yeastCells.filter((c) => {
    const ticksFirst =
      side === 'player' || (c.owner === 'rival') === (c.strain === 'leech');
    return c.turnsLeft > (ticksFirst ? t : t - 1);
  });
}

export function getMoistureForecast(
  state: GameState,
  side: ColonyId
): MoistureForecast {
  const enemy: ColonyId = side === 'player' ? 'rival' : 'player';
  const traits = getColonyTraits(state, side);
  const upkeep = getNextUpkeep(countColonyHexes(state.hexes, side));
  const landNetWith = (yeast: readonly YeastCell[]) =>
    calculateTurnIncomeForColony(
      state.hexes,
      side,
      traits,
      getColonyMold(state, side),
      yeast,
      getColonyEnzymes(state, side),
      getColonyMutations(state, side),
      getColonyTraits(state, enemy)
    ).moisture - upkeep;

  // The same steps as the start of a turn, with nobody acting in between
  let yeast = getYeastAtIncome(state.yeastCells, side, 1);
  let landNet = landNetWith(yeast);
  let counted = yeast.length;
  let moisture =
    side === 'player' ? state.resources.moisture : state.rival.resources.moisture;
  let net = landNet;
  const inDrought = side === 'player' ? state.isDrought : state.rival.isDrought;
  for (let t = 1; t < MOISTURE_SAFE_TURNS; t++) {
    yeast = getYeastAtIncome(yeast, side, t);
    if (yeast.length !== counted) {
      landNet = landNetWith(yeast);
      counted = yeast.length;
    }
    moisture += landNet;
    const dry = moisture < 0;
    // Yeast that cannot be paid leaves, so it can empty the tank but never cause the drought
    const paid = applyColonyYeastUpkeep(yeast, side, moisture, traits);
    if (t === 1) {
      net = landNet - paid.upkeepPaid;
      if (inDrought && dry) return { net, turnsLeft: 0 };
    }
    if (dry) return { net, turnsLeft: t };
    yeast = paid.nextYeastCells;
    moisture = Math.min(CONFIG.moistureCap, moisture - paid.upkeepPaid);
    if (landNet >= 0 && yeast.length === 0) break;
  }
  return { net, turnsLeft: MOISTURE_SAFE_TURNS };
}

export function canConquerHexForColony(
  state: GameState,
  attacker: ColonyId,
  key: string
): boolean {
  return getConquestBreakdown(state, attacker, key).canConquerIgnoringSugar;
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
    if (!isAdjacentToColony(state.hexes, hex, attacker)) continue;
    if (getConquestBreakdown(state, attacker, hex.key).canConquerIgnoringSugar) {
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
  _district: DistrictType
): boolean {
  return canBuildDistrictOnHexForColony(state, colony, key);
}

export function canBuildDistrictOnHex(state: GameState, key: string): boolean {
  return canBuildDistrictOnHexForColony(state, 'player', key);
}

/**
 * Where you put a yeast decides what it is: on your own hex it is a Biofilm (defends),
 * on an enemy hex it is a Leech (attacks). Null on empty land.
 */
export function getYeastTypeForHex(
  state: Pick<GameState, 'hexes'>,
  colony: ColonyId,
  key: string
): 'leech' | 'biofilm' | null {
  const owner = state.hexes.get(key)?.owner ?? null;
  if (owner === null) return null;
  return owner === colony ? 'biofilm' : 'leech';
}

export function canSpreadYeastForColony(
  state: GameState,
  colony: ColonyId,
  key: string,
  strain: YeastStrain | null = getYeastTypeForHex(state, colony, key)
): boolean {
  if (state.isGameOver) return false;

  const hex = state.hexes.get(key);
  if (!hex) return false;

  const enemy: ColonyId = colony === 'player' ? 'rival' : 'player';
  if (strain === 'leech') {
    // Leech: placed on an enemy hex next to your territory
    if (hex.owner !== enemy) return false;
    if (!isAdjacentToColony(state.hexes, hex, colony)) return false;
  } else if (strain === 'biofilm') {
    // Biofilm: placed on one of your own non-Capital hexes touching the enemy
    if (hex.owner !== colony || hex.isCapital) return false;
    if (!isAdjacentToColony(state.hexes, hex, enemy)) return false;
  } else {
    return false;
  }

  const spreadThisTurn =
    colony === 'player'
      ? state.playerYeastSpreadThisTurn
      : state.rival.yeastSpreadThisTurn;
  if (spreadThisTurn >= CONFIG.yeastPerTurn) return false;

  const colonyTraits = getColonyTraits(state, colony);
  if (countColonyYeastCells(state.yeastCells, colony) >= getMaxYeastAlive(colonyTraits)) {
    return false;
  }
  if (getYeastAtKey(state.yeastCells, key)) {
    return false;
  }

  const sugar =
    colony === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  return sugar >= CONFIG.yeastSpreadCost;
}

export function canSpreadYeast(
  state: GameState,
  key: string,
  strain?: YeastStrain
): boolean {
  return canSpreadYeastForColony(state, 'player', key, strain);
}

/** Every hex where a yeast can go now. Without `strain`: both Leech and Biofilm spots. */
export function getSpreadableYeastHexKeysForColony(
  state: GameState,
  colony: ColonyId,
  strain?: YeastStrain
): Set<string> {
  const result = new Set<string>();
  if (state.isGameOver) return result;

  const spreadThisTurn =
    colony === 'player'
      ? state.playerYeastSpreadThisTurn
      : state.rival.yeastSpreadThisTurn;
  if (spreadThisTurn >= CONFIG.yeastPerTurn) return result;
  const colonyTraits = getColonyTraits(state, colony);
  if (countColonyYeastCells(state.yeastCells, colony) >= getMaxYeastAlive(colonyTraits)) {
    return result;
  }
  const sugar =
    colony === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  if (sugar < CONFIG.yeastSpreadCost) return result;

  for (const hex of state.hexes.values()) {
    if (canSpreadYeastForColony(state, colony, hex.key, strain)) {
      result.add(hex.key);
    }
  }
  return result;
}

export function getSpreadableYeastHexKeys(
  state: GameState,
  strain?: YeastStrain
): Set<string> {
  return getSpreadableYeastHexKeysForColony(state, 'player', strain);
}

/** Yeast 3.1: yeast cannot be attacked. Kept so older UI code compiles; always false. */
export function canAttackEnemyYeastForColony(
  _state: GameState,
  _colony: ColonyId,
  _key: string
): boolean {
  return false;
}

/** @deprecated always false, see canAttackEnemyYeastForColony */
export function canAttackEnemyYeast(state: GameState, key: string): boolean {
  return canAttackEnemyYeastForColony(state, 'player', key);
}

/** @deprecated always false, see canAttackEnemyYeastForColony */
export function canKillEnemyYeast(state: GameState, key: string): boolean {
  return canAttackEnemyYeastForColony(state, 'player', key);
}

export function canFermentForColony(
  state: GameState,
  colony: ColonyId
): boolean {
  if (state.isGameOver) return false;
  if (!hasColonyTrait(state, colony, 'ferment')) return false;
  const alreadyUsed =
    colony === 'player'
      ? state.playerFermentedThisTurn
      : state.rival.fermentedThisTurn;
  if (alreadyUsed) return false;
  const sugar =
    colony === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  return sugar >= CONFIG.fermentSugarCost;
}

export function canFerment(state: GameState): boolean {
  return canFermentForColony(state, 'player');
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
  yeastCells: readonly YeastCell[] = [],
  enzymes: readonly EnzymeId[] = [],
  mutations?: ColonyMutations,
  enemyTraits: readonly TraitId[] = []
): ResourceYield {
  let sugar = 0;
  let moisture = 0;
  let spores = 0;
  let crumbCount = 0;
  const leechFactor = enemyTraits.includes('osmotic_yeast')
    ? CONFIG.yeastStrongLeechFactor
    : CONFIG.yeastLeechFactor;

  for (const hex of hexes.values()) {
    if (hex.owner !== colony) continue;

    if (hex.terrain === 'crumb') crumbCount += 1;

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
      mold,
      enzymes
    );
    let hexSugar = terrainYield.sugar;
    let hexMoisture = terrainYield.moisture;
    let hexSpores = terrainYield.spores;

    if (hex.district) {
      const distYield = getDistrictYieldOnHex(hexes, hex, hex.district, traits);
      hexSugar += distYield.sugar;
      hexMoisture += distYield.moisture;
      hexSpores += distYield.spores;
    }

    // Enemy hexes affected by an unblocked Leech cell produce HALF (or QUARTER with Osmotic Yeast)
    if (isHexLeechedByEnemy(yeastCells, colony, hex)) {
      hexSugar = Math.floor(hexSugar * leechFactor);
      hexMoisture = Math.floor(hexMoisture * leechFactor);
      hexSpores = Math.floor(hexSpores * leechFactor);
    }

    sugar += hexSugar;
    moisture += hexMoisture;
    spores += hexSpores;
  }

  if (traits.includes('amylase_burst')) {
    sugar +=
      Math.min(CONFIG.amylaseCrumbCap, crumbCount) * CONFIG.amylaseCrumbSugarBonus;
  }

  spores += (mutations?.endure ?? 0) * CONFIG.sporulationSpores;

  return { sugar, moisture, spores };
}

export function calculateTurnIncome(
  hexes: Map<string, HexTile>,
  playerTraits: readonly TraitId[] = [],
  playerMold: MoldId = 'penicillium',
  yeastCells: readonly YeastCell[] = [],
  playerEnzymes: readonly EnzymeId[] = [],
  playerMutations?: ColonyMutations,
  rivalTraits: readonly TraitId[] = []
): ResourceYield {
  return calculateTurnIncomeForColony(
    hexes,
    'player',
    playerTraits,
    playerMold,
    yeastCells,
    playerEnzymes,
    playerMutations,
    rivalTraits
  );
}

function cloneHexMap(hexes: Map<string, HexTile>): Map<string, HexTile> {
  const next = new Map<string, HexTile>();
  for (const [k, v] of hexes.entries()) {
    next.set(k, {
      ...v,
      ...(v.flipTurns ? { flipTurns: [...v.flipTurns] } : {}),
    });
  }
  return next;
}

/** Copies the map but only clones one hex: enough for actions that change a single hex. */
function cloneHexMapForOneHex(
  hexes: Map<string, HexTile>,
  key: string
): Map<string, HexTile> {
  const next = new Map(hexes);
  const target = next.get(key);
  if (target) {
    next.set(key, {
      ...target,
      ...(target.flipTurns ? { flipTurns: [...target.flipTurns] } : {}),
    });
  }
  return next;
}

function setHexOwner(tile: HexTile, owner: MoldOwner): void {
  tile.owner = owner;
  tile.owned = owner === 'player';
  tile.damagedBy = null;
  tile.damagedTurn = undefined;
  if (owner === null) {
    tile.settledBy = null;
    tile.settledTurn = undefined;
  }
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
    // Bare land dries out before any hex with a building
    const dist =
      hexDistance(hex, capitalCoord) + (hex.district === null ? 1000 : 0);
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
 * Yeast 3.0 start-of-turn cleanup:
 * - Leech sits on an enemy hex (dropped if its hex is no longer owned by the enemy).
 * - Biofilm sits on an own hex (dropped if its hex is no longer owned by its colony).
 * - Dry yeast from old saves is dropped.
 */
function pruneOrphanedColonyYeast(
  yeastCells: readonly YeastCell[],
  hexes: Map<string, HexTile>,
  colony: ColonyId
): YeastCell[] {
  const enemy: ColonyId = colony === 'player' ? 'rival' : 'player';
  const nextYeastCells: YeastCell[] = [];
  for (const raw of yeastCells) {
    if (raw.owner !== colony) {
      nextYeastCells.push({ ...raw });
      continue;
    }
    const standingHex = hexes.get(raw.key);
    if (!standingHex || raw.strain === 'dry') continue;
    if (raw.strain === 'leech') {
      if (standingHex.owner !== enemy) continue;
    } else {
      if (standingHex.owner !== colony) continue;
    }
    nextYeastCells.push({ ...raw });
  }
  return nextYeastCells;
}

/**
 * Counts down Leech lifespan at the START of its owner's turn: -1 turn, always.
 * - A Leech next to an enemy Biofilm does nothing while it lasts and is logged as blocked.
 * - Removed when turnsLeft <= 0.
 * - Biofilm does NOT count down at start of turn (it dies at END of its owner's turn).
 */
function tickColonyStartOfTurnYeast(
  yeastCells: readonly YeastCell[],
  colony: ColonyId
): {
  nextYeastCells: YeastCell[];
  expired: YeastLifecycleEventInfo[];
  blocked: YeastLifecycleEventInfo[];
} {
  const nextYeastCells: YeastCell[] = [];
  const expired: YeastLifecycleEventInfo[] = [];
  const blocked: YeastLifecycleEventInfo[] = [];

  for (const raw of yeastCells) {
    if (raw.owner !== colony || raw.strain === 'biofilm') {
      nextYeastCells.push({ ...raw });
      continue;
    }
    const baseTurns =
      typeof raw.turnsLeft === 'number' && raw.turnsLeft > 0
        ? raw.turnsLeft
        : CONFIG.yeastLeechLifespan;
    const isBlocked = raw.strain === 'leech' && isYeastBlocked(yeastCells, raw);
    if (isBlocked) {
      blocked.push({ key: raw.key, owner: raw.owner, strain: raw.strain });
    }
    const remaining = baseTurns - 1;
    if (remaining <= 0) {
      expired.push({ key: raw.key, owner: raw.owner, strain: raw.strain });
      continue;
    }
    nextYeastCells.push({ ...raw, turnsLeft: remaining });
  }

  return { nextYeastCells, expired, blocked };
}

/**
 * Counts down Biofilm lifespan at the END of its owner's turn.
 * - Biofilm lives 3 turns and dies at the END of its owner's turn so the enemy always gets an open turn.
 * - Biofilm is NOT weakened by touching enemy yeast.
 * - When a Biofilm expires, records biofilmDiedTurn and biofilmDiedBy on its hex.
 */
function applyEndOfTurnBiofilmDecay(
  yeastCells: readonly YeastCell[],
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  turn: number
): {
  nextYeastCells: YeastCell[];
  expired: YeastLifecycleEventInfo[];
} {
  const nextYeastCells: YeastCell[] = [];
  const expired: YeastLifecycleEventInfo[] = [];

  for (const raw of yeastCells) {
    if (raw.owner !== colony || raw.strain !== 'biofilm') {
      nextYeastCells.push({ ...raw });
      continue;
    }
    const baseTurns =
      typeof raw.turnsLeft === 'number' && raw.turnsLeft > 0
        ? raw.turnsLeft
        : CONFIG.yeastBiofilmLifespan;
    const remaining = baseTurns - 1;
    if (remaining <= 0) {
      expired.push({ key: raw.key, owner: raw.owner, strain: raw.strain });
      const hex = hexes.get(raw.key);
      if (hex) {
        hex.biofilmDiedTurn = turn;
        hex.biofilmDiedBy = colony;
      }
      continue;
    }
    nextYeastCells.push({ ...raw, turnsLeft: remaining });
  }

  return { nextYeastCells, expired };
}

/**
 * Pays the Moisture upkeep of living yeast (first one free with Dimorphic Switch).
 * Yeast never causes a drought: when Moisture runs short the oldest yeast simply leaves.
 */
function applyColonyYeastUpkeep(
  yeastCells: YeastCell[],
  colony: ColonyId,
  availableMoisture: number,
  traits: readonly TraitId[] = []
): {
  nextYeastCells: YeastCell[];
  upkeepPaid: number;
  starvedKeys: string[];
} {
  const available = Math.max(0, availableMoisture);
  const freeCount = traits.includes('dimorphic_switch') ? 1 : 0;
  const ownYeasts = yeastCells
    .filter((c) => c.owner === colony)
    .sort((a, b) => (a.createdSeq ?? 0) - (b.createdSeq ?? 0));
  const upkeepFor = (n: number) =>
    Math.max(0, n - freeCount) * CONFIG.yeastUpkeepCost;
  const starvedIds = new Set<string>();
  const starvedKeys: string[] = [];

  while (ownYeasts.length > freeCount && available < upkeepFor(ownYeasts.length)) {
    const oldest = ownYeasts.shift();
    if (!oldest) break;
    starvedIds.add(oldest.id || oldest.key);
    starvedKeys.push(oldest.key);
  }

  return {
    nextYeastCells:
      starvedIds.size > 0
        ? yeastCells.filter((c) => !starvedIds.has(c.id || c.key))
        : yeastCells,
    upkeepPaid: upkeepFor(ownYeasts.length),
    starvedKeys,
  };
}

/**
 * Executes the start-of-turn sequence for the player:
 * 0. Drop any orphaned player yeast and count down player Leech lifespan
 * 1. Income (+ Capital bonus + Districts + Traits + Enemy Leech reduction)
 * 2. Land upkeep: Moisture -= ceil(ownedHexCount / 5)
 * 3. Yeast upkeep: 2 Moisture per living yeast (first one free with Dimorphic Switch; the oldest leaves if it cannot be paid)
 * 4. Drought: if Moisture < 0 -> set 0, drought turn, lose farthest owned hex (and its district & yeast) if owned > 7
 * 5. Cap Moisture at 30
 */
export function applyStartOfTurn(
  state: GameState,
  carryExpiredYeast: YeastLifecycleEventInfo[] = []
): GameState {
  const nextHexes = cloneHexMap(state.hexes);
  const nextNests = state.nests.map((n) => ({ ...n }));
  let nextYeastCells = pruneOrphanedColonyYeast(
    state.yeastCells,
    nextHexes,
    'player'
  );
  const tickRes = tickColonyStartOfTurnYeast(nextYeastCells, 'player');
  nextYeastCells = tickRes.nextYeastCells;
  const allExpired = [...carryExpiredYeast, ...tickRes.expired];

  const income = calculateTurnIncomeForColony(
    nextHexes,
    'player',
    state.playerTraits,
    state.playerMold,
    nextYeastCells,
    getColonyEnzymes(state, 'player'),
    getColonyMutations(state, 'player'),
    state.rival.traits
  );

  const sugar = state.resources.sugar + income.sugar;
  let moisture = state.resources.moisture + income.moisture;
  const spores = state.resources.spores + income.spores;

  const ownedCount = countColonyHexes(nextHexes, 'player');
  const upkeep = getNextUpkeep(ownedCount);
  moisture -= upkeep;
  const yeastUpkeepRes = applyColonyYeastUpkeep(
    nextYeastCells,
    'player',
    moisture,
    state.playerTraits
  );
  moisture -= yeastUpkeepRes.upkeepPaid;
  nextYeastCells = yeastUpkeepRes.nextYeastCells;

  let isDrought = false;
  let droughtTurns = 0;
  let lastDroughtLostKey: string | null = null;
  let lastEvent = state.lastEvent;
  let lostCountDelta = 0;

  if (yeastUpkeepRes.starvedKeys.length > 0 && !lastEvent) {
    lastEvent =
      yeastUpkeepRes.starvedKeys.length === 1
        ? 'A yeast left: not enough Moisture'
        : `${yeastUpkeepRes.starvedKeys.length} yeasts left: not enough Moisture`;
  }

  if (moisture < 0) {
    moisture = 0;
    isDrought = true;
    droughtTurns = (state.isDrought ? (state.droughtTurns ?? 1) : 0) + 1;
    if (
      droughtTurns >= CONFIG.droughtHexLossFromTurn &&
      ownedCount > CONFIG.droughtSafeHexCount
    ) {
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
          nextYeastCells = nextYeastCells.filter((c) => c.key !== lostKey);
          lastDroughtLostKey = lostKey;
          lostCountDelta = 1;
          if (!lastEvent) {
            lastEvent = 'Drought withered an outer hex';
          }
        }
      }
    }
  }

  if (moisture > CONFIG.moistureCap) {
    moisture = CONFIG.moistureCap;
  }

  syncNestAwakeStates(nextNests, nextHexes);

  // Expire rival's Cladosporium damage after rival's next turn ended
  for (const hex of nextHexes.values()) {
    if (
      hex.damagedBy === 'rival' &&
      hex.damagedTurn != null &&
      state.turn > hex.damagedTurn + CONFIG.identity.cladosporiumDamageDurationTurns
    ) {
      hex.damagedBy = null;
      hex.damagedTurn = undefined;
    }
  }

  // Reset rival's Neurospora momentum streak if rival had no conquest on the turn that just ended
  const curPlayerMom = getColonyMomentum(state, 'player');
  const curRivalMom = getColonyMomentum(state, 'rival');
  const nextRivalMom: MomentumState =
    state.turn > 1 && curRivalMom.lastTurn < state.turn - 1
      ? { streak: 0, lastTurn: curRivalMom.lastTurn }
      : { ...curRivalMom };

  return {
    ...state,
    isDrought,
    droughtTurns,
    lastDroughtLostKey,
    playerConquestsThisTurn: 0,
    playerYeastSpreadThisTurn: 0,
    playerFermentedThisTurn: false,
    enzymesBoughtThisTurn: 0,
    mutationsBoughtThisTurn: 0,
    playerHexesLostTotal: state.playerHexesLostTotal + lostCountDelta,
    playerYeastTurnMetrics: {
      upkeepPaid: yeastUpkeepRes.upkeepPaid,
      starvedCount: yeastUpkeepRes.starvedKeys.length,
      starvedKeys: yeastUpkeepRes.starvedKeys,
      dryMoistureDrained: 0,
      expiredKeys: tickRes.expired.map((e) => e.key),
      blockedKeys: tickRes.blocked.map((b) => b.key),
    },
    lastExpiredYeast: allExpired,
    lastBlockedYeast: tickRes.blocked,
    lastEvent,
    resources: { sugar, moisture, spores },
    hexes: nextHexes,
    nests: nextNests,
    yeastCells: nextYeastCells,
    momentum: {
      player: { ...curPlayerMom },
      rival: nextRivalMom,
    },
  };
}

/**
 * Executes the end of the player's turn (Biofilm decay) and start-of-turn sequence for the rival
 * (Leech countdown, income, land and yeast upkeep, drought & cap rules).
 */
export function applyRivalStartOfTurn(state: GameState): GameState {
  if (state.isGameOver) return state;

  const nextHexes = cloneHexMap(state.hexes);
  const nextNests = state.nests.map((n) => ({ ...n }));

  // Player's turn just ended: count down player's Biofilms (dies at END of owner's turn)
  const playerBiofilmRes = applyEndOfTurnBiofilmDecay(
    state.yeastCells,
    nextHexes,
    'player',
    state.turn
  );
  let nextYeastCells = pruneOrphanedColonyYeast(
    playerBiofilmRes.nextYeastCells,
    nextHexes,
    'rival'
  );
  const rivalTickRes = tickColonyStartOfTurnYeast(nextYeastCells, 'rival');
  nextYeastCells = rivalTickRes.nextYeastCells;
  const allExpired = [...playerBiofilmRes.expired, ...rivalTickRes.expired];

  const income = calculateTurnIncomeForColony(
    nextHexes,
    'rival',
    state.rival.traits,
    state.rival.mold,
    nextYeastCells,
    getColonyEnzymes(state, 'rival'),
    getColonyMutations(state, 'rival'),
    state.playerTraits
  );

  const diffDef = getDifficultyDefinition(state.difficulty);
  const rivalHexes = countColonyHexes(state.hexes, 'rival');
  const playerHexes = countColonyHexes(state.hexes, 'player');
  let mult = diffDef.aiSugarIncomeMult;
  if (mult > 1 && rivalHexes >= playerHexes) mult = 1; // Hard: bonus only while the rival has fewer hexes
  if (mult < 1 && rivalHexes <= playerHexes) mult = 1; // Easy: penalty only while the rival has more hexes
  const sugar = state.rival.resources.sugar + Math.round(income.sugar * mult);
  let moisture = state.rival.resources.moisture + income.moisture;
  const spores = state.rival.resources.spores + income.spores;

  const ownedCount = countColonyHexes(nextHexes, 'rival');
  const upkeep = getNextUpkeep(ownedCount);
  moisture -= upkeep;
  const yeastUpkeepRes = applyColonyYeastUpkeep(
    nextYeastCells,
    'rival',
    moisture,
    state.rival.traits
  );
  moisture -= yeastUpkeepRes.upkeepPaid;
  nextYeastCells = yeastUpkeepRes.nextYeastCells;

  let isDrought = false;
  let droughtTurns = 0;
  let lastDroughtLostKey: string | null = null;
  let lostCountDelta = 0;

  if (moisture < 0) {
    moisture = 0;
    isDrought = true;
    droughtTurns =
      (state.rival.isDrought ? (state.rival.droughtTurns ?? 1) : 0) + 1;
    if (
      droughtTurns >= CONFIG.droughtHexLossFromTurn &&
      ownedCount > CONFIG.droughtSafeHexCount
    ) {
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
          nextYeastCells = nextYeastCells.filter((c) => c.key !== lostKey);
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

  // Expire player's Cladosporium damage once player's next turn has ended
  for (const hex of nextHexes.values()) {
    if (
      hex.damagedBy === 'player' &&
      hex.damagedTurn != null &&
      state.turn >= hex.damagedTurn + CONFIG.identity.cladosporiumDamageDurationTurns
    ) {
      hex.damagedBy = null;
      hex.damagedTurn = undefined;
    }
  }

  // Reset player's Neurospora momentum streak if player ended their turn without conquering
  const curPlayerMom = getColonyMomentum(state, 'player');
  const curRivalMom = getColonyMomentum(state, 'rival');
  const nextPlayerMom: MomentumState =
    curPlayerMom.lastTurn < state.turn
      ? { streak: 0, lastTurn: curPlayerMom.lastTurn }
      : { ...curPlayerMom };

  return {
    ...state,
    rivalYeastTurnMetrics: {
      upkeepPaid: yeastUpkeepRes.upkeepPaid,
      starvedCount: yeastUpkeepRes.starvedKeys.length,
      starvedKeys: yeastUpkeepRes.starvedKeys,
      dryMoistureDrained: 0,
      expiredKeys: rivalTickRes.expired.map((e) => e.key),
      blockedKeys: rivalTickRes.blocked.map((b) => b.key),
    },
    lastExpiredYeast: allExpired,
    lastBlockedYeast: rivalTickRes.blocked,
    rival: {
      ...state.rival,
      isDrought,
      droughtTurns,
      lastDroughtLostKey,
      conquestsThisTurn: 0,
      yeastSpreadThisTurn: 0,
      fermentedThisTurn: false,
      enzymesBoughtThisTurn: 0,
      mutationsBoughtThisTurn: 0,
      hexesLostTotal: state.rival.hexesLostTotal + lostCountDelta,
      resources: { sugar, moisture, spores },
    },
    hexes: nextHexes,
    nests: nextNests,
    yeastCells: nextYeastCells,
    momentum: {
      player: nextPlayerMom,
      rival: { ...curRivalMom },
    },
    lastRivalSugarMult: mult,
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
    playerYeastSpreadThisTurn: 0,
    playerFermentedThisTurn: false,
    playerCapitalCoord: { ...playerCapitalCoord },
    playerCapitalKey: hexKey(playerCapitalCoord.q, playerCapitalCoord.r),
    playerTraits: playerStartTrait ? [playerStartTrait] : [],
    enzymes: [],
    enzymesBoughtThisTurn: 0,
    mutations: { spread: 0, invade: 0, endure: 0 },
    mutationsBoughtThisTurn: 0,
    playerHexesLostToConquest: 0,
    playerHexesLostToBacteria: 0,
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
      },
      conquestsThisTurn: 0,
      yeastSpreadThisTurn: 0,
      fermentedThisTurn: false,
      capitalCoord: { ...rivalCapitalCoord },
      capitalKey: hexKey(rivalCapitalCoord.q, rivalCapitalCoord.r),
      traits: rivalStartTrait ? [rivalStartTrait] : [],
      enzymes: [],
      enzymesBoughtThisTurn: 0,
      mutations: { spread: 0, invade: 0, endure: 0 },
      mutationsBoughtThisTurn: 0,
      hexesLostToConquest: 0,
      hexesLostToBacteria: 0,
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
    },
    nests: nests.map((n) => ({ ...n })),
    swarms: [],
    nextSwarmSeq: 1,
    yeastCells: [],
    nextYeastSeq: 1,
    playerYeastTurnMetrics: {
      upkeepPaid: 0,
      starvedCount: 0,
      starvedKeys: [],
      dryMoistureDrained: 0,
    },
    rivalYeastTurnMetrics: {
      upkeepPaid: 0,
      starvedCount: 0,
      starvedKeys: [],
      dryMoistureDrained: 0,
    },
    lastBrushKilledYeast: [],
    nestsDestroyed: 0,
    lastEvent: null,
    lastTurnEffects: {
      id: 0,
      swarmMoves: [],
      eatenHexKeys: [],
    },
    lastEvolutionEvent: null,
    lastFermentEvent: null,
    momentum: {
      player: { ...DEFAULT_MOMENTUM },
      rival: { ...DEFAULT_MOMENTUM },
    },
    lastRivalSugarMult: 1,
  };
  return applyStartOfTurn(baseState);
}

export function buyTraitForColony(
  state: GameState,
  colony: ColonyId,
  trait: TraitId
): GameState {
  if (state.isGameOver) return state;
  if (isTraitRemovedFromTree(trait)) return state;
  if (hasColonyTrait(state, colony, trait)) return state;
  const traitDef = CONFIG.traits[trait];
  if (
    traitDef.tier === 1 &&
    traitDef.path !== 'digestion' &&
    !hasColonyCoreUnlocked(state, colony)
  ) {
    return state;
  }
  if (traitDef.tier === 2) {
    if (getLockedByTier2Trait(state, colony, trait) !== null) {
      return state;
    }
    if (!isPathTier2Unlocked(state, colony, traitDef.path)) {
      return state;
    }
  }

  const cost = getTraitCurrentCost(state, colony, trait);
  const currentSpores =
    colony === 'player' ? state.resources.spores : state.rival.resources.spores;
  if (currentSpores < cost) return state;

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
      sporesSpent: (state.sporesSpent ?? 0) + cost,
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
      sporesSpent: (state.rival.sporesSpent ?? 0) + cost,
    },
    lastEvent: `${rivalName} evolved ${traitDef.name}`,
    lastEvolutionEvent: evolutionEvent,
  };
}

export function buyTrait(state: GameState, trait: TraitId): GameState {
  return buyTraitForColony(state, 'player', trait);
}

export function canBuyEnzymeForColony(
  state: GameState,
  colony: ColonyId,
  enzyme: EnzymeId
): boolean {
  if (state.isGameOver) return false;
  if (hasColonyEnzyme(state, colony, enzyme)) return false;
  if (getEnzymesBoughtThisTurn(state, colony) >= CONFIG.enzymesPerTurn) {
    return false;
  }
  const currentSpores =
    colony === 'player' ? state.resources.spores : state.rival.resources.spores;
  return currentSpores >= getEnzymeCost(state, colony);
}

export function canBuyEnzyme(state: GameState, enzyme: EnzymeId): boolean {
  return canBuyEnzymeForColony(state, 'player', enzyme);
}

export function buyEnzymeForColony(
  state: GameState,
  colony: ColonyId,
  enzyme: EnzymeId
): GameState {
  if (!canBuyEnzymeForColony(state, colony, enzyme)) return state;
  const def = CONFIG.enzymes[enzyme];
  const cost = getEnzymeCost(state, colony);
  const currentEnzymes = getColonyEnzymes(state, colony);
  const boughtThisTurn = getEnzymesBoughtThisTurn(state, colony);

  if (colony === 'player') {
    return {
      ...state,
      enzymes: [...currentEnzymes, enzyme],
      enzymesBoughtThisTurn: boughtThisTurn + 1,
      resources: {
        ...state.resources,
        spores: state.resources.spores - cost,
      },
      sporesSpent: (state.sporesSpent ?? 0) + cost,
      lastEvent: `Released ${def.name}`,
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    rival: {
      ...state.rival,
      enzymes: [...currentEnzymes, enzyme],
      enzymesBoughtThisTurn: boughtThisTurn + 1,
      resources: {
        ...state.rival.resources,
        spores: state.rival.resources.spores - cost,
      },
      sporesSpent: (state.rival.sporesSpent ?? 0) + cost,
    },
    lastEvent: `${rivalName} released ${def.name}`,
  };
}

export function buyEnzyme(state: GameState, enzyme: EnzymeId): GameState {
  return buyEnzymeForColony(state, 'player', enzyme);
}

export function canBuyMutationForColony(
  state: GameState,
  colony: ColonyId,
  path: MutationPath
): boolean {
  if (state.isGameOver) return false;
  if (!isMutationUnlocked(state, colony, path)) return false;
  const level = getMutationLevel(state, colony, path);
  if (level >= CONFIG.mutationMaxLevel) return false;
  if (getMutationsBoughtThisTurn(state, colony) >= CONFIG.mutationsPerTurn) {
    return false;
  }
  const cost = getMutationCost(level);
  const spores =
    colony === 'player' ? state.resources.spores : state.rival.resources.spores;
  return spores >= cost;
}

export function canBuyMutation(state: GameState, path: MutationPath): boolean {
  return canBuyMutationForColony(state, 'player', path);
}

export function buyMutationForColony(
  state: GameState,
  colony: ColonyId,
  path: MutationPath
): GameState {
  if (!canBuyMutationForColony(state, colony, path)) return state;
  const def = CONFIG.mutations[path];
  const currentMutations = getColonyMutations(state, colony);
  const currentLevel = currentMutations[path];
  const nextLevel = currentLevel + 1;
  const cost = getMutationCost(currentLevel);
  const boughtThisTurn = getMutationsBoughtThisTurn(state, colony);
  const nextMutations: ColonyMutations = {
    ...currentMutations,
    [path]: nextLevel,
  };

  if (colony === 'player') {
    return {
      ...state,
      mutations: nextMutations,
      mutationsBoughtThisTurn: boughtThisTurn + 1,
      resources: {
        ...state.resources,
        spores: state.resources.spores - cost,
      },
      sporesSpent: (state.sporesSpent ?? 0) + cost,
      lastEvent: `Mutated: ${def.name} ${nextLevel}`,
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    rival: {
      ...state.rival,
      mutations: nextMutations,
      mutationsBoughtThisTurn: boughtThisTurn + 1,
      resources: {
        ...state.rival.resources,
        spores: state.rival.resources.spores - cost,
      },
      sporesSpent: (state.rival.sporesSpent ?? 0) + cost,
    },
    lastEvent: `${rivalName} mutated: ${def.name} ${nextLevel}`,
  };
}

export function buyMutation(state: GameState, path: MutationPath): GameState {
  return buyMutationForColony(state, 'player', path);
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

  const nextHexes = cloneHexMapForOneHex(state.hexes, key);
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
  // A Morsel is a one-time find: Spores for the first mold that reaches it
  const morselSpores =
    nextTarget.terrain === 'morsel' && !nextTarget.morselEaten
      ? CONFIG.morselSporeReward
      : 0;
  if (morselSpores > 0) nextTarget.morselEaten = true;

  if (colony === 'player') {
    return {
      ...state,
      isGameOver: domWinner !== null ? true : state.isGameOver,
      gameOverReason: domWinner !== null ? 'domination' : state.gameOverReason,
      winner: domWinner ?? state.winner,
      resources: {
        ...state.resources,
        sugar: state.resources.sugar - cost,
        spores: state.resources.spores + morselSpores,
      },
      hexes: nextHexes,
      nests: nextNests,
      lastEvent: wasCrust
        ? 'Etched Crust into Crumb'
        : morselSpores > 0
          ? `Claimed ${terrainName} +${morselSpores} Spores`
          : `Claimed ${terrainName}`,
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
        spores: state.rival.resources.spores + morselSpores,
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
  const attackerMold = getColonyMold(state, attacker);
  const defenderMold = getColonyMold(state, defender);
  const cost = getConquestCostForHex(state, attacker, key);
  const currentSugar =
    attacker === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  if (currentSugar < cost) return state;

  const nextHexes = cloneHexMapForOneHex(state.hexes, key);
  const nextTarget = nextHexes.get(key);
  if (!nextTarget) return state;

  // Update Neurospora Momentum streak on conquest action
  const prevPlayerMom = getColonyMomentum(state, 'player');
  const prevRivalMom = getColonyMomentum(state, 'rival');
  const nextMomentum: Record<ColonyId, MomentumState> = {
    player: { ...prevPlayerMom },
    rival: { ...prevRivalMom },
  };
  if (attackerMold === 'neurospora') {
    const cur = nextMomentum[attacker];
    if (cur.lastTurn !== state.turn) {
      nextMomentum[attacker] = {
        streak: cur.lastTurn === state.turn - 1 ? cur.streak + 1 : 1,
        lastTurn: state.turn,
      };
    }
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;

  // Cladosporium Fortress: non-Capital hexes take 2 hits to fall (first hit marks Damaged)
  const isFirstHitOnCladosporium =
    defenderMold === 'cladosporium' &&
    !nextTarget.isCapital &&
    !isHexDamagedBy(state, nextTarget, attacker);

  if (isFirstHitOnCladosporium) {
    nextTarget.damagedBy = attacker;
    nextTarget.damagedTurn = state.turn;

    if (attacker === 'player') {
      return {
        ...state,
        playerConquestsThisTurn: state.playerConquestsThisTurn + 1,
        resources: {
          ...state.resources,
          sugar: state.resources.sugar - cost,
        },
        hexes: nextHexes,
        momentum: nextMomentum,
        lastEvent: `Damaged ${CONFIG.terrains[nextTarget.terrain].name} (1 more hit to conquer)`,
      };
    }

    return {
      ...state,
      rival: {
        ...state.rival,
        conquestsThisTurn: state.rival.conquestsThisTurn + 1,
        resources: {
          ...state.rival.resources,
          sugar: state.rival.resources.sugar - cost,
        },
      },
      hexes: nextHexes,
      momentum: nextMomentum,
      lastEvent: `${rivalName} damaged your hex (1 more hit to fall)`,
    };
  }

  const capturedEnemyCapital =
    nextTarget.isCapital && nextTarget.capitalOf !== attacker;

  setHexOwner(nextTarget, attacker);
  nextTarget.settledBy = attacker;
  nextTarget.settledTurn = state.turn;
  if (attacker === 'player') {
    nextTarget.lostToPlayerTurn = state.turn;
  } else {
    nextTarget.conqueredByRivalTurn = state.turn;
  }
  const prevFlips = nextTarget.flipTurns ?? [];
  nextTarget.flipTurns = [
    ...prevFlips.filter((t) => t >= state.turn - 12),
    state.turn,
  ];
  nextTarget.district = null;

  // Remove any yeast cell on the conquered hex right away (e.g. attacker's Leech or legacy defender yeast)
  const nextYeastCells = state.yeastCells
    .filter((c) => c.key !== key)
    .map((c) => ({ ...c }));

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
      momentum: nextMomentum,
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
    momentum: nextMomentum,
    lastEvent: capturedEnemyCapital
      ? `${rivalName} captured your Capital`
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

  const nextHexes = cloneHexMapForOneHex(state.hexes, key);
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

export function spreadYeastForColony(
  state: GameState,
  colony: ColonyId,
  key: string,
  strain: YeastStrain | null = getYeastTypeForHex(state, colony, key)
): GameState {
  if (strain === null || !canSpreadYeastForColony(state, colony, key, strain)) {
    return state;
  }
  const hex = state.hexes.get(key);
  if (!hex) return state;

  const newCell: YeastCell = {
    id: `yeast-${state.nextYeastSeq}`,
    owner: colony,
    strain,
    q: hex.q,
    r: hex.r,
    key: hex.key,
    hp: CONFIG.yeastMaxHp,
    maxHp: CONFIG.yeastMaxHp,
    turnsLeft: getYeastMaxLifespan(strain),
    createdSeq: state.nextYeastSeq,
  };

  const strainLabel = strain === 'biofilm' ? 'Biofilm' : 'Leech Yeast';

  if (colony === 'player') {
    return {
      ...state,
      resources: {
        ...state.resources,
        sugar: state.resources.sugar - CONFIG.yeastSpreadCost,
      },
      playerYeastSpreadThisTurn: state.playerYeastSpreadThisTurn + 1,
      yeastCells: [...state.yeastCells, newCell],
      nextYeastSeq: state.nextYeastSeq + 1,
      lastEvent:
        strain === 'biofilm'
          ? 'Placed Biofilm on your border'
          : `Placed ${strainLabel} on enemy border`,
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    rival: {
      ...state.rival,
      resources: {
        ...state.rival.resources,
        sugar: state.rival.resources.sugar - CONFIG.yeastSpreadCost,
      },
      yeastSpreadThisTurn: state.rival.yeastSpreadThisTurn + 1,
    },
    yeastCells: [...state.yeastCells, newCell],
    nextYeastSeq: state.nextYeastSeq + 1,
    lastEvent: `${rivalName} placed ${strainLabel}`,
  };
}

export function spreadYeast(
  state: GameState,
  key: string,
  strain?: YeastStrain
): GameState {
  return spreadYeastForColony(state, 'player', key, strain);
}

/** @deprecated yeast cannot be attacked (Yeast 3.1); returns the state unchanged. */
export function killEnemyYeast(state: GameState, _key: string): GameState {
  return state;
}

export function fermentForColony(
  state: GameState,
  colony: ColonyId
): GameState {
  if (!canFermentForColony(state, colony)) return state;

  const nextFermentId = (state.lastFermentEvent?.id ?? 0) + 1;
  const fermentEvent: FermentEvent = {
    id: nextFermentId,
    colony,
  };

  if (colony === 'player') {
    return {
      ...state,
      playerFermentedThisTurn: true,
      resources: {
        ...state.resources,
        sugar: state.resources.sugar - CONFIG.fermentSugarCost,
        spores: state.resources.spores + CONFIG.fermentSporeGain,
      },
      lastEvent: `Fermented ${CONFIG.fermentSugarCost} Sugar into +${CONFIG.fermentSporeGain} Spores`,
      lastFermentEvent: fermentEvent,
    };
  }

  const rivalName = CONFIG.molds[state.rival.mold].name;
  return {
    ...state,
    rival: {
      ...state.rival,
      fermentedThisTurn: true,
      resources: {
        ...state.rival.resources,
        sugar: state.rival.resources.sugar - CONFIG.fermentSugarCost,
        spores: state.rival.resources.spores + CONFIG.fermentSporeGain,
      },
    },
    lastEvent: `${rivalName} fermented Sugar into Spores`,
    lastFermentEvent: fermentEvent,
  };
}

export function ferment(state: GameState): GameState {
  return fermentForColony(state, 'player');
}

export function attackBacteriaForColony(
  state: GameState,
  colony: ColonyId,
  key: string
): GameState {
  if (!canAttackHexForColony(state, colony, key)) return state;
  const attackCost = getBacteriaAttackCostForColony(state, colony);
  const currentSugar =
    colony === 'player' ? state.resources.sugar : state.rival.resources.sugar;
  if (currentSugar < attackCost) return state;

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
        sugar: state.resources.sugar - attackCost,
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
        sugar: state.rival.resources.sugar - attackCost,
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
export function runBacteriaPhase(
  state: GameState,
  options?: { forbidNestSpawn?: boolean }
): GameState {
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
  let playerHexesLostToBacteria = state.playerHexesLostToBacteria;
  let rivalHexesLostToBacteria = state.rival.hexesLostToBacteria;
  let playerHexesLostTotal = state.playerHexesLostTotal;
  let rivalHexesLostTotal = state.rival.hexesLostTotal;

  const swarmMoves: SwarmMoveEvent[] = [];
  const eatenHexKeys: string[] = [];

  let priorityEvent: string | null = null;
  let minorEvent: string | null = null;

  const swarmKiller = new Map<string, ColonyId>();
  const nestKiller = new Map<string, ColonyId>();

  // (a) Brush damage: every Brush and both Capitals damage swarms and nests within range
  // (range 1, or antibioticHaloRange with Antibiotic Halo), dealing 1 damage (or 2 with Antibiotic Surge).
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
      // If the eaten hex had any yeast cell on it, it dies.
      nextYeastCells = nextYeastCells.filter((c) => c.key !== eatTarget.key);

      if (victimOwner === 'player') {
        playerHexesLostToBacteria += 1;
        playerHexesLostTotal += 1;
      } else if (victimOwner === 'rival') {
        rivalHexesLostToBacteria += 1;
        rivalHexesLostTotal += 1;
      }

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
      playerHexesLostToBacteria,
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
        hexesLostToBacteria: rivalHexesLostToBacteria,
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
  if (!options?.forbidNestSpawn) {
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
  }

  const preserveRivalHighlight =
    state.lastEvent === `${rivalName} conquered a hex` ||
    state.lastEvent === `${rivalName} destroyed a nest` ||
    (state.lastEvent !== null &&
      (state.lastEvent.startsWith(`${rivalName} evolved `) ||
        state.lastEvent.startsWith(`${rivalName} released `) ||
        state.lastEvent.startsWith(`${rivalName} mutated: `)));

  return {
    ...state,
    playerHexesLostToBacteria,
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
      hexesLostToBacteria: rivalHexesLostToBacteria,
      hexesLostTotal: rivalHexesLostTotal,
      nestsDestroyed: rivalNestsDestroyed,
    },
    hexes: nextHexes,
    nests: nextNests,
    swarms: nextSwarms,
    nextSwarmSeq,
    yeastCells: nextYeastCells,
    lastBrushKilledYeast: [],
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
 * 2. If turn limit is reached, trigger Time victory using Score = all Spores made + 10 * hexes (tie goes to player)
 * 3. Otherwise advance to next turn and apply player's start-of-turn income/upkeep/drought
 */
export function finishTurnAfterRival(
  state: GameState,
  options?: { forbidNestSpawn?: boolean }
): GameState {
  if (state.isGameOver) return state;

  // Rival's turn just ended: count down rival's Biofilms (dies at END of owner's turn)
  const endHexes = cloneHexMap(state.hexes);
  const rivalBiofilmRes = applyEndOfTurnBiofilmDecay(
    state.yeastCells,
    endHexes,
    'rival',
    state.turn
  );
  const stateAfterRivalBiofilm: GameState = {
    ...state,
    hexes: endHexes,
    yeastCells: rivalBiofilmRes.nextYeastCells,
    lastExpiredYeast: rivalBiofilmRes.expired,
  };

  // On Leftovers and Cutting Board, check domination at the end of each full round (after the rival's turn)
  if (CONFIG.maps[stateAfterRivalBiofilm.mapType].checkDominationAtRoundEnd) {
    const domWinner = checkDominationWinner(
      stateAfterRivalBiofilm.hexes,
      stateAfterRivalBiofilm.mapType
    );
    if (domWinner !== null) {
      return {
        ...stateAfterRivalBiofilm,
        isGameOver: true,
        gameOverReason: 'domination',
        winner: domWinner,
      };
    }
  }

  const afterBacteria = runBacteriaPhase(stateAfterRivalBiofilm, options);
  if (afterBacteria.isGameOver) {
    return afterBacteria;
  }

  if (afterBacteria.turn >= CONFIG.turnLimit) {
    const playerScore = getColonyScoreBreakdown(afterBacteria, 'player').total;
    const rivalScore = getColonyScoreBreakdown(afterBacteria, 'rival').total;
    const winner: ColonyId = playerScore >= rivalScore ? 'player' : 'rival';
    return {
      ...afterBacteria,
      isGameOver: true,
      gameOverReason: 'time_up',
      winner,
    };
  }

  return applyStartOfTurn(
    {
      ...afterBacteria,
      turn: afterBacteria.turn + 1,
    },
    rivalBiofilmRes.expired
  );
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
  yeastCells: readonly YeastCell[] = [],
  playerEnzymes: readonly EnzymeId[] = [],
  rivalEnzymes: readonly EnzymeId[] = [],
  /** The board, so a building next to another of its kind shows its bonus too. */
  hexes?: Map<string, HexTile>
): string[] {
  const effectiveColony: ColonyId = hex.owner === 'rival' ? 'rival' : 'player';
  const effectiveTraits =
    effectiveColony === 'rival' ? rivalTraits : playerTraits;
  const effectiveMold = effectiveColony === 'rival' ? rivalMold : playerMold;
  const effectiveEnzymes =
    effectiveColony === 'rival' ? rivalEnzymes : playerEnzymes;
  const capitalMatch = hex.isCapital && hex.owner === hex.capitalOf;
  // A free hex shows what it would give the player, so an enemy Leech beside it counts too
  const leeched = isHexLeechedByEnemy(yeastCells, effectiveColony, hex);

  let sugar = capitalMatch ? CONFIG.capitalBonus.sugar : 0;
  let moisture = capitalMatch ? CONFIG.capitalBonus.moisture : 0;
  let spores = capitalMatch ? CONFIG.capitalBonus.spores : 0;

  const baseYield = getTerrainYieldForColony(
    effectiveColony,
    hex.terrain,
    effectiveTraits,
    effectiveMold,
    effectiveEnzymes
  );
  let hexSugar = baseYield.sugar;
  let hexMoisture = baseYield.moisture;
  let hexSpores = baseYield.spores;

  if (hex.district) {
    const dy = hexes
      ? getDistrictYieldOnHex(hexes, hex, hex.district, effectiveTraits)
      : getDistrictYield(hex.district, hex.terrain, effectiveTraits);
    hexSugar += dy.sugar;
    hexMoisture += dy.moisture;
    hexSpores += dy.spores;
  }

  if (leeched) {
    const enemyTraits =
      effectiveColony === 'rival' ? playerTraits : rivalTraits;
    const factor = enemyTraits.includes('osmotic_yeast')
      ? CONFIG.yeastStrongLeechFactor
      : CONFIG.yeastLeechFactor;
    hexSugar = Math.floor(hexSugar * factor);
    hexMoisture = Math.floor(hexMoisture * factor);
    hexSpores = Math.floor(hexSpores * factor);
  }

  sugar += hexSugar;
  moisture += hexMoisture;
  spores += hexSpores;

  const parts: string[] = [];
  if (sugar > 0) parts.push(`+${sugar} Sugar`);
  if (moisture > 0) parts.push(`+${moisture} Moisture`);
  if (spores > 0) parts.push(`+${spores} Spores`);
  return parts;
}
