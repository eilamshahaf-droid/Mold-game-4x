import {
  AxialCoord,
  BacteriaNest,
  BacteriaSwarm,
  CONFIG,
  ColonyId,
  DistrictType,
  EnzymeId,
  HEX_DIRECTIONS,
  HexTile,
  MoldId,
  TraitId,
  YeastCell,
  getDistrictYield,
  getTerrainYieldForColony,
  getYeastMaxLifespan,
  hexKey,
  isHexLeechedByEnemy,
} from './rules';
import {
  SQRT3,
  TERRAIN_WORLD_HALF,
  UNIT_CORNERS,
  axialToPixel,
  createFeatureRng,
  hashHexSeed,
} from './drawTerrain';

export { renderStaticMoldCanvas } from './moldLayer';
export { drawMoldPatchPreview } from './moldPreview';

export interface SporeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  radius: number;
  phase: number;
  owner: ColonyId;
  kind: 'dust' | 'puff';
  intensity: number;
}

export interface ConidiaCloud {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  radius: number;
  phase: number;
  owner: ColonyId;
}

export interface EvolutionPulseAnim {
  colony: ColonyId;
  startTime: number;
}

export interface VoidSpeck {
  x: number;
  y: number;
  r: number;
  alpha: number;
  warm: boolean;
}

interface ColonyPalette {
  baseInner: string;
  baseMid: string;
  baseOuterZero: string;
  rootRgb: string;
  tuftTipRgb: string;
  tuftMidRgb: string;
  tuftEdgeRgb: string;
  tuftOuterZero: string;
  spillTipRgb: string;
  spillMidRgb: string;
  spillEdgeRgb: string;
  spillOuterZero: string;
  bristleBaseRgb: string;
  bristleTipRgb: string;
  filBaseRgb: string;
  filTipBrightRgb: string;
  filTipMidRgb: string;
  speckBrightRgb: string;
  speckMidRgb: string;
  threadGlowRgb: string;
  threadCoreRgb: string;
  threadCapillaryRgb: string;
  rimShadowColor: string;
  rimOuterRgb: string;
  rimSheenShadow: string;
  rimSheenRgb: string;
  domeShadow: string;
  domeHaloRgb: string;
  domeFringeLit: string;
  domeFringeDark: string;
  domeStops: readonly [string, string, string, string];
  domePuffRgb: string;
  domeDropShadow: string;
  domeDropStops: readonly [string, string, string, string];
  distShadow: string;
  distStalkDark: string;
  distStalkLight: string;
  distBeadStops: readonly [string, string, string];
  distRimStops: readonly [string, string, string];
  distBasinStops: readonly [string, string, string];
  distDropShadow: string;
  distDropStops: readonly [string, string, string, string];
  distRayStroke: string;
  distSporeBeadStops: readonly [string, string, string];
  distHubStops: readonly [string, string, string];
  distBristleDark: string;
  distBristleLit: string;
  distBristleMid: string;
  distBristleTip: string;
  distBulbStops: readonly [string, string, string];
  sporeCoreRgb: string;
  sporeHaloRgb: string;
  cloudRgb: string;
  contrastOutlineRgba?: string;
  rimBoost?: number;
  baseOpacityBoost?: number;
}

const MOLD_PALETTES: Record<MoldId, ColonyPalette> = {
  penicillium: {
    baseInner: '12, 168, 162',
    baseMid: '7, 118, 118',
    baseOuterZero: 'rgba(5, 82, 86, 0)',
    rootRgb: '5, 88, 90',
    tuftTipRgb: '132, 255, 240',
    tuftMidRgb: '22, 224, 198',
    tuftEdgeRgb: '10, 152, 144',
    tuftOuterZero: 'rgba(8, 118, 116, 0)',
    spillTipRgb: '116, 252, 236',
    spillMidRgb: '20, 218, 194',
    spillEdgeRgb: '8, 134, 132',
    spillOuterZero: 'rgba(6, 102, 104, 0)',
    bristleBaseRgb: '9, 132, 128',
    bristleTipRgb: '174, 255, 245',
    filBaseRgb: '8, 126, 124',
    filTipBrightRgb: '168, 255, 244',
    filTipMidRgb: '42, 238, 212',
    speckBrightRgb: '206, 255, 248',
    speckMidRgb: '74, 246, 224',
    threadGlowRgb: '160, 255, 240',
    threadCoreRgb: '226, 255, 250',
    threadCapillaryRgb: '202, 255, 248',
    rimShadowColor: '#19e3c2',
    rimOuterRgb: '25, 227, 194',
    rimSheenShadow: 'rgba(132, 255, 240, 0.7)',
    rimSheenRgb: '156, 255, 244',
    domeShadow: 'rgba(5, 14, 14, 0.52)',
    domeHaloRgb: '25, 227, 194',
    domeFringeLit: 'rgba(182, 255, 245, 0.65)',
    domeFringeDark: 'rgba(18, 170, 148, 0.55)',
    domeStops: ['#dcfff9', '#38f0d4', '#12b69e', '#086357'],
    domePuffRgb: '235, 255, 252',
    domeDropShadow: 'rgba(6, 36, 32, 0.45)',
    domeDropStops: ['#fff3bf', '#f59e0b', '#9a3412', '#fbbf24'],
    distShadow: 'rgba(4, 18, 16, 0.42)',
    distStalkDark: 'rgba(6, 38, 34, 0.65)',
    distStalkLight: '#7bf8e4',
    distBeadStops: ['#e8fffb', '#25e8c8', '#086b5c'],
    distRimStops: ['#ddfff9', '#30e5c8', '#09675a'],
    distBasinStops: ['#074840', '#0f7a6d', '#4cebd3'],
    distDropShadow: 'rgba(4, 28, 26, 0.48)',
    distDropStops: ['#ffffff', '#aafbf0', '#14b8a6', '#8cfced'],
    distRayStroke: 'rgba(130, 255, 238, 0.65)',
    distSporeBeadStops: ['#f0fffc', '#3ef2d6', '#097364'],
    distHubStops: ['#ffffff', '#2ae8ca', '#075e52'],
    distBristleDark: 'rgba(5, 34, 30, 0.55)',
    distBristleLit: '#b4fff4',
    distBristleMid: '#35e8cc',
    distBristleTip: '#e8fffc',
    distBulbStops: ['#c6fff6', '#19e3c2', '#085e52'],
    sporeCoreRgb: '218, 255, 248',
    sporeHaloRgb: '25, 227, 194',
    cloudRgb: '198, 255, 246',
  },
  neurospora: {
    baseInner: '218, 76, 12',
    baseMid: '154, 42, 6',
    baseOuterZero: 'rgba(110, 26, 4, 0)',
    rootRgb: '124, 30, 4',
    tuftTipRgb: '255, 206, 148',
    tuftMidRgb: '255, 106, 26',
    tuftEdgeRgb: '198, 60, 10',
    tuftOuterZero: 'rgba(148, 36, 4, 0)',
    spillTipRgb: '255, 196, 134',
    spillMidRgb: '255, 106, 26',
    spillEdgeRgb: '184, 52, 8',
    spillOuterZero: 'rgba(136, 32, 4, 0)',
    bristleBaseRgb: '176, 48, 6',
    bristleTipRgb: '255, 214, 162',
    filBaseRgb: '166, 44, 6',
    filTipBrightRgb: '255, 214, 160',
    filTipMidRgb: '255, 122, 38',
    speckBrightRgb: '255, 228, 188',
    speckMidRgb: '255, 132, 54',
    threadGlowRgb: '255, 152, 86',
    threadCoreRgb: '255, 228, 200',
    threadCapillaryRgb: '255, 196, 146',
    rimShadowColor: '#ff6a1a',
    rimOuterRgb: '255, 106, 26',
    rimSheenShadow: 'rgba(255, 178, 120, 0.7)',
    rimSheenRgb: '255, 204, 156',
    domeShadow: 'rgba(22, 8, 2, 0.56)',
    domeHaloRgb: '255, 106, 26',
    domeFringeLit: 'rgba(255, 210, 164, 0.72)',
    domeFringeDark: 'rgba(196, 62, 10, 0.6)',
    domeStops: ['#fff0dc', '#ff8538', '#e64d08', '#802102'],
    domePuffRgb: '255, 232, 206',
    domeDropShadow: 'rgba(46, 14, 4, 0.5)',
    domeDropStops: ['#fff5cc', '#ff6a1a', '#7f1d1d', '#fb923c'],
    distShadow: 'rgba(24, 8, 2, 0.45)',
    distStalkDark: 'rgba(62, 18, 4, 0.68)',
    distStalkLight: '#ffc18c',
    distBeadStops: ['#fff1e0', '#ff7b29', '#8a2504'],
    distRimStops: ['#ffeedb', '#ff7f30', '#8c2804'],
    distBasinStops: ['#5e1804', '#a83408', '#ff9b54'],
    distDropShadow: 'rgba(42, 12, 4, 0.5)',
    distDropStops: ['#ffffff', '#ffe0b8', '#f97316', '#ffd29e'],
    distRayStroke: 'rgba(255, 186, 128, 0.68)',
    distSporeBeadStops: ['#fff4e6', '#ff873b', '#962b04'],
    distHubStops: ['#ffffff', '#ff7624', '#7a2003'],
    distBristleDark: 'rgba(54, 16, 4, 0.58)',
    distBristleLit: '#ffd4a8',
    distBristleMid: '#ff7d30',
    distBristleTip: '#fff2e2',
    distBulbStops: ['#ffe2c4', '#ff6a1a', '#7c2004'],
    sporeCoreRgb: '255, 232, 204',
    sporeHaloRgb: '255, 106, 26',
    cloudRgb: '255, 214, 178',
  },
  fusarium: {
    baseInner: '176, 30, 124',
    baseMid: '104, 16, 86',
    baseOuterZero: 'rgba(64, 10, 62, 0)',
    rootRgb: '68, 12, 78',
    tuftTipRgb: '255, 176, 224',
    tuftMidRgb: '224, 52, 154',
    tuftEdgeRgb: '132, 20, 108',
    tuftOuterZero: 'rgba(84, 12, 76, 0)',
    spillTipRgb: '255, 168, 220',
    spillMidRgb: '224, 52, 154',
    spillEdgeRgb: '126, 20, 104',
    spillOuterZero: 'rgba(78, 12, 72, 0)',
    bristleBaseRgb: '116, 18, 96',
    bristleTipRgb: '255, 188, 230',
    filBaseRgb: '108, 16, 92',
    filTipBrightRgb: '255, 194, 234',
    filTipMidRgb: '234, 72, 168',
    speckBrightRgb: '255, 214, 240',
    speckMidRgb: '238, 86, 176',
    threadGlowRgb: '240, 114, 196',
    threadCoreRgb: '255, 224, 244',
    threadCapillaryRgb: '248, 166, 222',
    rimShadowColor: '#e0349a',
    rimOuterRgb: '224, 52, 154',
    rimSheenShadow: 'rgba(255, 168, 224, 0.72)',
    rimSheenRgb: '255, 188, 232',
    domeShadow: 'rgba(34, 4, 38, 0.58)',
    domeHaloRgb: '224, 52, 154',
    domeFringeLit: 'rgba(255, 194, 234, 0.72)',
    domeFringeDark: 'rgba(138, 22, 108, 0.62)',
    domeStops: ['#ffe4f4', '#f05cb5', '#c22080', '#580d4e'],
    domePuffRgb: '255, 220, 242',
    domeDropShadow: 'rgba(42, 6, 46, 0.52)',
    domeDropStops: ['#ffe8f7', '#e0349a', '#581058', '#f472b6'],
    distShadow: 'rgba(36, 6, 40, 0.48)',
    distStalkDark: 'rgba(72, 12, 68, 0.7)',
    distStalkLight: '#f9a8d4',
    distBeadStops: ['#ffe8f6', '#e0349a', '#6b1058'],
    distRimStops: ['#ffe6f5', '#eb4aa8', '#6e125c'],
    distBasinStops: ['#4a0b42', '#8f196e', '#f472b6'],
    distDropShadow: 'rgba(42, 6, 44, 0.52)',
    distDropStops: ['#ffffff', '#fbcfe8', '#db2777', '#f9a8d4'],
    distRayStroke: 'rgba(255, 172, 226, 0.68)',
    distSporeBeadStops: ['#fff0f9', '#ec4899', '#70125d'],
    distHubStops: ['#ffffff', '#e0349a', '#5e0e4e'],
    distBristleDark: 'rgba(66, 10, 62, 0.6)',
    distBristleLit: '#fbcfe8',
    distBristleMid: '#e84da7',
    distBristleTip: '#fff0f8',
    distBulbStops: ['#ffd9ef', '#e0349a', '#620e52'],
    sporeCoreRgb: '255, 218, 242',
    sporeHaloRgb: '224, 52, 154',
    cloudRgb: '252, 196, 232',
  },
  aspergillus: {
    baseInner: '26, 22, 24',
    baseMid: '14, 12, 16',
    baseOuterZero: 'rgba(10, 9, 12, 0)',
    rootRgb: '8, 7, 10',
    tuftTipRgb: '56, 48, 36',
    tuftMidRgb: '24, 21, 22',
    tuftEdgeRgb: '14, 12, 15',
    tuftOuterZero: 'rgba(10, 9, 12, 0)',
    spillTipRgb: '68, 56, 32',
    spillMidRgb: '24, 20, 20',
    spillEdgeRgb: '14, 12, 14',
    spillOuterZero: 'rgba(10, 8, 10, 0)',
    bristleBaseRgb: '26, 22, 18',
    bristleTipRgb: '242, 182, 50',
    filBaseRgb: '22, 18, 16',
    filTipBrightRgb: '255, 224, 128',
    filTipMidRgb: '242, 182, 50',
    speckBrightRgb: '255, 236, 158',
    speckMidRgb: '242, 182, 50',
    threadGlowRgb: '242, 182, 50',
    threadCoreRgb: '255, 236, 166',
    threadCapillaryRgb: '246, 202, 92',
    rimShadowColor: '#f2b632',
    rimOuterRgb: '242, 182, 50',
    rimSheenShadow: 'rgba(255, 226, 124, 0.85)',
    rimSheenRgb: '255, 236, 156',
    domeShadow: 'rgba(4, 3, 6, 0.68)',
    domeHaloRgb: '242, 182, 50',
    domeFringeLit: 'rgba(255, 224, 126, 0.86)',
    domeFringeDark: 'rgba(168, 114, 18, 0.72)',
    domeStops: ['#4a3f28', '#231e1b', '#141114', '#09080a'],
    domePuffRgb: '242, 182, 50',
    domeDropShadow: 'rgba(8, 6, 4, 0.65)',
    domeDropStops: ['#fff9db', '#f2b632', '#92400e', '#fcd34d'],
    distShadow: 'rgba(4, 3, 6, 0.56)',
    distStalkDark: 'rgba(18, 15, 14, 0.85)',
    distStalkLight: '#fbd36b',
    distBeadStops: ['#fff7d6', '#f2b632', '#8a5808'],
    distRimStops: ['#fff4cc', '#f2b632', '#523406'],
    distBasinStops: ['#161316', '#332814', '#f2b632'],
    distDropShadow: 'rgba(6, 5, 4, 0.6)',
    distDropStops: ['#ffffff', '#fef08a', '#d97706', '#fde047'],
    distRayStroke: 'rgba(248, 202, 86, 0.8)',
    distSporeBeadStops: ['#fffbeb', '#f2b632', '#854d0e'],
    distHubStops: ['#fff9db', '#f2b632', '#382508'],
    distBristleDark: 'rgba(20, 16, 14, 0.8)',
    distBristleLit: '#fde68a',
    distBristleMid: '#f2b632',
    distBristleTip: '#fffbeb',
    distBulbStops: ['#fef08a', '#f2b632', '#422a06'],
    sporeCoreRgb: '255, 240, 174',
    sporeHaloRgb: '242, 182, 50',
    cloudRgb: '250, 214, 116',
    rimBoost: 1.35,
    baseOpacityBoost: 1.25,
  },
  rhizopus: {
    baseInner: '176, 198, 218',
    baseMid: '116, 142, 168',
    baseOuterZero: 'rgba(72, 96, 124, 0)',
    rootRgb: '34, 52, 76',
    tuftTipRgb: '246, 251, 255',
    tuftMidRgb: '223, 231, 238',
    tuftEdgeRgb: '146, 172, 198',
    tuftOuterZero: 'rgba(102, 134, 166, 0)',
    spillTipRgb: '244, 250, 255',
    spillMidRgb: '216, 228, 238',
    spillEdgeRgb: '132, 162, 192',
    spillOuterZero: 'rgba(92, 124, 158, 0)',
    bristleBaseRgb: '98, 126, 156',
    bristleTipRgb: '248, 252, 255',
    filBaseRgb: '112, 144, 176',
    filTipBrightRgb: '252, 254, 255',
    filTipMidRgb: '218, 232, 244',
    speckBrightRgb: '255, 255, 255',
    speckMidRgb: '174, 214, 248',
    threadGlowRgb: '144, 204, 255',
    threadCoreRgb: '244, 250, 255',
    threadCapillaryRgb: '198, 228, 252',
    rimShadowColor: '#7cc4fa',
    rimOuterRgb: '164, 212, 248',
    rimSheenShadow: 'rgba(223, 231, 238, 0.85)',
    rimSheenRgb: '242, 248, 255',
    domeShadow: 'rgba(12, 20, 32, 0.62)',
    domeHaloRgb: '136, 198, 250',
    domeFringeLit: 'rgba(248, 252, 255, 0.85)',
    domeFringeDark: 'rgba(108, 144, 182, 0.68)',
    domeStops: ['#ffffff', '#dfe7ee', '#9eb6cc', '#4b647d'],
    domePuffRgb: '255, 255, 255',
    domeDropShadow: 'rgba(10, 16, 28, 0.56)',
    domeDropStops: ['#546070', '#181c24', '#05070a', '#94a3b8'],
    distShadow: 'rgba(12, 20, 32, 0.54)',
    distStalkDark: 'rgba(26, 38, 56, 0.78)',
    distStalkLight: '#e2ebf2',
    distBeadStops: ['#ffffff', '#cbd8e4', '#475b70'],
    distRimStops: ['#ffffff', '#d6e2ec', '#4e6378'],
    distBasinStops: ['#28384c', '#5e7894', '#dbe8f4'],
    distDropShadow: 'rgba(12, 22, 36, 0.52)',
    distDropStops: ['#ffffff', '#e0f2fe', '#38bdf8', '#bae6fd'],
    distRayStroke: 'rgba(210, 232, 250, 0.82)',
    distSporeBeadStops: ['#64748b', '#1e2430', '#07090d'],
    distHubStops: ['#ffffff', '#cbd9e6', '#3c4e64'],
    distBristleDark: 'rgba(24, 38, 56, 0.72)',
    distBristleLit: '#f8fbff',
    distBristleMid: '#c8d8e6',
    distBristleTip: '#ffffff',
    distBulbStops: ['#f4f9ff', '#cbd8e4', '#465a70'],
    sporeCoreRgb: '246, 252, 255',
    sporeHaloRgb: '132, 198, 252',
    cloudRgb: '226, 240, 252',
    contrastOutlineRgba: 'rgba(16, 28, 46, 0.76)',
  },
  cladosporium: {
    baseInner: '32, 28, 54',
    baseMid: '18, 16, 34',
    baseOuterZero: 'rgba(12, 10, 24, 0)',
    rootRgb: '10, 8, 20',
    tuftTipRgb: '86, 74, 152',
    tuftMidRgb: '36, 30, 68',
    tuftEdgeRgb: '18, 16, 36',
    tuftOuterZero: 'rgba(12, 10, 24, 0)',
    spillTipRgb: '98, 84, 184',
    spillMidRgb: '38, 32, 74',
    spillEdgeRgb: '18, 16, 38',
    spillOuterZero: 'rgba(12, 10, 26, 0)',
    bristleBaseRgb: '28, 24, 58',
    bristleTipRgb: '128, 114, 255',
    filBaseRgb: '26, 22, 54',
    filTipBrightRgb: '166, 154, 255',
    filTipMidRgb: '111, 92, 255',
    speckBrightRgb: '196, 188, 255',
    speckMidRgb: '111, 92, 255',
    threadGlowRgb: '111, 92, 255',
    threadCoreRgb: '202, 196, 255',
    threadCapillaryRgb: '144, 132, 255',
    rimShadowColor: '#6f5cff',
    rimOuterRgb: '111, 92, 255',
    rimSheenShadow: 'rgba(168, 156, 255, 0.85)',
    rimSheenRgb: '188, 180, 255',
    domeShadow: 'rgba(6, 4, 16, 0.68)',
    domeHaloRgb: '111, 92, 255',
    domeFringeLit: 'rgba(176, 166, 255, 0.86)',
    domeFringeDark: 'rgba(62, 48, 148, 0.72)',
    domeStops: ['#4b3f8c', '#26204a', '#16132b', '#0b0917'],
    domePuffRgb: '132, 118, 255',
    domeDropShadow: 'rgba(8, 6, 22, 0.62)',
    domeDropStops: ['#e0dcff', '#6f5cff', '#24186b', '#a598ff'],
    distShadow: 'rgba(6, 4, 18, 0.56)',
    distStalkDark: 'rgba(20, 16, 44, 0.85)',
    distStalkLight: '#a99dff',
    distBeadStops: ['#ebe8ff', '#7c6bff', '#2d2080'],
    distRimStops: ['#e8e4ff', '#6f5cff', '#251a6b'],
    distBasinStops: ['#14102b', '#332875', '#8778ff'],
    distDropShadow: 'rgba(8, 6, 24, 0.6)',
    distDropStops: ['#ffffff', '#ddd6fe', '#6f5cff', '#c4b5fd'],
    distRayStroke: 'rgba(162, 150, 255, 0.82)',
    distSporeBeadStops: ['#f0eeff', '#7a68ff', '#2b1e78'],
    distHubStops: ['#f5f3ff', '#6f5cff', '#241963'],
    distBristleDark: 'rgba(20, 16, 46, 0.8)',
    distBristleLit: '#c9c1ff',
    distBristleMid: '#7664ff',
    distBristleTip: '#f0eeff',
    distBulbStops: ['#d6d0ff', '#6f5cff', '#241966'],
    sporeCoreRgb: '214, 208, 255',
    sporeHaloRgb: '111, 92, 255',
    cloudRgb: '176, 166, 255',
    rimBoost: 1.38,
    baseOpacityBoost: 1.25,
  },
};

// Deterministic glossy bacteria cell seeds for swarms
const SWARM_CELL_SEEDS = Array.from({ length: 14 }, (_, i) => ({
  baseAngle: (i / 14) * Math.PI * 2 + (i % 3) * 0.28,
  baseRadius: i < 2 ? 0.07 : 0.14 + (i % 4) * 0.085,
  freqX: 0.72 + (i % 5) * 0.22,
  freqY: 0.8 + ((i + 2) % 5) * 0.21,
  phaseX: i * 1.91,
  phaseY: i * 2.37 + 0.6,
  len: i % 3 === 0 ? 0.115 : 0.09,
  thick: i % 3 === 0 ? 0.062 : 0.05,
  alt: i % 2 === 1,
}));

export function createVoidSpecks(count: number = 140): VoidSpeck[] {
  const rng = createFeatureRng(987654321);
  const specks: VoidSpeck[] = [];
  for (let i = 0; i < count; i++) {
    specks.push({
      x: (rng() * 2 - 1) * TERRAIN_WORLD_HALF * 1.55,
      y: (rng() * 2 - 1) * TERRAIN_WORLD_HALF * 1.55,
      r: 0.7 + rng() * 1.7,
      alpha: 0.05 + rng() * 0.14,
      warm: rng() > 0.45,
    });
  }
  return specks;
}

/**
 * Draws a single hex's organic living mycelium layer:
 * - Semi-transparent mycelium tint (stronger near Capital, softer near the frontier)
 *   clipped to the shared wobbly hex boundary so neighboring molds stop cleanly at the battle line.
 * - Fine branching hyphae threads across the hex + signature biological mold touches.
 * - Outside unowned outer borders, thin pioneer hyphae threads reach 0.3–0.6 of a hex
 *   into neighboring unowned hexes and fade out smoothly.
 */
/**
 * Draws an owned Counter (bridge) hex as thin curved branching mold threads in the owner's colour
 * stretched across the bare pale stone, never as a full carpet fill.
 */
export function drawCounterBridgeThreads(
  ctx: CanvasRenderingContext2D,
  hex: HexTile,
  hexes: Map<string, HexTile>,
  size: number,
  growth: number,
  colony: ColonyId,
  mold: MoldId
): void {
  const pal = MOLD_PALETTES[mold];
  const { x: cx, y: cy } = axialToPixel(hex.q, hex.r, size);
  const rng = createFeatureRng(hashHexSeed(hex, colony === 'player' ? 439 : 761));

  // Collect edge midpoints facing owned neighbors (so bridge threads naturally span between islands/bridges)
  const anchors: Array<{ x: number; y: number; ang: number }> = [];
  for (let i = 0; i < 6; i++) {
    const dir = HEX_DIRECTIONS[i];
    const n = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
    if (n?.owner === colony) {
      const c1 = UNIT_CORNERS[i];
      const c2 = UNIT_CORNERS[(i + 1) % 6];
      const mx = cx + ((c1.x + c2.x) * 0.5) * size * 0.96;
      const my = cy + ((c1.y + c2.y) * 0.5) * size * 0.96;
      anchors.push({ x: mx, y: my, ang: Math.atan2(my - cy, mx - cx) });
    }
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawBridgeStrand = (
    x0: number,
    y0: number,
    mx: number,
    my: number,
    x1: number,
    y1: number,
    width: number,
    alpha: number
  ) => {
    const t = Math.min(1, growth);
    const ex = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1;
    const ey = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
    const cmx = x0 + (mx - x0) * t;
    const cmy = y0 + (my - y0) * t;

    // Delicate contact shadow on the pale stone so light & bright molds both read clearly
    ctx.strokeStyle = `rgba(28, 22, 16, ${(alpha * 0.34).toFixed(3)})`;
    ctx.lineWidth = width + 1.1;
    ctx.beginPath();
    ctx.moveTo(x0 + 0.9, y0 + 1.2);
    ctx.quadraticCurveTo(cmx + 0.9, cmy + 1.2, ex + 0.9, ey + 1.2);
    ctx.stroke();

    // Rich owner-coloured main hyphal thread
    ctx.strokeStyle = `rgba(${pal.rimOuterRgb}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cmx, cmy, ex, ey);
    ctx.stroke();

    // Fine bright filament core
    ctx.strokeStyle = `rgba(${pal.bristleTipRgb}, ${(alpha * 0.65).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.55, width * 0.45);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cmx, cmy, ex, ey);
    ctx.stroke();
  };

  if (anchors.length >= 2) {
    // Span 2-3 curved braided strands between every pair of adjacent owned anchor edges
    for (let a = 0; a < anchors.length; a++) {
      for (let b = a + 1; b < anchors.length; b++) {
        const p0 = anchors[a];
        const p1 = anchors[b];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const perpX = -dy;
        const perpY = dx;
        const strands = anchors.length === 2 ? 3 : 2;

        for (let s = 0; s < strands; s++) {
          const jitter0 = (rng() - 0.5) * size * 0.16;
          const jitter1 = (rng() - 0.5) * size * 0.16;
          const sx = p0.x + (rng() - 0.5) * 4 + (perpX / (Math.hypot(dx, dy) || 1)) * jitter0;
          const sy = p0.y + (rng() - 0.5) * 4 + (perpY / (Math.hypot(dx, dy) || 1)) * jitter0;
          const ex = p1.x + (rng() - 0.5) * 4 + (perpX / (Math.hypot(dx, dy) || 1)) * jitter1;
          const ey = p1.y + (rng() - 0.5) * 4 + (perpY / (Math.hypot(dx, dy) || 1)) * jitter1;

          const sway = ((s - (strands - 1) * 0.5) * 0.22 + (rng() - 0.5) * 0.16);
          const mx = (sx + ex) * 0.5 + perpX * sway;
          const my = (sy + ey) * 0.5 + perpY * sway;

          drawBridgeStrand(
            sx,
            sy,
            mx,
            my,
            ex,
            ey,
            s === 0 ? 1.55 : 1.05,
            (s === 0 ? 0.86 : 0.62) * growth
          );

          // Occasional delicate side-tendril branching across the stone
          if (rng() < 0.72) {
            const forkAng = Math.atan2(ey - sy, ex - sx) + (rng() > 0.5 ? 1 : -1) * (0.45 + rng() * 0.45);
            const forkLen = size * (0.24 + rng() * 0.22) * growth;
            const fx0 = 0.25 * sx + 0.5 * mx + 0.25 * ex;
            const fy0 = 0.25 * sy + 0.5 * my + 0.25 * ey;
            const fx1 = fx0 + Math.cos(forkAng) * forkLen;
            const fy1 = fy0 + Math.sin(forkAng) * forkLen;
            const fmx = (fx0 + fx1) * 0.5 + (rng() - 0.5) * 6;
            const fmy = (fy0 + fy1) * 0.5 + (rng() - 0.5) * 6;
            drawBridgeStrand(fx0, fy0, fmx, fmy, fx1, fy1, 0.85, 0.48 * growth);
          }
        }
      }
    }
  } else {
    // Bridge tip (1 owned neighbor) or isolated bridge: curved searching threads reaching across the stone
    const root = anchors[0] ?? { x: cx - size * 0.5, y: cy, ang: Math.PI };
    const forwardAng = anchors[0] ? root.ang + Math.PI : rng() * Math.PI * 2;
    const strandCount = 4;

    for (let s = 0; s < strandCount; s++) {
      const spread = (s - (strandCount - 1) * 0.5) * 0.34 + (rng() - 0.5) * 0.2;
      const ang = forwardAng + spread;
      const len = size * (0.95 + rng() * 0.45);
      const sx = root.x + (rng() - 0.5) * 7;
      const sy = root.y + (rng() - 0.5) * 7;
      const ex = sx + Math.cos(ang) * len;
      const ey = sy + Math.sin(ang) * len;
      const perpX = -Math.sin(ang);
      const perpY = Math.cos(ang);
      const bend = (rng() - 0.5) * size * 0.32;
      const mx = (sx + ex) * 0.5 + perpX * bend;
      const my = (sy + ey) * 0.5 + perpY * bend;

      drawBridgeStrand(
        sx,
        sy,
        mx,
        my,
        ex,
        ey,
        s === 1 || s === 2 ? 1.45 : 1.0,
        (s === 1 || s === 2 ? 0.82 : 0.58) * growth
      );

      // Fine searching fork near the tip
      const forkAng = ang + (rng() > 0.5 ? 1 : -1) * (0.35 + rng() * 0.4);
      const forkLen = size * (0.22 + rng() * 0.2) * growth;
      const fx0 = 0.25 * sx + 0.5 * mx + 0.25 * ex;
      const fy0 = 0.25 * sy + 0.5 * my + 0.25 * ey;
      const fx1 = fx0 + Math.cos(forkAng) * forkLen;
      const fy1 = fy0 + Math.sin(forkAng) * forkLen;
      drawBridgeStrand(
        fx0,
        fy0,
        (fx0 + fx1) * 0.5,
        (fy0 + fy1) * 0.5,
        fx1,
        fy1,
        0.8,
        0.46 * growth
      );
    }
  }

  ctx.restore();
}

/**
 * Antibiotic Halo & Antibiotic Surge visual:
 * - Kept faint and clean so terrain and buildings remain the visual focus.
 */
export function drawAntibioticHalos(
  ctx: CanvasRenderingContext2D,
  hexes: Map<string, HexTile>,
  playerTraits: readonly TraitId[],
  rivalTraits: readonly TraitId[],
  camScale: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  now: number,
  reducedMotion: boolean,
  playerMold: MoldId = 'penicillium',
  rivalMold: MoldId = 'neurospora'
): void {
  const playerHasHalo = playerTraits.includes('antibiotic_halo');
  const playerHasSurge = playerTraits.includes('antibiotic_surge');
  const rivalHasHalo = rivalTraits.includes('antibiotic_halo');
  const rivalHasSurge = rivalTraits.includes('antibiotic_surge');

  const size = CONFIG.hexSize;

  ctx.save();
  for (const hex of hexes.values()) {
    if (hex.owner === null) continue;
    if (!hex.isCapital && hex.district !== 'brush') continue;

    const hasHalo = hex.owner === 'player' ? playerHasHalo : rivalHasHalo;
    const hasSurge = hex.owner === 'player' ? playerHasSurge : rivalHasSurge;
    // Always show the clear ring around Brushes (radius 1 -> radius 2 with Antibiotic Halo);
    // show Capital ring once Antibiotic Halo or Antibiotic Surge is owned.
    if (hex.isCapital && !hasHalo && !hasSurge) continue;

    const effectiveRange = hasHalo
      ? CONFIG.antibioticHaloRange
      : CONFIG.baseBrushRange;
    const baseRadius = effectiveRange * SQRT3 * size;

    const mold = hex.owner === 'player' ? playerMold : rivalMold;
    const pal = MOLD_PALETTES[mold];
    const pos = axialToPixel(hex.q, hex.r, size);
    const maxRing = baseRadius * 1.08;
    if (
      pos.x + maxRing < minX ||
      pos.x - maxRing > maxX ||
      pos.y + maxRing < minY ||
      pos.y - maxRing > maxY
    ) {
      continue;
    }

    const phase = (hex.q * 1.1 + hex.r * 1.7) % (Math.PI * 2);
    const wave = reducedMotion
      ? 0.5
      : 0.5 + 0.5 * Math.sin(now * 0.0024 + phase);
    const r = baseRadius * (0.98 + wave * 0.03);

    // Faint range ring
    const bandGrad = ctx.createRadialGradient(
      pos.x,
      pos.y,
      r * 0.88,
      pos.x,
      pos.y,
      r * 1.04
    );
    bandGrad.addColorStop(0, `rgba(${pal.rimOuterRgb}, 0)`);
    bandGrad.addColorStop(
      0.7,
      `rgba(${pal.rimOuterRgb}, ${(0.045 + wave * 0.04).toFixed(3)})`
    );
    bandGrad.addColorStop(1, `rgba(${pal.rimOuterRgb}, 0)`);
    ctx.fillStyle = bandGrad;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r * 1.04, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(${pal.rimSheenRgb}, ${(0.11 + wave * 0.09).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.0, 1.35 / camScale);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Antibiotic Surge: brighter pulsing clear rings
    if (hasSurge) {
      const surgeWave = reducedMotion
        ? 0.6
        : 0.5 + 0.5 * Math.sin(now * 0.0044 + phase + 0.8);
      const innerR = r * 0.8;
      ctx.strokeStyle = `rgba(${pal.rimSheenRgb}, ${(0.28 + surgeWave * 0.22).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.4, 2.0 / camScale);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, innerR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.18 + surgeWave * 0.22).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.1, 1.5 / camScale);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * (0.94 + surgeWave * 0.04), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Citric Etch: acid fizzing along the crust next to the colony. Other traits live in the mat. */
export function drawTraitMapEffects(
  ctx: CanvasRenderingContext2D,
  hexes: Map<string, HexTile>,
  playerTraits: readonly TraitId[],
  rivalTraits: readonly TraitId[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  now: number,
  reducedMotion: boolean
): void {
  const playerHas = playerTraits.includes('citric_etch');
  const rivalHas = rivalTraits.includes('citric_etch');
  if (!playerHas && !rivalHas) return;

  const size = CONFIG.hexSize;
  ctx.save();
  ctx.strokeStyle = 'rgba(254, 249, 195, 0.8)';
  ctx.lineWidth = 0.8;
  for (const hex of hexes.values()) {
    if (hex.owner === null || !(hex.owner === 'player' ? playerHas : rivalHas)) continue;
    const { x: hx, y: hy } = axialToPixel(hex.q, hex.r, size);
    if (hx < minX || hx > maxX || hy < minY || hy > maxY) continue;
    for (let i = 0; i < 6; i++) {
      const dir = HEX_DIRECTIONS[i];
      if (hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r))?.terrain !== 'crust') continue;
      const c1 = UNIT_CORNERS[i];
      const c2 = UNIT_CORNERS[(i + 1) % 6];
      const phase = reducedMotion
        ? 0.5
        : (((now * 0.0022 + hex.q * 0.7 + hex.r * 1.3 + i * 0.4) % 1) + 1) % 1;
      for (let b = 0; b < 3; b++) {
        const t = 0.2 + b * 0.3;
        const p = (phase + b * 0.33) % 1;
        const out = 1 + 0.06 * p;
        ctx.fillStyle = `rgba(253, 224, 71, ${(0.35 + 0.45 * (1 - p)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(
          hx + (c1.x + (c2.x - c1.x) * t) * size * out,
          hy + (c1.y + (c2.y - c1.y) * t) * size * out,
          size * (0.045 + 0.03 * Math.sin(p * Math.PI)),
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export interface FermentBubbleBurst {
  colony: ColonyId;
  startTime: number;
}

/**
 * Ferment trait visual: gentle simmer bubbles on the Capital while owned,
 * and a vivid rising burst of golden-rose effervescent bubbles whenever Ferment is activated.
 */
export function drawFermentBubbles(
  ctx: CanvasRenderingContext2D,
  hexes: Map<string, HexTile>,
  playerTraits: readonly TraitId[],
  rivalTraits: readonly TraitId[],
  playerCapitalCoord: AxialCoord,
  rivalCapitalCoord: AxialCoord,
  bursts: FermentBubbleBurst[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  now: number,
  reducedMotion: boolean
): void {
  const size = CONFIG.hexSize;
  const BURST_MS = 1400;

  ctx.save();
  // Ambient soft bubbles on Capital when Ferment is owned
  const colonies: Array<{ colony: ColonyId; coord: AxialCoord; has: boolean }> = [
    {
      colony: 'player',
      coord: playerCapitalCoord,
      has: playerTraits.includes('ferment'),
    },
    {
      colony: 'rival',
      coord: rivalCapitalCoord,
      has: rivalTraits.includes('ferment'),
    },
  ];
  for (const item of colonies) {
    if (!item.has) continue;
    const capHex = hexes.get(hexKey(item.coord.q, item.coord.r));
    if (!capHex || capHex.owner !== item.colony) continue;
    const pos = axialToPixel(item.coord.q, item.coord.r, size);
    if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;

    for (let b = 0; b < 4; b++) {
      const cycle = reducedMotion ? 0.45 : ((now * 0.00055 + b * 0.25) % 1);
      const bx =
        pos.x +
        Math.sin(b * 2.1 + cycle * 4.5) * size * 0.22 +
        (b - 1.5) * size * 0.09;
      const by = pos.y - size * 0.1 - cycle * size * 0.72;
      const br = size * (0.055 + (1 - cycle) * 0.04);
      const alpha = Math.sin(cycle * Math.PI) * 0.65;

      ctx.fillStyle = `rgba(251, 191, 36, ${(alpha * 0.35).toFixed(3)})`;
      ctx.strokeStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Active burst bubbles when Ferment is triggered
  for (let i = bursts.length - 1; i >= 0; i--) {
    const burst = bursts[i];
    const elapsed = now - burst.startTime;
    if (reducedMotion || elapsed >= BURST_MS) {
      bursts.splice(i, 1);
      continue;
    }
    const t = Math.max(0, elapsed / BURST_MS);
    const coord =
      burst.colony === 'player' ? playerCapitalCoord : rivalCapitalCoord;
    const pos = axialToPixel(coord.q, coord.r, size);
    if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;

    for (let b = 0; b < 10; b++) {
      const localT = Math.max(0, Math.min(1, t * 1.25 - (b % 4) * 0.08));
      if (localT <= 0) continue;
      const spread = ((b % 5) - 2) * size * 0.16;
      const wobble = Math.sin(localT * 6 + b * 1.4) * size * 0.08;
      const bx = pos.x + spread + wobble;
      const by = pos.y - size * 0.08 - localT * size * 1.35;
      const br = size * (0.07 + (1 - localT) * 0.07);
      const alpha = Math.sin(localT * Math.PI) * 0.92;

      ctx.fillStyle = `rgba(253, 224, 71, ${(alpha * 0.42).toFixed(3)})`;
      ctx.strokeStyle = `rgba(255, 251, 235, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draws the 1-second luminous evolution pulse spreading from a mold's Capital across its territory
 * whenever that mold buys a trait.
 */
export function drawEvolutionPulses(
  ctx: CanvasRenderingContext2D,
  hexes: Map<string, HexTile>,
  pulses: EvolutionPulseAnim[],
  playerCapitalCoord: AxialCoord,
  rivalCapitalCoord: AxialCoord,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  now: number,
  reducedMotion: boolean,
  playerMold: MoldId = 'penicillium',
  rivalMold: MoldId = 'neurospora'
): void {
  if (pulses.length === 0) return;
  const size = CONFIG.hexSize;

  ctx.save();
  for (let i = pulses.length - 1; i >= 0; i--) {
    const pulse = pulses[i];
    const elapsed = now - pulse.startTime;
    if (reducedMotion || elapsed >= CONFIG.evolutionPulseMs) {
      pulses.splice(i, 1);
      continue;
    }

    const t = Math.max(0, elapsed / CONFIG.evolutionPulseMs);
    const eased = 1 - Math.pow(1 - t, 2.2);
    const fadeOut = 1 - t;
    const capCoord =
      pulse.colony === 'player' ? playerCapitalCoord : rivalCapitalCoord;
    const capPos = axialToPixel(capCoord.q, capCoord.r, size);
    const mold = pulse.colony === 'player' ? playerMold : rivalMold;
    const pal = MOLD_PALETTES[mold];

    // Measure territory span from Capital so the light wave reaches every owned hex cleanly
    let maxDistPx = size * 3.5;
    const ownedHexPositions: Array<{ x: number; y: number; dist: number }> = [];
    for (const hex of hexes.values()) {
      if (hex.owner !== pulse.colony) continue;
      const pos = axialToPixel(hex.q, hex.r, size);
      const d = Math.hypot(pos.x - capPos.x, pos.y - capPos.y);
      if (d > maxDistPx) maxDistPx = d;
      ownedHexPositions.push({ x: pos.x, y: pos.y, dist: d });
    }

    const waveRadius = eased * (maxDistPx + size * 2.2);
    const bandWidth = size * 2.1;

    // 1. Illuminate each on-screen owned hex as the light pulse washes across it
    for (const hp of ownedHexPositions) {
      if (hp.x < minX || hp.x > maxX || hp.y < minY || hp.y > maxY) continue;
      const delta = (hp.dist - waveRadius) / bandWidth;
      const bell = Math.exp(-delta * delta);
      const alpha = bell * (0.35 + 0.55 * fadeOut);
      if (alpha < 0.03) continue;

      const rg = ctx.createRadialGradient(hp.x, hp.y, 2, hp.x, hp.y, size * 1.15);
      rg.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`);
      rg.addColorStop(0.45, `rgba(${pal.rimSheenRgb}, ${(alpha * 0.7).toFixed(3)})`);
      rg.addColorStop(1, `rgba(${pal.rimOuterRgb}, 0)`);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, size * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Soft expanding luminous wavefront ring radiating from the Capital (layered strokes avoid GPU shadowBlur buffers)
    const ringR = Math.max(8, waveRadius);
    ctx.strokeStyle = `rgba(${pal.rimOuterRgb}, ${(fadeOut * 0.28).toFixed(3)})`;
    ctx.lineWidth = 13 * (0.4 + 0.6 * fadeOut);
    ctx.beginPath();
    ctx.arc(capPos.x, capPos.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${pal.rimSheenRgb}, ${(fadeOut * 0.76).toFixed(3)})`;
    ctx.lineWidth = 4.2 * (0.4 + 0.6 * fadeOut);
    ctx.beginPath();
    ctx.arc(capPos.x, capPos.y, ringR, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a Capital as a monumental 3D dome cluster with several spore heads and a pulsing
 * glowing core — clearly the largest structure on the map.
 */
export function drawCapitalDome(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  now: number,
  reducedMotion: boolean,
  colony: ColonyId = 'player',
  mold: MoldId = colony === 'rival' ? 'neurospora' : 'penicillium',
  strategicView: boolean = false
): void {
  const pal = MOLD_PALETTES[mold];
  const ownerColor = CONFIG.molds[mold].color;
  const breath = reducedMotion
    ? 0.5
    : 0.5 + 0.5 * Math.sin(now * 0.0021 + (colony === 'rival' ? 1.5 : 0));
  const domeR = size * 0.56;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Strategic zoomed-out silhouette: bold readable dome cluster + bright core
  if (strategicView) {
    ctx.fillStyle = 'rgba(8, 6, 6, 0.56)';
    ctx.beginPath();
    ctx.ellipse(cx + size * 0.14, cy + size * 0.16, domeR * 1.4, domeR * 1.18, 0.12, 0, Math.PI * 2);
    ctx.fill();

    const subDomes = [
      { ox: -0.58, oy: 0.24, r: 0.56 },
      { ox: 0.56, oy: 0.2, r: 0.54 },
      { ox: -0.34, oy: -0.44, r: 0.48 },
      { ox: 0.44, oy: -0.38, r: 0.46 },
    ];
    ctx.fillStyle = pal.domeStops[2];
    for (const sd of subDomes) {
      ctx.beginPath();
      ctx.arc(cx + sd.ox * domeR, cy + sd.oy * domeR, sd.r * domeR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ownerColor;
    ctx.strokeStyle = 'rgba(10, 12, 16, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.04, domeR * 0.96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - domeR * 0.14, cy - size * 0.04 - domeR * 0.14, domeR * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 1. Cast shadow falling toward bottom-right + soft ambient contact shadow
  ctx.fillStyle = 'rgba(6, 5, 8, 0.56)';
  ctx.beginPath();
  ctx.ellipse(cx + size * 0.18, cy + size * 0.22, domeR * 1.48, domeR * 1.15, 0.16, 0, Math.PI * 2);
  ctx.fill();

  const contactGrad = ctx.createRadialGradient(
    cx + size * 0.06,
    cy + size * 0.1,
    domeR * 0.35,
    cx + size * 0.06,
    cy + size * 0.1,
    domeR * 1.56
  );
  contactGrad.addColorStop(0, 'rgba(6, 5, 8, 0.62)');
  contactGrad.addColorStop(0.68, 'rgba(6, 5, 8, 0.24)');
  contactGrad.addColorStop(1, 'rgba(6, 5, 8, 0)');
  ctx.fillStyle = contactGrad;
  ctx.beginPath();
  ctx.arc(cx + size * 0.06, cy + size * 0.1, domeR * 1.56, 0, Math.PI * 2);
  ctx.fill();

  // Soft pulsing living aura around the Capital cluster
  const haloGrad = ctx.createRadialGradient(cx, cy, domeR * 0.4, cx, cy, domeR * 1.72);
  haloGrad.addColorStop(0, `rgba(${pal.domeHaloRgb}, ${(0.28 + breath * 0.14).toFixed(3)})`);
  haloGrad.addColorStop(1, `rgba(${pal.domeHaloRgb}, 0)`);
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, domeR * 1.72, 0, Math.PI * 2);
  ctx.fill();

  // Helper to draw a top-left-lit 3D fungal dome
  const draw3DDome = (dx: number, dy: number, dr: number, brightBoost: number = 1) => {
    // Contact shade
    ctx.fillStyle = 'rgba(6, 5, 8, 0.44)';
    ctx.beginPath();
    ctx.ellipse(dx + dr * 0.18, dy + dr * 0.22, dr * 1.04, dr * 0.9, 0.12, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createRadialGradient(
      dx - dr * 0.36,
      dy - dr * 0.36,
      dr * 0.06,
      dx + dr * 0.18,
      dy + dr * 0.2,
      dr * 1.12
    );
    g.addColorStop(0, brightBoost > 1 ? pal.domeStops[0] : pal.domeStops[1]);
    g.addColorStop(0.42, pal.domeStops[1]);
    g.addColorStop(0.76, pal.domeStops[2]);
    g.addColorStop(1, pal.domeStops[3]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(8, 8, 12, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Soft top-left specular crescent
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(dx - dr * 0.3, dy - dr * 0.3, dr * 0.34, dr * 0.19, -0.65, 0, Math.PI * 2);
    ctx.fill();
  };

  // 2. Rear flanking domes of the Capital cluster
  draw3DDome(cx - domeR * 0.54, cy - domeR * 0.42, domeR * 0.5, 0.95);
  draw3DDome(cx + domeR * 0.56, cy - domeR * 0.34, domeR * 0.48, 0.95);

  // 3. Dominant central Capital dome
  const mainY = cy - size * 0.04;
  draw3DDome(cx, mainY, domeR * 0.96, 1.1);

  // 4. Foreground flanking domes fusing into the cluster
  draw3DDome(cx - domeR * 0.62, cy + domeR * 0.28, domeR * 0.52, 1.0);
  draw3DDome(cx + domeR * 0.54, cy + domeR * 0.32, domeR * 0.46, 0.95);

  // 5. Pulsing luminous glowing core nestled inside the central dome
  const coreR = domeR * (0.42 + breath * 0.07);
  const coreGrad = ctx.createRadialGradient(
    cx - coreR * 0.16,
    mainY - coreR * 0.18,
    coreR * 0.05,
    cx,
    mainY,
    coreR * 1.25
  );
  coreGrad.addColorStop(0, '#ffffff');
  coreGrad.addColorStop(0.32, `rgba(${pal.domePuffRgb}, ${(0.88 + breath * 0.12).toFixed(3)})`);
  coreGrad.addColorStop(0.68, `rgba(${pal.domeHaloRgb}, ${(0.45 + breath * 0.22).toFixed(3)})`);
  coreGrad.addColorStop(1, `rgba(${pal.domeHaloRgb}, 0)`);
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, mainY, coreR * 1.25, 0, Math.PI * 2);
  ctx.fill();

  // 6. Several slender spore heads rising from the dome cluster
  const sway = reducedMotion ? 0 : Math.sin(now * 0.0018 + (colony === 'rival' ? 1.4 : 0));
  const spires = [
    { bx: -0.34, by: -0.26, tx: -0.74, ty: -0.92, r: 0.21 },
    { bx: 0.02, by: -0.34, tx: 0.06, ty: -1.12, r: 0.24 },
    { bx: 0.36, by: -0.22, tx: 0.78, ty: -0.84, r: 0.2 },
    { bx: -0.46, by: 0.08, tx: -0.92, ty: -0.36, r: 0.17 },
    { bx: 0.42, by: 0.06, tx: 0.88, ty: -0.28, r: 0.17 },
  ];

  for (let i = 0; i < spires.length; i++) {
    const sp = spires[i];
    const sx = cx + sp.bx * domeR;
    const sy = mainY + sp.by * domeR;
    const ex = cx + sp.tx * domeR + sway * size * 0.026 * (i % 2 === 0 ? 1 : -1);
    const ey = mainY + sp.ty * domeR;
    const mx = (sx + ex) * 0.5 + (sp.tx < 0 ? -3 : 3);
    const my = (sy + ey) * 0.5 - 3;

    // Stalk shadow + stem
    ctx.strokeStyle = 'rgba(6, 5, 8, 0.36)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(sx + 2, sy + 2);
    ctx.quadraticCurveTo(mx + 2.5, my + 2.5, ex + 2.5, ey + 3);
    ctx.stroke();

    ctx.strokeStyle = pal.distStalkDark;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    ctx.strokeStyle = pal.distStalkLight;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(sx - 0.5, sy - 0.5);
    ctx.quadraticCurveTo(mx - 0.5, my - 0.5, ex - 0.3, ey);
    ctx.stroke();

    // Owner-coloured round spore head cap
    const hr = sp.r * domeR;
    const hg = ctx.createRadialGradient(
      ex - hr * 0.35,
      ey - hr * 0.35,
      hr * 0.08,
      ex + hr * 0.14,
      ey + hr * 0.16,
      hr * 1.05
    );
    hg.addColorStop(0, '#ffffff');
    hg.addColorStop(0.28, pal.distSporeBeadStops[0]);
    hg.addColorStop(0.68, ownerColor);
    hg.addColorStop(1, pal.domeStops[3]);
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(ex, ey, hr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws a rooted organic mycelial contact shadow & base collar so every building
 * visibly stands on the ground with a dark contact shadow and bottom-right cast shadow.
 */
function drawOrganicMycelialRootBase(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  pal: ColonyPalette,
  rng: () => number,
  radiusScale: number = 1
): void {
  const rx = size * 0.42 * radiusScale;
  const ry = size * 0.27 * radiusScale;

  // Bottom-right directional cast shadow (consistent top-left sun)
  ctx.fillStyle = 'rgba(8, 6, 8, 0.44)';
  ctx.beginPath();
  ctx.ellipse(
    cx + size * 0.14 * radiusScale,
    cy + size * 0.16 * radiusScale,
    rx * 1.18,
    ry * 1.06,
    0.16,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Soft dark contact occlusion directly under the building footprint
  const aoGrad = ctx.createRadialGradient(
    cx + size * 0.04,
    cy + size * 0.08,
    rx * 0.14,
    cx + size * 0.05,
    cy + size * 0.09,
    rx * 1.24
  );
  aoGrad.addColorStop(0, 'rgba(6, 5, 8, 0.62)');
  aoGrad.addColorStop(0.58, 'rgba(6, 5, 8, 0.24)');
  aoGrad.addColorStop(1, 'rgba(6, 5, 8, 0)');
  ctx.fillStyle = aoGrad;
  ctx.beginPath();
  ctx.ellipse(cx + size * 0.05, cy + size * 0.09, rx * 1.24, ry * 1.18, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Fine grounding mycelial rootlets anchoring the base into the terrain
  const rootCount = 6 + Math.floor(rng() * 3);
  for (let i = 0; i < rootCount; i++) {
    const baseAng = (i / rootCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const len = size * (0.34 + rng() * 0.2) * radiusScale;
    const startX = cx + Math.cos(baseAng) * size * 0.1 * radiusScale;
    const startY = cy + size * 0.06 + Math.sin(baseAng) * size * 0.06 * radiusScale;
    const endX = cx + Math.cos(baseAng) * len;
    const endY = cy + size * 0.08 + Math.sin(baseAng) * len * 0.68;
    const midX = (startX + endX) * 0.5 + (rng() - 0.5) * size * 0.1;
    const midY = (startY + endY) * 0.5 + (rng() - 0.5) * size * 0.08;

    ctx.strokeStyle = `rgba(${pal.rootRgb}, 0.58)`;
    ctx.lineWidth = Math.max(1.2, size * 0.042 * radiusScale);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.stroke();
  }
}

/**
 * Draws grounded 3D district buildings (~70% of hex) standing on the terrain with
 * consistent top-left lighting, bottom-right shadows, small per-hex offset & rotation,
 * owner's colour on tips/caps, and clean silhouettes when zoomed out (strategicView).
 */
export function drawDistrictStructure(
  ctx: CanvasRenderingContext2D,
  district: DistrictType,
  cx: number,
  cy: number,
  size: number,
  colony: ColonyId = 'player',
  mold: MoldId = colony === 'rival' ? 'neurospora' : 'penicillium',
  hex?: HexTile,
  now: number = 0,
  prefersReducedMotion: boolean = false,
  strategicView: boolean = false
): void {
  const pal = MOLD_PALETTES[mold];
  const ownerColor = CONFIG.molds[mold].color;
  const rng = hex
    ? createFeatureRng(hashHexSeed(hex, 821))
    : createFeatureRng(Math.round(Math.abs(cx * 31 + cy * 17)) + 821);

  // Small deterministic per-hex offset and slight rotation so buildings feel naturally placed
  const jitterX = (rng() - 0.5) * size * 0.11;
  const jitterY = (rng() - 0.5) * size * 0.09;
  const slightRot = (rng() - 0.5) * 0.22;
  const phase = rng() * Math.PI * 2;
  const sway = prefersReducedMotion ? 0 : Math.sin(now * 0.0017 + phase);
  const pulse = prefersReducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(now * 0.0024 + phase);

  ctx.save();
  ctx.translate(cx + jitterX, cy + jitterY);
  ctx.rotate(slightRot);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Strategic zoomed-out view: crisp distinct silhouettes with owner-coloured caps
  if (strategicView) {
    ctx.fillStyle = 'rgba(8, 6, 8, 0.48)';
    ctx.beginPath();
    ctx.ellipse(size * 0.08, size * 0.14, size * 0.44, size * 0.32, 0.12, 0, Math.PI * 2);
    ctx.fill();

    if (district === 'pin_forest') {
      // Cluster of 5 bold round-headed pins
      const pins = [
        { x: -0.22, y: -0.18, r: 0.14 },
        { x: 0.0, y: -0.28, r: 0.16 },
        { x: 0.24, y: -0.16, r: 0.14 },
        { x: -0.14, y: 0.04, r: 0.13 },
        { x: 0.14, y: 0.06, r: 0.13 },
      ];
      ctx.strokeStyle = 'rgba(12, 12, 16, 0.85)';
      ctx.lineWidth = 2.6;
      for (const p of pins) {
        ctx.beginPath();
        ctx.moveTo(p.x * size * 0.65, size * 0.26);
        ctx.lineTo(p.x * size, p.y * size);
        ctx.stroke();
      }
      ctx.fillStyle = ownerColor;
      for (const p of pins) {
        ctx.beginPath();
        ctx.arc(p.x * size, p.y * size, p.r * size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (district === 'dew_tap') {
      // Glassy fan silhouette with cyan droplet crown
      ctx.fillStyle = 'rgba(186, 238, 255, 0.88)';
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.28);
      ctx.lineTo(-size * 0.36, -size * 0.18);
      ctx.quadraticCurveTo(0, -size * 0.44, size * 0.36, -size * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ownerColor;
      ctx.beginPath();
      ctx.arc(0, -size * 0.22, size * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (district === 'spore_head') {
      // Tall stalk + big fluffy ball silhouette
      ctx.strokeStyle = 'rgba(12, 12, 16, 0.9)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.32);
      ctx.lineTo(0, -size * 0.12);
      ctx.stroke();

      ctx.fillStyle = ownerColor;
      ctx.strokeStyle = 'rgba(12, 12, 16, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -size * 0.16, size * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (district === 'brush') {
      // Spiky defensive mound silhouette
      ctx.fillStyle = pal.distBulbStops[1];
      ctx.strokeStyle = 'rgba(10, 12, 16, 0.88)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, size * 0.08, size * 0.34, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = ownerColor;
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + ((i + 0.5) / 7) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * size * 0.24, size * 0.08 + Math.sin(a) * size * 0.24);
        ctx.lineTo(Math.cos(a) * size * 0.52, size * 0.08 + Math.sin(a) * size * 0.52);
        ctx.stroke();
      }
    }

    ctx.restore();
    return;
  }

  // --- Full-Detail Grounded 3D Buildings (~70% of hex) ---
  if (district === 'pin_forest') {
    // Dense stand of thin stalks with round owner-coloured heads of different heights
    drawOrganicMycelialRootBase(ctx, 0, size * 0.16, size, pal, rng, 0.96);

    const count = 16 + Math.floor(rng() * 4);
    const stalks: Array<{
      bx: number;
      by: number;
      tx: number;
      ty: number;
      cxOff: number;
      r: number;
      bud: boolean;
    }> = [];

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.48;
      const dist = Math.sqrt(rng()) * size * 0.34;
      const bx = Math.cos(ang) * dist;
      const by = size * 0.19 + Math.sin(ang) * dist * 0.52;
      const isBud = i >= count - 3;
      const height = size * (isBud ? 0.18 + rng() * 0.15 : 0.32 + rng() * 0.36);
      const lean = bx * (0.24 + rng() * 0.22) + (rng() - 0.5) * size * 0.12;
      const swayDx = sway * size * 0.022 * (0.6 + height / size);
      stalks.push({
        bx,
        by,
        tx: bx + lean + swayDx,
        ty: by - height,
        cxOff: (rng() - 0.5) * size * 0.11,
        r: size * (isBud ? 0.048 + rng() * 0.022 : 0.072 + rng() * 0.046),
        bud: isBud,
      });
    }

    stalks.sort((a, b) => a.by - b.by);

    // Directional bottom-right cast shadows
    ctx.strokeStyle = 'rgba(8, 6, 8, 0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const s of stalks) {
      const h = s.by - s.ty;
      ctx.moveTo(s.bx, s.by);
      ctx.lineTo(s.bx + h * 0.42, s.by + h * 0.24);
    }
    ctx.stroke();

    for (const s of stalks) {
      const mx = (s.bx + s.tx) * 0.5 + s.cxOff;
      const my = (s.by + s.ty) * 0.52;

      // Thin stalk (shaded right, lit left)
      ctx.strokeStyle = pal.distStalkDark;
      ctx.lineWidth = s.bud ? 1.55 : 2.15;
      ctx.beginPath();
      ctx.moveTo(s.bx, s.by);
      ctx.quadraticCurveTo(mx, my, s.tx, s.ty);
      ctx.stroke();

      ctx.strokeStyle = pal.distStalkLight;
      ctx.lineWidth = s.bud ? 0.7 : 0.95;
      ctx.beginPath();
      ctx.moveTo(s.bx - 0.35, s.by - 0.35);
      ctx.quadraticCurveTo(mx - 0.4, my - 0.35, s.tx - 0.25, s.ty);
      ctx.stroke();

      // Round 3D head tinted with owner colour on cap
      const hr = s.r;
      const bg = ctx.createRadialGradient(
        s.tx - hr * 0.36,
        s.ty - hr * 0.36,
        hr * 0.06,
        s.tx + hr * 0.16,
        s.ty + hr * 0.18,
        hr * 1.05
      );
      bg.addColorStop(0, pal.distBeadStops[0]);
      bg.addColorStop(0.42, ownerColor);
      bg.addColorStop(1, pal.distBeadStops[2]);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(s.tx, s.ty, hr, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
      ctx.beginPath();
      ctx.arc(s.tx - hr * 0.32, s.ty - hr * 0.32, Math.max(0.7, hr * 0.24), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (district === 'dew_tap') {
    // Fan of glassy translucent tubes with a glistening droplet suspended at the top
    drawOrganicMycelialRootBase(ctx, 0, size * 0.18, size, pal, rng, 0.94);

    const baseX = 0;
    const baseY = size * 0.24;
    const tubeCount = 7;
    const fanHalf = Math.PI * 0.36;

    // Ground shadow cast by the fan of tubes toward bottom-right
    ctx.fillStyle = 'rgba(8, 6, 8, 0.34)';
    ctx.beginPath();
    ctx.ellipse(size * 0.18, size * 0.22, size * 0.4, size * 0.18, 0.18, 0, Math.PI * 2);
    ctx.fill();

    // Draw fan of 7 glassy curved tubes (outer tubes first, center tallest tube last)
    const order = [0, 6, 1, 5, 2, 4, 3];
    let crownTipX = 0;
    let crownTipY = -size * 0.36;

    for (const idx of order) {
      const t = idx / (tubeCount - 1); // 0..1
      const centerWeight = 1 - Math.abs(t - 0.5) * 2; // 1 at middle, 0 at sides
      const ang = -Math.PI * 0.5 - fanHalf + t * fanHalf * 2 + sway * 0.025 * (t - 0.5);
      const len = size * (0.44 + centerWeight * 0.26);
      const sx = baseX + (t - 0.5) * size * 0.26;
      const sy = baseY - centerWeight * size * 0.03;
      const ex = sx + Math.cos(ang) * len;
      const ey = sy + Math.sin(ang) * len;
      const mx = (sx + ex) * 0.5 + (t - 0.5) * size * 0.08;
      const my = (sy + ey) * 0.5 - size * 0.04;
      const tubeW = size * (0.095 + centerWeight * 0.035);

      if (idx === 3) {
        crownTipX = ex;
        crownTipY = ey;
      }

      // Outer dark glass edge for crisp contrast
      ctx.strokeStyle = 'rgba(10, 22, 32, 0.62)';
      ctx.lineWidth = tubeW + 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();

      // Translucent glassy tube wall (lit top-left, cool shaded bottom-right)
      const glassGrad = ctx.createLinearGradient(sx - tubeW, ey, ex + tubeW, sy);
      glassGrad.addColorStop(0, 'rgba(224, 248, 255, 0.92)');
      glassGrad.addColorStop(0.45, 'rgba(118, 212, 238, 0.76)');
      glassGrad.addColorStop(1, 'rgba(32, 92, 118, 0.85)');
      ctx.strokeStyle = glassGrad;
      ctx.lineWidth = tubeW;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();

      // Crisp specular highlight stripe running along the top-left edge of each glass tube
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = Math.max(0.9, tubeW * 0.24);
      ctx.beginPath();
      ctx.moveTo(sx - tubeW * 0.2, sy - 0.6);
      ctx.quadraticCurveTo(mx - tubeW * 0.22, my - 0.6, ex - tubeW * 0.18, ey);
      ctx.stroke();

      // Owner-coloured rim ring at the open mouth of each tube
      ctx.fillStyle = ownerColor;
      ctx.beginPath();
      ctx.ellipse(ex, ey, tubeW * 0.56, tubeW * 0.34, ang + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(218, 248, 255, 0.9)';
      ctx.beginPath();
      ctx.ellipse(ex, ey, tubeW * 0.3, tubeW * 0.18, ang + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Grounded owner-coloured mycelial collar holding the glass tube fan
    const collarGrad = ctx.createLinearGradient(-size * 0.26, baseY - 6, size * 0.26, baseY + 8);
    collarGrad.addColorStop(0, pal.distRimStops[0]);
    collarGrad.addColorStop(0.5, ownerColor);
    collarGrad.addColorStop(1, pal.distRimStops[2]);
    ctx.fillStyle = collarGrad;
    ctx.beginPath();
    ctx.ellipse(baseX, baseY + size * 0.02, size * 0.26, size * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.45)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Large luminous water droplet poised right at the top of the glassy fan
    const dropR = size * (0.175 + pulse * 0.015);
    const dropY = crownTipY - dropR * 0.82;

    // Soft caustic glow behind droplet
    const glow = ctx.createRadialGradient(crownTipX, dropY, dropR * 0.1, crownTipX, dropY, dropR * 1.9);
    glow.addColorStop(0, 'rgba(186, 245, 255, 0.52)');
    glow.addColorStop(1, 'rgba(186, 245, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(crownTipX, dropY, dropR * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Teardrop silhouette
    ctx.beginPath();
    ctx.moveTo(crownTipX, dropY - dropR * 1.32);
    ctx.bezierCurveTo(
      crownTipX + dropR * 0.96,
      dropY - dropR * 0.22,
      crownTipX + dropR * 1.04,
      dropY + dropR * 0.92,
      crownTipX,
      dropY + dropR * 0.98
    );
    ctx.bezierCurveTo(
      crownTipX - dropR * 1.04,
      dropY + dropR * 0.92,
      crownTipX - dropR * 0.96,
      dropY - dropR * 0.22,
      crownTipX,
      dropY - dropR * 1.32
    );
    ctx.closePath();

    const dropGrad = ctx.createRadialGradient(
      crownTipX - dropR * 0.34,
      dropY - dropR * 0.24,
      dropR * 0.08,
      crownTipX + dropR * 0.18,
      dropY + dropR * 0.25,
      dropR * 1.18
    );
    dropGrad.addColorStop(0, '#ffffff');
    dropGrad.addColorStop(0.28, '#bdf4ff');
    dropGrad.addColorStop(0.72, '#38bdf8');
    dropGrad.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = dropGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 42, 62, 0.55)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Bright specular catchlight on top-left of droplet
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.ellipse(
      crownTipX - dropR * 0.3,
      dropY - dropR * 0.14,
      dropR * 0.26,
      dropR * 0.15,
      -0.6,
      0,
      Math.PI * 2
    );
    ctx.fill();
  } else if (district === 'spore_head') {
    // Tall curved stalk crowned with a fluffy multi-layered spore ball in owner's colour
    drawOrganicMycelialRootBase(ctx, 0, size * 0.24, size, pal, rng, 0.94);

    const stemBaseX = 0;
    const stemBaseY = size * 0.28;
    const crownX = sway * size * 0.036;
    const crownY = -size * 0.2;
    const stemCtrlX = (rng() - 0.5) * size * 0.18;
    const stemCtrlY = (stemBaseY + crownY) * 0.52;

    // Ground cast shadow of stalk & spore ball to bottom-right
    ctx.fillStyle = 'rgba(8, 6, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(size * 0.2, size * 0.22, size * 0.34, size * 0.17, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Tall curved fibrous stalk
    ctx.strokeStyle = pal.distStalkDark;
    ctx.lineWidth = Math.max(4.0, size * 0.13);
    ctx.beginPath();
    ctx.moveTo(stemBaseX, stemBaseY);
    ctx.quadraticCurveTo(stemCtrlX, stemCtrlY, crownX, crownY + size * 0.06);
    ctx.stroke();

    ctx.strokeStyle = pal.distStalkLight;
    ctx.lineWidth = Math.max(1.8, size * 0.055);
    ctx.beginPath();
    ctx.moveTo(stemBaseX - 1.1, stemBaseY - 0.4);
    ctx.quadraticCurveTo(stemCtrlX - 1.1, stemCtrlY, crownX - 0.8, crownY + size * 0.05);
    ctx.stroke();

    // Soft drifting spore haze around the fluffy ball
    const ballR = size * 0.34;
    const mistGrad = ctx.createRadialGradient(crownX, crownY, ballR * 0.25, crownX, crownY, ballR * 1.75);
    mistGrad.addColorStop(0, `rgba(${pal.sporeCoreRgb}, ${(0.28 + pulse * 0.12).toFixed(3)})`);
    mistGrad.addColorStop(0.6, `rgba(${pal.sporeHaloRgb}, ${(0.12 + pulse * 0.06).toFixed(3)})`);
    mistGrad.addColorStop(1, `rgba(${pal.sporeHaloRgb}, 0)`);
    ctx.fillStyle = mistGrad;
    ctx.beginPath();
    ctx.arc(crownX, crownY, ballR * 1.75, 0, Math.PI * 2);
    ctx.fill();

    // Shaded underside of the fluffy spore ball
    const baseBallGrad = ctx.createRadialGradient(
      crownX - ballR * 0.32,
      crownY - ballR * 0.34,
      ballR * 0.1,
      crownX + ballR * 0.2,
      crownY + ballR * 0.22,
      ballR * 1.15
    );
    baseBallGrad.addColorStop(0, pal.distSporeBeadStops[0]);
    baseBallGrad.addColorStop(0.48, ownerColor);
    baseBallGrad.addColorStop(1, pal.distSporeBeadStops[2]);
    ctx.fillStyle = baseBallGrad;
    ctx.beginPath();
    ctx.arc(crownX, crownY, ballR * 0.92, 0, Math.PI * 2);
    ctx.fill();

    // Ring of overlapping cottony fluffy puffs around the perimeter
    const puffCount = 14;
    for (let i = 0; i < puffCount; i++) {
      const a = (i / puffCount) * Math.PI * 2 + phase * 0.25;
      const dist = ballR * (0.58 + (i % 3) * 0.12);
      const px = crownX + Math.cos(a) * dist;
      const py = crownY + Math.sin(a) * dist;
      const pr = ballR * (0.36 + (i % 2) * 0.08);
      const lit = Math.cos(a + Math.PI * 0.75) > -0.1;

      const pg = ctx.createRadialGradient(
        px - pr * 0.3,
        py - pr * 0.3,
        pr * 0.08,
        px,
        py,
        pr
      );
      pg.addColorStop(0, lit ? pal.distSporeBeadStops[0] : ownerColor);
      pg.addColorStop(0.55, lit ? ownerColor : pal.distSporeBeadStops[1]);
      pg.addColorStop(1, `rgba(${pal.sporeHaloRgb}, 0)`);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine cottony filaments radiating off the fluffy spore ball
    ctx.strokeStyle = `rgba(${pal.speckBrightRgb}, 0.65)`;
    ctx.lineWidth = 0.85;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.14;
      const r0 = ballR * 0.78;
      const r1 = ballR * (1.16 + (i % 3) * 0.08);
      ctx.beginPath();
      ctx.moveTo(crownX + Math.cos(a) * r0, crownY + Math.sin(a) * r0);
      ctx.lineTo(crownX + Math.cos(a) * r1, crownY + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Bright fluffy top-left highlight puff
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.arc(crownX - ballR * 0.28, crownY - ballR * 0.28, ballR * 0.32, 0, Math.PI * 2);
    ctx.fill();
  } else if (district === 'brush') {
    // Bristly 3D hemispherical mound with short outward spikes tipped in owner's colour
    drawOrganicMycelialRootBase(ctx, 0, size * 0.1, size, pal, rng, 0.98);

    const moundRx = size * 0.38;
    const moundRy = size * 0.33;
    const moundY = size * 0.04;

    // Rear ring of short spikes behind the mound
    const spikeCount = 22;
    const spikes: Array<{ a: number; r0: number; len: number; front: boolean }> = [];
    for (let i = 0; i < spikeCount; i++) {
      const a = (i / spikeCount) * Math.PI * 2 + (rng() - 0.5) * 0.16;
      const ring = i % 2 === 0 ? 0.78 : 0.46;
      spikes.push({
        a,
        r0: ring,
        len: size * (0.18 + rng() * 0.13),
        front: ring < 0.65 || Math.sin(a) > 0.15,
      });
    }

    const drawSpike = (sp: { a: number; r0: number; len: number }) => {
      const sx = Math.cos(sp.a) * moundRx * sp.r0;
      const sy = moundY + Math.sin(sp.a) * moundRy * sp.r0;
      const dirAng = sp.a + sway * 0.025;
      const ex = sx + Math.cos(dirAng) * sp.len;
      const ey = sy + Math.sin(dirAng) * sp.len * 0.88 - size * 0.06;
      const lit = Math.cos(sp.a + Math.PI * 0.75) > 0;

      // Short tapered defensive spike
      ctx.strokeStyle = pal.distBristleDark;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = lit ? pal.distBristleLit : pal.distBristleMid;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Owner-coloured venomous tip bead
      ctx.fillStyle = ownerColor;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.55 + pulse * 0.3, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const sp of spikes) {
      if (!sp.front) drawSpike(sp);
    }

    // 3D bristly hemispherical mound body (lit top-left, shaded bottom-right)
    const moundGrad = ctx.createRadialGradient(
      -moundRx * 0.34,
      moundY - moundRy * 0.36,
      moundRx * 0.08,
      moundRx * 0.2,
      moundY + moundRy * 0.22,
      moundRx * 1.15
    );
    moundGrad.addColorStop(0, pal.distBulbStops[0]);
    moundGrad.addColorStop(0.52, pal.distBulbStops[1]);
    moundGrad.addColorStop(1, pal.distBulbStops[2]);
    ctx.fillStyle = moundGrad;
    ctx.beginPath();
    ctx.ellipse(0, moundY, moundRx, moundRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 8, 12, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Foreground crown spikes bristling upward and outward
    for (const sp of spikes) {
      if (sp.front) drawSpike(sp);
    }
  }

  ctx.restore();
}

/**
 * Draws a Yeast cell (Leech, Biofilm, or legacy Dry strain) as a soft 3D blob with an attached daughter bud,
 * grounded bottom-right shadow, subtle owner-colour collar, strain ring (or shiny hex film ring for Biofilm,
 * blinking on its last turn), strain tag ABOVE ('L', 'B', or 'D'), HP pips, and remaining-turn dots underneath.
 */
export function drawYeastCell(
  ctx: CanvasRenderingContext2D,
  cell: YeastCell,
  cx: number,
  cy: number,
  size: number,
  ownerMold: MoldId,
  now: number,
  prefersReducedMotion: boolean,
  ownerTraits: readonly TraitId[] = [],
  isBlocked: boolean = false
): void {
  const ownerColor = CONFIG.molds[ownerMold].color;
  const isDry = cell.strain === 'dry';
  const isBiofilm = cell.strain === 'biofilm';
  const hasDimorphic = ownerTraits.includes('dimorphic_switch');
  const hasKiller = ownerTraits.includes('killer_yeast');
  const maxTurns = getYeastMaxLifespan(cell.strain);
  const turnsLeft =
    typeof cell.turnsLeft === 'number' && cell.turnsLeft > 0
      ? Math.min(maxTurns, Math.round(cell.turnsLeft))
      : maxTurns;
  const isBiofilmLastTurn = isBiofilm && turnsLeft === 1;

  const bob = prefersReducedMotion
    ? 0
    : Math.sin(now * 0.0036 + cell.q * 1.7 + cell.r * 2.3) * 1.2;

  const mainX = cx;
  const mainY = cy + size * 0.01 + bob;
  const rx = size * 0.30;
  const ry = size * 0.25;

  const budX = mainX + rx * 0.84;
  const budY = mainY - ry * 0.66;
  const budR = size * 0.135;

  ctx.save();

  // Biofilm: shiny translucent film ring spanning the hex (blinks in its last turn)
  if (isBiofilm) {
    const blinkFactor = isBiofilmLastTurn
      ? prefersReducedMotion
        ? 0.55
        : 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(now * 0.013))
      : 1;
    const shimmerAngle = prefersReducedMotion ? 0.6 : (now * 0.0014) % (Math.PI * 2);
    const filmR = size * 0.82;

    ctx.save();
    ctx.globalAlpha = blinkFactor;

    // Subtle glassy film wash inside the hex
    const filmWash = ctx.createRadialGradient(
      cx - size * 0.24,
      cy - size * 0.24,
      size * 0.08,
      cx,
      cy,
      filmR
    );
    filmWash.addColorStop(0, 'rgba(255, 255, 255, 0.20)');
    filmWash.addColorStop(0.55, 'rgba(45, 212, 191, 0.12)');
    filmWash.addColorStop(1, 'rgba(153, 246, 228, 0.28)');
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const px = cx + UNIT_CORNERS[i].x * filmR;
      const py = cy + UNIT_CORNERS[i].y * filmR;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = filmWash;
    ctx.fill();

    // Outer dark grounding border for contrast on bright terrains
    ctx.strokeStyle = 'rgba(10, 14, 22, 0.72)';
    ctx.lineWidth = Math.max(4.4, size * 0.135);
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Shiny iridescent biofilm ring
    const ringGrad = ctx.createLinearGradient(
      cx + Math.cos(shimmerAngle) * filmR,
      cy + Math.sin(shimmerAngle) * filmR,
      cx - Math.cos(shimmerAngle) * filmR,
      cy - Math.sin(shimmerAngle) * filmR
    );
    if (isBiofilmLastTurn) {
      ringGrad.addColorStop(0, '#fef08a');
      ringGrad.addColorStop(0.35, '#ffffff');
      ringGrad.addColorStop(0.7, '#2dd4bf');
      ringGrad.addColorStop(1, '#fbbf24');
    } else {
      ringGrad.addColorStop(0, '#ffffff');
      ringGrad.addColorStop(0.28, '#99f6e4');
      ringGrad.addColorStop(0.6, '#2dd4bf');
      ringGrad.addColorStop(0.85, '#e0f2fe');
      ringGrad.addColorStop(1, '#ffffff');
    }
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = Math.max(2.6, size * 0.082);
    ctx.stroke();

    // Crisp inner specular sheen highlight arc
    const innerR = size * 0.73;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const px = cx + UNIT_CORNERS[i].x * innerR;
      const py = cy + UNIT_CORNERS[i].y * innerR;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    ctx.restore();
  }

  // Bottom-right directional cast shadow + soft contact shadow underneath
  ctx.fillStyle = 'rgba(8, 6, 8, 0.44)';
  ctx.beginPath();
  ctx.ellipse(mainX + size * 0.11, mainY + ry * 0.56, rx * 1.15, ry * 0.72, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(budX + size * 0.08, budY + budR * 0.95, budR * 0.96, budR * 0.6, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Dimorphic Switch visual: yeast cells occasionally stretch into a short filamentous hyphal thread
  if (hasDimorphic) {
    const phase = cell.q * 1.3 + cell.r * 2.1;
    const stretch = prefersReducedMotion
      ? 0.75
      : Math.max(0.25, 0.5 + 0.5 * Math.sin(now * 0.0028 + phase));
    const tailAngle = -0.35 + ((cell.q + cell.r) % 3) * 0.45;
    const tailLen = size * (0.28 + 0.22 * stretch);
    const tx = mainX + Math.cos(tailAngle) * tailLen;
    const ty = mainY + Math.sin(tailAngle) * tailLen;
    const ctrlX = mainX + Math.cos(tailAngle + 0.22) * (tailLen * 0.55);
    const ctrlY = mainY + Math.sin(tailAngle + 0.22) * (tailLen * 0.55);

    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(11, 13, 18, 0.78)';
    ctx.lineWidth = Math.max(3.6, size * 0.11);
    ctx.beginPath();
    ctx.moveTo(mainX, mainY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tx, ty);
    ctx.stroke();

    ctx.strokeStyle = isBiofilm ? '#ccfbf1' : isDry ? '#e0f2fe' : '#fef3c7';
    ctx.lineWidth = Math.max(2.0, size * 0.062);
    ctx.stroke();
  }

  // The ring around the cell is its clock: one arc per turn it has left (dashed grey if blocked)
  const ringColor = isBlocked
    ? '#94a3b8'
    : isBiofilm
      ? isBiofilmLastTurn
        ? '#fde047'
        : CONFIG.colors.yeastBiofilmRing
      : isDry
        ? CONFIG.colors.yeastDryRing
        : CONFIG.colors.yeastLeechRing;
  const clockR = size * 0.5;
  const slice = (Math.PI * 2) / maxTurns;
  const gap = 0.16;
  ctx.lineCap = 'round';
  for (const [color, width, count] of [
    ['rgba(11, 13, 18, 0.82)', size * 0.15, maxTurns],
    ['rgba(255, 255, 255, 0.16)', size * 0.07, maxTurns],
    [ringColor, size * 0.085, turnsLeft],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const a0 = -Math.PI / 2 + i * slice + gap;
      const a1 = -Math.PI / 2 + (i + 1) * slice - gap;
      ctx.moveTo(cx + Math.cos(a0) * clockR, cy + Math.sin(a0) * clockR);
      ctx.arc(cx, cy, clockR, a0, a1);
    }
    ctx.stroke();
  }

  // Subtle dark + owner-colour outline so ownership is unmistakable on every terrain
  ctx.strokeStyle = 'rgba(11, 13, 18, 0.82)';
  ctx.lineWidth = Math.max(3.6, size * 0.12);
  ctx.beginPath();
  ctx.ellipse(mainX, mainY, rx, ry, -0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(budX, budY, budR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = ownerColor;
  ctx.lineWidth = Math.max(2.1, size * 0.072);
  ctx.beginPath();
  ctx.ellipse(mainX, mainY, rx, ry, -0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(budX, budY, budR, 0, Math.PI * 2);
  ctx.stroke();

  // Soft 3D main blob (warm cream for Leech, pearlescent teal for Biofilm, pale frost for Dry)
  const mainGrad = ctx.createRadialGradient(
    mainX - rx * 0.34,
    mainY - ry * 0.36,
    rx * 0.08,
    mainX + rx * 0.18,
    mainY + ry * 0.24,
    rx * 1.18
  );
  if (isBiofilm) {
    mainGrad.addColorStop(0, '#ffffff');
    mainGrad.addColorStop(0.45, CONFIG.colors.yeastBiofilmFill);
    mainGrad.addColorStop(0.84, '#5eead4');
    mainGrad.addColorStop(1, '#0f766e');
  } else if (isDry) {
    mainGrad.addColorStop(0, '#ffffff');
    mainGrad.addColorStop(0.45, '#e0f2fe');
    mainGrad.addColorStop(0.84, '#bae6fd');
    mainGrad.addColorStop(1, '#38bdf8');
  } else {
    mainGrad.addColorStop(0, '#fffdf2');
    mainGrad.addColorStop(0.45, CONFIG.colors.yeastFill);
    mainGrad.addColorStop(0.84, '#d3bc84');
    mainGrad.addColorStop(1, '#a9915c');
  }
  ctx.fillStyle = mainGrad;
  ctx.beginPath();
  ctx.ellipse(mainX, mainY, rx, ry, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Dry crystalline diamond facets
  if (isDry) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(mainX, mainY - ry * 0.65);
    ctx.lineTo(mainX + rx * 0.48, mainY);
    ctx.lineTo(mainX, mainY + ry * 0.65);
    ctx.lineTo(mainX - rx * 0.48, mainY);
    ctx.closePath();
    ctx.stroke();
  }

  // Soft glossy highlight on main blob
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.beginPath();
  ctx.ellipse(mainX - rx * 0.32, mainY - ry * 0.28, rx * 0.3, ry * 0.16, -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Killer Yeast visual: distinct glowing crimson-red core inside the yeast cell
  if (hasKiller) {
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = 'rgba(254, 202, 202, 0.9)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(mainX + rx * 0.04, mainY + ry * 0.04, rx * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Soft 3D attached daughter bud
  const budGrad = ctx.createRadialGradient(
    budX - budR * 0.34,
    budY - budR * 0.34,
    budR * 0.08,
    budX + budR * 0.16,
    budY + budR * 0.2,
    budR * 1.08
  );
  if (isBiofilm) {
    budGrad.addColorStop(0, '#ffffff');
    budGrad.addColorStop(0.55, '#ccfbf1');
    budGrad.addColorStop(1, '#2dd4bf');
  } else if (isDry) {
    budGrad.addColorStop(0, '#ffffff');
    budGrad.addColorStop(0.55, '#e0f2fe');
    budGrad.addColorStop(1, '#7dd3fc');
  } else {
    budGrad.addColorStop(0, '#fffdf2');
    budGrad.addColorStop(0.55, CONFIG.colors.yeastFill);
    budGrad.addColorStop(1, '#b59d68');
  }
  ctx.fillStyle = budGrad;
  ctx.beginPath();
  ctx.arc(budX, budY, budR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
  ctx.beginPath();
  ctx.arc(budX - budR * 0.3, budY - budR * 0.3, budR * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // A blocked cell is crossed out; its strain is already told by the ring and body colour
  if (isBlocked) {
    ctx.strokeStyle = 'rgba(11, 13, 18, 0.9)';
    ctx.lineWidth = size * 0.15;
    ctx.beginPath();
    ctx.moveTo(cx - clockR * 0.7, cy + clockR * 0.7);
    ctx.lineTo(cx + clockR * 0.7, cy - clockR * 0.7);
    ctx.stroke();
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = size * 0.07;
    ctx.stroke();
  }

  // HP only matters once the cell has been hurt
  const yeastHp = typeof cell.hp === 'number' ? cell.hp : CONFIG.yeastMaxHp;
  const yeastMaxHp =
    typeof cell.maxHp === 'number' ? cell.maxHp : CONFIG.yeastMaxHp;
  if (yeastHp < yeastMaxHp) {
  drawHpPips(
    ctx,
    mainX,
    cy + size * 0.68,
    yeastHp,
    yeastMaxHp,
    isBiofilm
      ? CONFIG.colors.yeastBiofilmRing
      : isDry
        ? CONFIG.colors.yeastDryRing
        : CONFIG.colors.yeastFill,
    size
  );
  }

  ctx.restore();
}

function drawHpPips(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hp: number,
  maxHp: number,
  pipColor: string,
  size: number
): void {
  const pipR = size * 0.08;
  const spacing = pipR * 2.55;
  const startX = cx - ((maxHp - 1) * spacing) / 2;

  for (let i = 0; i < maxHp; i++) {
    const px = startX + i * spacing;
    ctx.beginPath();
    ctx.arc(px, cy, pipR + 1.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11, 13, 18, 0.9)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px, cy, pipR, 0, Math.PI * 2);
    ctx.fillStyle = i < hp ? pipColor : 'rgba(42, 52, 34, 0.85)';
    ctx.fill();
  }
}

/**
 * Draws a Bacteria Nest as a wet, clumped glossy green biofilm colony with shine.
 */
export function drawSlimeNest(
  ctx: CanvasRenderingContext2D,
  nest: BacteriaNest,
  cx: number,
  cy: number,
  size: number,
  now: number,
  reducedMotion: boolean
): void {
  const pulseSpeed = nest.awake
    ? CONFIG.nestAwakePulseRadPerMs
    : CONFIG.nestSleepPulseRadPerMs;
  const phase = (nest.q * 1.7 + nest.r * 2.3) % (Math.PI * 2);
  const wave = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(now * pulseSpeed + phase);
  const pulseScale = nest.awake ? 0.95 + wave * 0.11 : 0.98 + wave * 0.05;

  const baseR = size * 0.52 * pulseScale;
  const moundY = cy - size * 0.04;
  const rng = createFeatureRng(
    ((Math.imul(nest.q + 71, 374761393) ^ Math.imul(nest.r + 97, 668265263)) >>> 0) + 503
  );

  ctx.save();

  // Bottom-right cast shadow + wet translucent slime apron clinging to the terrain
  ctx.fillStyle = 'rgba(8, 14, 4, 0.48)';
  ctx.beginPath();
  ctx.ellipse(cx + size * 0.12, moundY + size * 0.14, baseR * 1.18, baseR * 0.96, 0.14, 0, Math.PI * 2);
  ctx.fill();

  const apronGrad = ctx.createRadialGradient(cx, moundY, baseR * 0.25, cx, moundY, baseR * 1.24);
  apronGrad.addColorStop(0, 'rgba(72, 114, 24, 0.72)');
  apronGrad.addColorStop(0.7, 'rgba(34, 62, 12, 0.42)');
  apronGrad.addColorStop(1, 'rgba(20, 38, 8, 0)');
  ctx.fillStyle = apronGrad;
  ctx.beginPath();
  ctx.ellipse(cx, moundY + size * 0.03, baseR * 1.22, baseR * 1.04, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Subtle glowing green pulse aura when awake
  if (nest.awake) {
    const aura = ctx.createRadialGradient(cx, moundY, baseR * 0.6, cx, moundY, baseR * 1.38);
    aura.addColorStop(0, `rgba(174, 232, 38, ${(0.2 + wave * 0.24).toFixed(3)})`);
    aura.addColorStop(1, 'rgba(174, 232, 38, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, moundY, baseR * 1.38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clumped cluster of overlapping wet green bacterial domes
  const clumps = [
    { ox: -0.44, oy: -0.24, r: 0.42 },
    { ox: 0.42, oy: -0.28, r: 0.38 },
    { ox: -0.48, oy: 0.26, r: 0.36 },
    { ox: 0.46, oy: 0.24, r: 0.4 },
    { ox: 0.02, oy: 0.38, r: 0.36 },
    { ox: -0.14, oy: -0.34, r: 0.38 },
    { ox: 0.0, oy: 0.0, r: 0.62 },
    { ox: -0.22, oy: 0.08, r: 0.32 },
    { ox: 0.24, oy: -0.04, r: 0.3 },
  ];

  for (let i = 0; i < clumps.length; i++) {
    const c = clumps[i];
    const jx = (rng() - 0.5) * 0.1;
    const jy = (rng() - 0.5) * 0.1;
    const bx = cx + (c.ox + jx) * baseR;
    const by = moundY + (c.oy + jy) * baseR;
    const br = c.r * baseR;

    const cg = ctx.createRadialGradient(
      bx - br * 0.36,
      by - br * 0.36,
      br * 0.06,
      bx + br * 0.18,
      by + br * 0.22,
      br * 1.1
    );
    cg.addColorStop(0, i >= 6 ? '#c4ec46' : '#96c830');
    cg.addColorStop(0.36, '#4f7d1c');
    cg.addColorStop(0.76, '#233f0d');
    cg.addColorStop(1, '#112006');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(12, 24, 5, 0.52)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Wet specular shine on every major clump
    if (br > baseR * 0.32) {
      ctx.fillStyle = 'rgba(244, 255, 206, 0.72)';
      ctx.beginPath();
      ctx.ellipse(
        bx - br * 0.3,
        by - br * 0.3,
        br * 0.28,
        br * 0.14,
        -0.55,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  // Sharp bright wet pinpoint glare on main dome
  ctx.fillStyle = 'rgba(255, 255, 238, 0.92)';
  ctx.beginPath();
  ctx.arc(cx - baseR * 0.22, moundY - baseR * 0.22, baseR * 0.09, 0, Math.PI * 2);
  ctx.fill();

  drawHpPips(
    ctx,
    cx,
    cy + size * 0.56,
    nest.hp,
    nest.maxHp,
    CONFIG.colors.nestPip,
    size
  );

  ctx.restore();
}

/**
 * Draws a Bacteria Swarm as a wet, clumped yellow-green translucent slime colony with shine.
 */
export function drawCrawlingSwarm(
  ctx: CanvasRenderingContext2D,
  swarm: BacteriaSwarm,
  cx: number,
  cy: number,
  size: number,
  now: number,
  reducedMotion: boolean,
  hasNestUnderneath: boolean
): void {
  const offsetY = hasNestUnderneath ? -size * 0.22 : -size * 0.03;
  const centerX = cx;
  const centerY = cy + offsetY;
  const seedShift = swarm.id.charCodeAt(swarm.id.length - 1) * 0.73;

  ctx.save();

  // Translucent wet biofilm trail & bottom-right cast shadow binding the clumped colony together
  ctx.fillStyle = 'rgba(10, 18, 4, 0.42)';
  ctx.beginPath();
  ctx.ellipse(centerX + size * 0.1, centerY + size * 0.12, size * 0.42, size * 0.34, 0.15, 0, Math.PI * 2);
  ctx.fill();

  const slimePool = ctx.createRadialGradient(
    centerX - size * 0.08,
    centerY - size * 0.08,
    size * 0.06,
    centerX,
    centerY,
    size * 0.46
  );
  slimePool.addColorStop(0, 'rgba(166, 224, 36, 0.56)');
  slimePool.addColorStop(0.65, 'rgba(98, 152, 18, 0.36)');
  slimePool.addColorStop(1, 'rgba(54, 92, 10, 0)');
  ctx.fillStyle = slimePool;
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, size * 0.46, size * 0.38, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Overlapping glossy wiggling bacterial clumps
  for (let i = 0; i < SWARM_CELL_SEEDS.length; i++) {
    const cell = SWARM_CELL_SEEDS[i];
    const t = reducedMotion ? 0 : now * CONFIG.swarmJitterRadPerMs;
    const jitterAmp = reducedMotion ? 0 : size * 0.075;

    const jx = Math.sin(t * cell.freqX + cell.phaseX + seedShift) * jitterAmp;
    const jy = Math.cos(t * cell.freqY + cell.phaseY + seedShift) * jitterAmp;
    const vx = Math.cos(t * cell.freqX + cell.phaseX + seedShift) * cell.freqX;
    const vy = -Math.sin(t * cell.freqY + cell.phaseY + seedShift) * cell.freqY;
    const heading = reducedMotion ? cell.baseAngle : Math.atan2(vy, vx);

    // Pull clumps tighter together so they read as a cohesive wet colony
    const px = centerX + Math.cos(cell.baseAngle) * cell.baseRadius * size * 0.78 + jx;
    const py = centerY + Math.sin(cell.baseAngle) * cell.baseRadius * size * 0.74 + jy;
    const rx = cell.len * size * 1.12;
    const ry = cell.thick * size * 1.18;

    ctx.save();
    ctx.translate(px + 1.8, py + 2.2);
    ctx.rotate(heading);
    ctx.fillStyle = 'rgba(10, 18, 4, 0.46)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.05, ry * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(heading);

    const cg = ctx.createRadialGradient(
      -rx * 0.3,
      -ry * 0.35,
      ry * 0.08,
      rx * 0.14,
      ry * 0.16,
      rx * 1.18
    );
    cg.addColorStop(0, '#f9ffb0');
    cg.addColorStop(
      0.4,
      cell.alt ? CONFIG.colors.swarmDotAlt : CONFIG.colors.swarmDot
    );
    cg.addColorStop(1, '#3b6209');

    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(20, 38, 5, 0.56)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Wet specular highlight bead
    ctx.fillStyle = 'rgba(255, 255, 242, 0.92)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.28, -ry * 0.26, Math.max(0.9, rx * 0.26), Math.max(0.7, ry * 0.24), -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  const pipY = hasNestUnderneath ? cy - size * 0.6 : cy + size * 0.5;
  drawHpPips(
    ctx,
    cx,
    pipY,
    swarm.hp,
    swarm.maxHp,
    CONFIG.colors.swarmDot,
    size
  );

  ctx.restore();
}

/**
 * Airborne Conidia visual: slow powdery spore clouds drifting over frontier hexes
 * of any colony that has evolved Airborne Conidia.
 */
export function updateAndDrawConidiaClouds(
  ctx: CanvasRenderingContext2D,
  clouds: ConidiaCloud[],
  hexes: Map<string, HexTile>,
  playerTraits: readonly TraitId[],
  rivalTraits: readonly TraitId[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  dtSec: number,
  now: number,
  reducedMotion: boolean,
  playerMold: MoldId = 'penicillium',
  rivalMold: MoldId = 'neurospora'
): void {
  const playerHas = playerTraits.includes('airborne_conidia');
  const rivalHas = rivalTraits.includes('airborne_conidia');
  if (!playerHas && !rivalHas) {
    clouds.length = 0;
    return;
  }

  const frontierHexes: HexTile[] = [];
  for (const hex of hexes.values()) {
    if (hex.owner === null) continue;
    if (hex.owner === 'player' && !playerHas) continue;
    if (hex.owner === 'rival' && !rivalHas) continue;

    let isFrontier = false;
    for (const dir of HEX_DIRECTIONS) {
      const n = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
      if (!n || n.owner !== hex.owner) {
        isFrontier = true;
        break;
      }
    }
    if (isFrontier) frontierHexes.push(hex);
  }

  if (frontierHexes.length === 0) return;

  const size = CONFIG.hexSize;
  const targetCount = Math.min(44, Math.max(12, Math.round(frontierHexes.length * 1.6)));

  const spawnCloud = (initialAgeRandom: boolean): ConidiaCloud => {
    const host = frontierHexes[Math.floor(Math.random() * frontierHexes.length)];
    const pos = axialToPixel(host.q, host.r, size);
    const maxAge = 5.5 + Math.random() * 5.0;
    const driftAng = Math.random() * Math.PI * 2;
    const speed = 3.5 + Math.random() * 4.5;
    return {
      x: pos.x + (Math.random() - 0.5) * size * 1.5,
      y: pos.y + (Math.random() - 0.5) * size * 1.5,
      vx: Math.cos(driftAng) * speed,
      vy: Math.sin(driftAng) * speed - 1.4,
      age: initialAgeRandom ? Math.random() * maxAge : 0,
      maxAge,
      radius: size * (0.28 + Math.random() * 0.24),
      phase: Math.random() * Math.PI * 2,
      owner: host.owner === 'rival' ? 'rival' : 'player',
    };
  };

  while (clouds.length < targetCount) {
    clouds.push(spawnCloud(true));
  }

  ctx.save();
  for (let i = clouds.length - 1; i >= 0; i--) {
    const c = clouds[i];
    if (!reducedMotion) {
      c.age += dtSec;
      c.x += (c.vx + Math.sin(now * 0.0006 + c.phase) * 2.2) * dtSec;
      c.y += (c.vy + Math.cos(now * 0.0005 + c.phase) * 1.5) * dtSec;
    }

    if (c.age >= c.maxAge) {
      if (clouds.length > targetCount) {
        clouds.splice(i, 1);
        continue;
      }
      clouds[i] = spawnCloud(false);
      continue;
    }

    if (c.x < minX || c.x > maxX || c.y < minY || c.y > maxY) continue;

    const lifeRatio = c.age / c.maxAge;
    const fade = Math.sin(lifeRatio * Math.PI);
    const alpha = fade * 0.32;
    if (alpha < 0.02) continue;

    const mold = c.owner === 'player' ? playerMold : rivalMold;
    const pal = MOLD_PALETTES[mold];
    const puffOffsets = [
      { ox: 0, oy: 0, rs: 1.0 },
      { ox: 0.42, oy: -0.18, rs: 0.72 },
      { ox: -0.38, oy: 0.2, rs: 0.68 },
    ];
    for (const po of puffOffsets) {
      const px = c.x + po.ox * c.radius;
      const py = c.y + po.oy * c.radius;
      const pr = c.radius * po.rs;
      const g = ctx.createRadialGradient(px, py, 1, px, py, pr);
      g.addColorStop(0, `rgba(${pal.cloudRgb}, ${(alpha * 0.95).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(${pal.rimOuterRgb}, ${(alpha * 0.36).toFixed(3)})`);
      g.addColorStop(1, `rgba(${pal.rimOuterRgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Updates and draws drifting spore dust particles and soft rising spore haze puffs
 * concentrated above hexes that produce more Spores (Spore Heads, Butter Plains, Capitals, etc.).
 */
export function updateAndDrawSporeParticles(
  ctx: CanvasRenderingContext2D,
  particles: SporeParticle[],
  colonyHexes: readonly HexTile[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  dtSec: number,
  now: number,
  reducedMotion: boolean,
  playerMold: MoldId = 'penicillium',
  rivalMold: MoldId = 'neurospora',
  playerTraits: readonly TraitId[] = [],
  rivalTraits: readonly TraitId[] = [],
  yeastCells: readonly YeastCell[] = [],
  playerEnzymes: readonly EnzymeId[] = [],
  rivalEnzymes: readonly EnzymeId[] = []
): void {
  if (colonyHexes.length === 0) return;

  const size = CONFIG.hexSize;

  // Compute exact per-hex spore production weight so dust density mirrors real spore output
  const emitters: Array<{
    hex: HexTile;
    sporeYield: number;
    cumWeight: number;
  }> = [];
  let totalWeight = 0;
  let totalSporeYield = 0;

  for (const hex of colonyHexes) {
    if (hex.owner === null) continue;
    const isPlayer = hex.owner === 'player';
    const traits = isPlayer ? playerTraits : rivalTraits;
    const enzymes = isPlayer ? playerEnzymes : rivalEnzymes;
    const mold = isPlayer ? playerMold : rivalMold;

    let sporeYield = hex.isCapital ? CONFIG.capitalBonus.spores : 0;
    let hexSpore = getTerrainYieldForColony(hex.owner, hex.terrain, traits, mold, enzymes).spores;
    if (hex.district) {
      hexSpore += getDistrictYield(hex.district, hex.terrain, traits).spores;
    }
    if (isHexLeechedByEnemy(yeastCells, hex.owner, hex)) {
      const enemyTraits = isPlayer ? rivalTraits : playerTraits;
      const factor = enemyTraits.includes('osmotic_yeast')
        ? CONFIG.yeastStrongLeechFactor
        : CONFIG.yeastLeechFactor;
      hexSpore = Math.floor(hexSpore * factor);
    }
    sporeYield += hexSpore;

    totalSporeYield += sporeYield;
    const sporeHeadBoost = hex.district === 'spore_head' ? 2.2 : 0;
    const weight = sporeYield > 0 ? 0.35 + sporeYield * 3.2 + sporeHeadBoost : 0.14;
    totalWeight += weight;
    emitters.push({ hex, sporeYield, cumWeight: totalWeight });
  }

  if (emitters.length === 0 || totalWeight <= 0) return;

  const pickEmitter = () => {
    const r = Math.random() * totalWeight;
    let lo = 0;
    let hi = emitters.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (emitters[mid].cumWeight < r) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return emitters[lo];
  };

  const initParticle = (p: SporeParticle, randomInitialAge: boolean) => {
    const emitter = pickEmitter();
    const host = emitter.hex;
    const pos = axialToPixel(host.q, host.r, size);
    const isHighProducer = emitter.sporeYield >= 1;
    const kind: 'dust' | 'puff' =
      isHighProducer && Math.random() < 0.32 ? 'puff' : 'dust';
    const spread = host.district === 'spore_head' ? size * 0.72 : size * 1.18;
    const maxAge =
      kind === 'puff' ? 3.8 + Math.random() * 3.6 : 4.2 + Math.random() * 5.2;

    p.x = pos.x + (Math.random() - 0.5) * spread;
    p.y =
      pos.y +
      (Math.random() - 0.5) * spread -
      (host.district === 'spore_head' ? size * 0.14 : 0);
    p.vx = (Math.random() - 0.38) * (kind === 'puff' ? 5.2 : 7.4);
    p.vy = -(kind === 'puff' ? 5.5 + Math.random() * 6.5 : 3.2 + Math.random() * 6.2);
    p.age = randomInitialAge ? Math.random() * maxAge : 0;
    p.maxAge = maxAge;
    p.radius =
      kind === 'puff'
        ? 3.0 + Math.random() * 3.2 + Math.min(2.4, emitter.sporeYield * 0.6)
        : 0.75 + Math.random() * 1.45;
    p.phase = Math.random() * Math.PI * 2;
    p.owner = host.owner === 'rival' ? 'rival' : 'player';
    p.kind = kind;
    p.intensity = Math.min(1.35, 0.58 + emitter.sporeYield * 0.22);
  };

  const targetCount = Math.min(
    185,
    Math.max(18, Math.round(totalSporeYield * 7.5 + emitters.length * 0.42))
  );

  while (particles.length < targetCount) {
    const p: SporeParticle = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      age: 0,
      maxAge: 5,
      radius: 1.2,
      phase: 0,
      owner: 'player',
      kind: 'dust',
      intensity: 0.8,
    };
    initParticle(p, true);
    particles.push(p);
  }

  ctx.save();
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (!reducedMotion) {
      p.age += dtSec;
      const swirl =
        Math.sin(now * 0.0011 + p.phase) * 4.4 +
        Math.cos(now * 0.0007 - p.phase * 1.3) * 2.2;
      p.x += (p.vx + swirl) * dtSec;
      p.y += (p.vy + Math.sin(now * 0.0014 + p.phase * 2) * 1.2) * dtSec;
    }

    if (p.age >= p.maxAge) {
      if (particles.length > targetCount) {
        particles.splice(i, 1);
        continue;
      }
      initParticle(p, false);
    }

    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

    const lifeRatio = p.age / p.maxAge;
    const fade = Math.sin(lifeRatio * Math.PI);
    const mold = p.owner === 'player' ? playerMold : rivalMold;
    const pal = MOLD_PALETTES[mold];

    if (p.kind === 'puff') {
      const alpha = Math.min(0.42, fade * 0.28 * p.intensity);
      if (alpha < 0.015) continue;
      const puffR = p.radius * (1.35 + lifeRatio * 1.45);
      const g = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, puffR);
      g.addColorStop(0, `rgba(${pal.sporeCoreRgb}, ${(alpha * 0.82).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(${pal.sporeHaloRgb}, ${(alpha * 0.5).toFixed(3)})`);
      g.addColorStop(1, `rgba(${pal.sporeHaloRgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, puffR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const twinkle = reducedMotion
        ? 0.9
        : 0.72 + 0.28 * Math.sin(now * 0.005 + p.phase * 3.1);
      const alpha = Math.min(0.92, fade * 0.72 * p.intensity * twinkle);
      if (alpha < 0.02) continue;

      const glowR = p.radius * 2.85;
      const g = ctx.createRadialGradient(p.x, p.y, 0.15, p.x, p.y, glowR);
      g.addColorStop(0, `rgba(${pal.sporeCoreRgb}, ${alpha.toFixed(3)})`);
      g.addColorStop(0.4, `rgba(${pal.sporeHaloRgb}, ${(alpha * 0.44).toFixed(3)})`);
      g.addColorStop(1, `rgba(${pal.sporeHaloRgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp bright micro-dust grain at the center of each spore speck
      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.7).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.55, p.radius * 0.52), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

