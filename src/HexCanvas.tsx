import React, { useEffect, useRef } from 'react';
import {
  AxialCoord,
  BacteriaNest,
  BacteriaSwarm,
  CONFIG,
  ColonyId,
  EnzymeId,
  EvolutionPulseEvent,
  FermentEvent,
  HEX_DIRECTIONS,
  HexTile,
  MoldId,
  TRAIT_PATHS,
  TraitId,
  TurnVisualEffects,
  YeastCell,
  YeastStrain,
  getEnemyDryStackCount,
  getEnemyLeechStackCount,
  hexDistance,
  hexKey,
  isYeastBlocked,
} from './rules';
import {
  SQRT3,
  TERRAIN_WORLD_HALF,
  TerrainTile,
  axialToPixel,
  clearTerrainCanvasCache,
  computeTerrainSignature,
  drawAnimatedTerrainAccents,
  getCachedTerrainCanvas,
  getCachedTerrainTiles,
  releaseCanvas,
  traceHexPath,
} from './drawTerrain';
import {
  ConidiaCloud,
  EvolutionPulseAnim,
  FermentBubbleBurst,
  MOLD_GROW_MS,
  MOLD_SHRIVEL_MS,
  MoldTransition,
  SporeParticle,
  VoidSpeck,
  createVoidSpecks,
  drawAntibioticHalos,
  drawCapitalDome,
  drawContactBlackRidge,
  drawCrawlingSwarm,
  drawDistrictStructure,
  drawEvolutionPulses,
  drawFermentBubbles,
  drawFuzzyMoldHex,
  drawGlowingTerritoryRim,
  drawHyphalThreadLink,
  drawInvasiveHyphaeThreads,
  drawSlimeNest,
  drawTraitMapEffects,
  drawYeastCell,
  renderStaticMoldCanvas,
  updateAndDrawConidiaClouds,
  updateAndDrawSporeParticles,
  updateStaticMoldCanvasRegion,
} from './drawMoldAndBacteria';

import type { CoordProjector } from './Tutorial';

export interface CameraFocusTarget {
  coord: AxialCoord;
  token: number;
}

export interface AlertPulseTarget {
  key: string;
  color: string;
  token: number;
}

export interface ConquestBadgeInfo {
  support: number;
  needed: number;
  conquerable: boolean;
}

interface HexCanvasProps {
  hexes: Map<string, HexTile>;
  nests: readonly BacteriaNest[];
  swarms: readonly BacteriaSwarm[];
  yeastCells: readonly YeastCell[];
  playerCapitalCoord: AxialCoord;
  rivalCapitalCoord: AxialCoord;
  playerMold: MoldId;
  rivalMold: MoldId;
  playerTraits: readonly TraitId[];
  rivalTraits: readonly TraitId[];
  playerEnzymes?: readonly EnzymeId[];
  rivalEnzymes?: readonly EnzymeId[];
  lockedFoodKeys?: Set<string>;
  claimableKeys: Set<string>;
  conquerableKeys: Set<string>;
  settlingKeys?: Set<string>;
  damagedKeys?: Set<string>;
  wornLevels?: Map<string, number>;
  conquestBadges?: Map<string, ConquestBadgeInfo>;
  pressureHighlightKeys?: Set<string>;
  spreadYeastKeys?: Set<string>;
  spreadYeastStrain?: YeastStrain;
  selectedKey: string | null;
  turnEffects: TurnVisualEffects;
  lastEvolutionEvent: EvolutionPulseEvent | null;
  lastFermentEvent?: FermentEvent | null;
  previewTrait?: TraitId | null;
  previewHighlightKeys?: Set<string>;
  previewSupportDeltas?: Map<string, number>;
  resetViewToken: number;
  focusTarget: CameraFocusTarget | null;
  alertPulse?: AlertPulseTarget | null;
  happyBurst?: AlertPulseTarget | null;
  tutorialHighlightKeys?: Set<string>;
  brighterClaimablePulse?: boolean;
  projectCoordRef?: React.MutableRefObject<CoordProjector | null>;
  isGameOver?: boolean;
  reduceEffects?: boolean;
  onSelectHex: (key: string | null) => void;
  onHoverHex?: (info: { key: string; screenX: number; screenY: number } | null) => void;
}

interface TrackedMoldTransition extends MoldTransition {
  bakedInStatic?: boolean;
}

interface CameraState {
  x: number;
  y: number;
  scale: number;
  baseScale: number;
  initialized: boolean;
}

interface CameraPanAnim {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  startTime: number;
}

interface PointerPoint {
  x: number;
  y: number;
}

interface ActiveMoveAnim {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  startTime: number;
}

interface ActiveFlashAnim {
  key: string;
  startTime: number;
}

function parseKeyToPixel(key: string, size: number): { x: number; y: number } {
  const [qStr, rStr] = key.split(',');
  return axialToPixel(Number(qStr), Number(rStr), size);
}

function pixelToAxial(x: number, y: number, size: number): AxialCoord {
  const fq = ((SQRT3 / 3) * x - (1 / 3) * y) / size;
  const fr = ((2 / 3) * y) / size;
  const fs = -fq - fr;

  let rq = Math.round(fq);
  let rr = Math.round(fr);
  const rs = Math.round(fs);

  const qDiff = Math.abs(rq - fq);
  const rDiff = Math.abs(rr - fr);
  const sDiff = Math.abs(rs - fs);

  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }

  return { q: rq, r: rr };
}

function computeBaseScale(width: number, height: number): number {
  const hexWidthWorld = SQRT3 * CONFIG.hexSize;
  const referenceSpan = Math.min(width, height);
  return Math.max(0.15, referenceSpan / (CONFIG.initialHexesAcross * hexWidthWorld));
}

function clampCamera(cam: CameraState): void {
  const safeBase = Number.isFinite(cam.baseScale) && cam.baseScale > 0 ? cam.baseScale : 1;
  cam.baseScale = safeBase;
  const minScale = safeBase * CONFIG.minZoomFactor;
  const maxScale = safeBase * CONFIG.maxZoomFactor;
  if (!Number.isFinite(cam.scale) || cam.scale <= 0) {
    cam.scale = safeBase;
  }
  cam.scale = Math.max(minScale, Math.min(maxScale, cam.scale));

  const maxOffset =
    (CONFIG.mapRadius + CONFIG.panPaddingHexes) * SQRT3 * CONFIG.hexSize;
  if (!Number.isFinite(cam.x)) cam.x = 0;
  if (!Number.isFinite(cam.y)) cam.y = 0;
  cam.x = Math.max(-maxOffset, Math.min(maxOffset, cam.x));
  cam.y = Math.max(-maxOffset, Math.min(maxOffset, cam.y));
}

/**
 * Blits a world-space offscreen canvas (or tile) to the screen by cropping strictly to the
 * visible viewport in screen space. This guarantees the GPU destination rect NEVER exceeds
 * the viewport size even at maximum zoom, preventing Chrome/Safari GPU drawImage dropouts.
 */
function drawWorldCanvasCropped(
  ctx: CanvasRenderingContext2D,
  srcCanvas: HTMLCanvasElement,
  worldMinX: number,
  worldMinY: number,
  worldMaxX: number,
  worldMaxY: number,
  padMinX: number,
  padMinY: number,
  padMaxX: number,
  padMaxY: number,
  cam: CameraState,
  width: number,
  height: number,
  dpr: number
): void {
  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  if (srcW <= 0 || srcH <= 0 || cam.scale <= 0) return;

  const viewHalfW = width / (2 * cam.scale);
  const viewHalfH = height / (2 * cam.scale);
  const viewMinX = cam.x - viewHalfW;
  const viewMaxX = cam.x + viewHalfW;
  const viewMinY = cam.y - viewHalfH;
  const viewMaxY = cam.y + viewHalfH;

  const visMinX = Math.max(worldMinX, viewMinX);
  const visMaxX = Math.min(worldMaxX, viewMaxX);
  const visMinY = Math.max(worldMinY, viewMinY);
  const visMaxY = Math.min(worldMaxY, viewMaxY);
  if (visMaxX <= visMinX || visMaxY <= visMinY) return;

  // Convert visible logical bounds to CSS screen coords, then snap outward to exact device
  // pixels using any tile bleed padding so adjacent tiles meet with zero hairline seam.
  const rawDx0 = width / 2 + (visMinX - cam.x) * cam.scale;
  const rawDx1 = width / 2 + (visMaxX - cam.x) * cam.scale;
  const rawDy0 = height / 2 + (visMinY - cam.y) * cam.scale;
  const rawDy1 = height / 2 + (visMaxY - cam.y) * cam.scale;

  let dx0 = Math.max(0, Math.floor(rawDx0 * dpr) / dpr);
  let dx1 = Math.min(width, Math.ceil(rawDx1 * dpr) / dpr);
  let dy0 = Math.max(0, Math.floor(rawDy0 * dpr) / dpr);
  let dy1 = Math.min(height, Math.ceil(rawDy1 * dpr) / dpr);

  // Map snapped screen bounds back to world coords and clamp to the canvas's padded world rect
  let wx0 = cam.x + (dx0 - width / 2) / cam.scale;
  let wx1 = cam.x + (dx1 - width / 2) / cam.scale;
  let wy0 = cam.y + (dy0 - height / 2) / cam.scale;
  let wy1 = cam.y + (dy1 - height / 2) / cam.scale;

  if (wx0 < padMinX) {
    wx0 = padMinX;
    dx0 = width / 2 + (wx0 - cam.x) * cam.scale;
  }
  if (wx1 > padMaxX) {
    wx1 = padMaxX;
    dx1 = width / 2 + (wx1 - cam.x) * cam.scale;
  }
  if (wy0 < padMinY) {
    wy0 = padMinY;
    dy0 = height / 2 + (wy0 - cam.y) * cam.scale;
  }
  if (wy1 > padMaxY) {
    wy1 = padMaxY;
    dy1 = height / 2 + (wy1 - cam.y) * cam.scale;
  }

  const dw = dx1 - dx0;
  const dh = dy1 - dy0;
  if (dw <= 0.25 || dh <= 0.25) return;

  const padSpanX = padMaxX - padMinX;
  const padSpanY = padMaxY - padMinY;
  if (padSpanX <= 0 || padSpanY <= 0) return;

  const sx = Math.max(0, Math.min(srcW, ((wx0 - padMinX) / padSpanX) * srcW));
  const sy = Math.max(0, Math.min(srcH, ((wy0 - padMinY) / padSpanY) * srcH));
  const sx1 = Math.max(0, Math.min(srcW, ((wx1 - padMinX) / padSpanX) * srcW));
  const sy1 = Math.max(0, Math.min(srcH, ((wy1 - padMinY) / padSpanY) * srcH));
  const sw = sx1 - sx;
  const sh = sy1 - sy;
  if (sw < 0.25 || sh < 0.25) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(srcCanvas, sx, sy, sw, sh, dx0, dy0, dw, dh);
  ctx.restore();
}

function findClosestSameOwnerNeighbor(
  hex: HexTile,
  hexes: Map<string, HexTile>,
  colony: ColonyId,
  capitalCoord: AxialCoord
): HexTile | null {
  let best: HexTile | null = null;
  let bestDist = Infinity;
  for (const dir of HEX_DIRECTIONS) {
    const neighbor = hexes.get(hexKey(hex.q + dir.q, hex.r + dir.r));
    if (!neighbor || neighbor.owner !== colony) continue;
    const d = hexDistance(neighbor, capitalCoord);
    if (d < bestDist) {
      bestDist = d;
      best = neighbor;
    }
  }
  return best;
}

export const HexCanvas: React.FC<HexCanvasProps> = ({
  hexes,
  nests,
  swarms,
  yeastCells,
  playerCapitalCoord,
  rivalCapitalCoord,
  playerMold,
  rivalMold,
  playerTraits,
  rivalTraits,
  playerEnzymes,
  rivalEnzymes,
  lockedFoodKeys,
  claimableKeys,
  conquerableKeys,
  settlingKeys,
  damagedKeys,
  wornLevels,
  conquestBadges,
  pressureHighlightKeys,
  spreadYeastKeys,
  spreadYeastStrain = 'leech',
  selectedKey,
  turnEffects,
  lastEvolutionEvent,
  lastFermentEvent = null,
  previewTrait = null,
  previewHighlightKeys,
  previewSupportDeltas,
  resetViewToken,
  focusTarget,
  alertPulse = null,
  happyBurst = null,
  tutorialHighlightKeys,
  brighterClaimablePulse = false,
  projectCoordRef,
  isGameOver = false,
  reduceEffects = false,
  onSelectHex,
  onHoverHex,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  // Keep latest reactive props in refs for the demand-driven render loop & event listeners
  const propsRef = useRef({
    hexes,
    nests,
    swarms,
    yeastCells,
    playerCapitalCoord,
    rivalCapitalCoord,
    playerMold,
    rivalMold,
    playerTraits,
    rivalTraits,
    playerEnzymes,
    rivalEnzymes,
    lockedFoodKeys,
    claimableKeys,
    conquerableKeys,
    settlingKeys,
    damagedKeys,
    wornLevels,
    conquestBadges,
    pressureHighlightKeys,
    spreadYeastKeys,
    spreadYeastStrain,
    previewTrait,
    previewHighlightKeys,
    previewSupportDeltas,
    tutorialHighlightKeys,
    selectedKey,
    brighterClaimablePulse,
    isGameOver,
    reduceEffects,
    onSelectHex,
    onHoverHex,
  });
  propsRef.current = {
    hexes,
    nests,
    swarms,
    yeastCells,
    playerCapitalCoord,
    rivalCapitalCoord,
    playerMold,
    rivalMold,
    playerTraits,
    rivalTraits,
    playerEnzymes,
    rivalEnzymes,
    lockedFoodKeys,
    claimableKeys,
    conquerableKeys,
    settlingKeys,
    damagedKeys,
    wornLevels,
    conquestBadges,
    pressureHighlightKeys,
    spreadYeastKeys,
    spreadYeastStrain,
    previewTrait,
    previewHighlightKeys,
    previewSupportDeltas,
    tutorialHighlightKeys,
    selectedKey,
    brighterClaimablePulse,
    isGameOver,
    reduceEffects,
    onSelectHex,
    onHoverHex,
  };

  const cameraRef = useRef<CameraState>({
    x: 0,
    y: 0,
    scale: 1,
    baseScale: 1,
    initialized: false,
  });
  const panAnimRef = useRef<CameraPanAnim | null>(null);

  const viewportRef = useRef({ width: 0, height: 0, dpr: 1 });
  const hoveredKeyRef = useRef<string | null>(null);

  // Offscreen static terrain caches (2x2 sub-1024px full-detail tiles + zoomed-out strategic canvas)
  const terrainTilesRef = useRef<TerrainTile[] | null>(null);
  const terrainStrategicCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainSigRef = useRef<string>('');
  const vignetteCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Offscreen settled mold carpet + thread network cache for both molds (supports incremental 2-hex patches)
  const moldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const moldFullRebuildRef = useRef<boolean>(true);
  const moldDirtyKeysRef = useRef<Set<string>>(new Set());
  const prevMoldMetaRef = useRef<string>('');
  const prevDistrictSigRef = useRef<string>('');

  // Territory grow-in (~500 ms) and shrivel-out (~450 ms) transition tracking for both colonies
  const prevOwnersRef = useRef<Map<string, ColonyId>>(new Map());
  const moldTransitionsRef = useRef<Map<string, TrackedMoldTransition>>(new Map());
  const lastResetTokenRef = useRef<number>(resetViewToken);
  const lastFocusTokenRef = useRef<number>(0);

  // Ambient void specks, drifting colony spore particles, and Airborne Conidia powder clouds
  const voidSpecksRef = useRef<VoidSpeck[] | null>(null);

  // Expose live axial-to-screen projection for map-anchored tutorial tips
  useEffect(() => {
    if (!projectCoordRef) return;
    projectCoordRef.current = (coord: AxialCoord) => {
      const world = axialToPixel(coord.q, coord.r, CONFIG.hexSize);
      const cam = cameraRef.current;
      const vp = viewportRef.current;
      return {
        x: vp.width / 2 + (world.x - cam.x) * cam.scale,
        y: vp.height / 2 + (world.y - cam.y) * cam.scale,
        radiusPx: CONFIG.hexSize * cam.scale,
      };
    };
    return () => {
      projectCoordRef.current = null;
    };
  }, [projectCoordRef]);
  if (voidSpecksRef.current === null) {
    voidSpecksRef.current = createVoidSpecks(150);
  }
  const sporeParticlesRef = useRef<SporeParticle[]>([]);
  const conidiaCloudsRef = useRef<ConidiaCloud[]>([]);

  // Active turn animations (300ms swarm moves, red eaten-hex flashes, and 1s evolution pulses)
  const moveAnimsRef = useRef<Map<string, ActiveMoveAnim>>(new Map());
  const flashAnimsRef = useRef<ActiveFlashAnim[]>([]);
  const evolutionPulsesRef = useRef<EvolutionPulseAnim[]>([]);
  const fermentBurstsRef = useRef<FermentBubbleBurst[]>([]);
  const alertPulseAnimRef = useRef<{
    key: string;
    color: string;
    startTime: number;
  } | null>(null);
  const lastAlertPulseTokenRef = useRef<number>(0);
  const happyBurstAnimRef = useRef<{
    key: string;
    color: string;
    startTime: number;
  } | null>(null);
  const lastHappyBurstTokenRef = useRef<number>(0);
  const lastEffectIdRef = useRef<number>(0);
  const lastEvolutionIdRef = useRef<number>(0);
  const lastFermentIdRef = useRef<number>(0);

  // Pointer gesture tracking (supports mouse drag, touch pan, and 2-finger pinch zoom)
  const pointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const gestureRef = useRef({
    totalDragDist: 0,
    hadPinch: false,
    prevPinchDist: 0,
    prevPinchMidX: 0,
    prevPinchMidY: 0,
  });

  // Reuse shared static terrain canvas immediately; defer zoomed-out strategic terrain to idle time
  useEffect(() => {
    const sig = computeTerrainSignature(hexes);
    let cancelIdleBuild: (() => void) | null = null;

    if (sig !== terrainSigRef.current || !terrainTilesRef.current) {
      terrainSigRef.current = sig;
      terrainTilesRef.current = getCachedTerrainTiles(hexes);
      terrainStrategicCanvasRef.current = null;

      // Build zoomed-out strategic terrain canvas in idle time AFTER first frame paints
      const targetHexes = hexes;
      const targetSig = sig;
      let cancelled = false;
      let innerRaf = 0;
      let idleHandle = 0;
      let fallbackTimer = 0;

      const buildStrategic = () => {
        if (cancelled || terrainSigRef.current !== targetSig) return;
        terrainStrategicCanvasRef.current = getCachedTerrainCanvas(targetHexes, {
          lowDetail: true,
        });
        const cam = cameraRef.current;
        if (cam.initialized && cam.scale < cam.baseScale * 0.62) {
          requestRenderRef.current?.();
        }
      };

      innerRaf = requestAnimationFrame(() => {
        if (cancelled) return;
        const win = window as Window & {
          requestIdleCallback?: (
            cb: () => void,
            opts?: { timeout: number }
          ) => number;
          cancelIdleCallback?: (id: number) => void;
        };
        if (typeof win.requestIdleCallback === 'function') {
          idleHandle = win.requestIdleCallback(buildStrategic, { timeout: 1500 });
        } else {
          fallbackTimer = window.setTimeout(buildStrategic, 160);
        }
      });

      cancelIdleBuild = () => {
        cancelled = true;
        if (innerRaf) cancelAnimationFrame(innerRaf);
        const win = window as Window & {
          cancelIdleCallback?: (id: number) => void;
        };
        if (idleHandle && typeof win.cancelIdleCallback === 'function') {
          win.cancelIdleCallback(idleHandle);
        }
        if (fallbackTimer) window.clearTimeout(fallbackTimer);
      };
    }

    // Track ownership diffs for smooth 500ms grow-in and shrivel-out transitions + incremental mold patching
    const isFreshMap = lastResetTokenRef.current !== resetViewToken;
    const nextOwners = new Map<string, ColonyId>();
    const hasRhizomorph =
      playerTraits.includes('rhizomorph_cords') ||
      rivalTraits.includes('rhizomorph_cords');
    let districtSig = '';
    for (const hex of hexes.values()) {
      if (hex.owner !== null) {
        nextOwners.set(hex.key, hex.owner);
        if (hasRhizomorph && hex.district) {
          districtSig += `${hex.key}:${hex.owner}:${hex.district}|`;
        }
      }
    }

    const metaSig = `${sig}|${playerMold}|${rivalMold}|${playerTraits.join(',')}|${rivalTraits.join(',')}`;
    const needsFullMoldRebuild =
      isFreshMap ||
      prevOwnersRef.current.size === 0 ||
      !moldCanvasRef.current ||
      metaSig !== prevMoldMetaRef.current ||
      (hasRhizomorph && districtSig !== prevDistrictSigRef.current);

    prevMoldMetaRef.current = metaSig;
    prevDistrictSigRef.current = districtSig;

    if (isFreshMap || prevOwnersRef.current.size === 0) {
      lastResetTokenRef.current = resetViewToken;
      moldTransitionsRef.current.clear();
      sporeParticlesRef.current = [];
      conidiaCloudsRef.current = [];
      evolutionPulsesRef.current = [];
    }

    if (needsFullMoldRebuild) {
      moldFullRebuildRef.current = true;
      moldDirtyKeysRef.current.clear();
    } else {
      const now = performance.now();
      const prevOwners = prevOwnersRef.current;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      for (const [key, owner] of nextOwners.entries()) {
        const prev = prevOwners.get(key);
        if (prev === undefined) {
          // Newly claimed unowned hex: keep moldCanvas untouched during grow-in and patch ONCE when settled
          if (prefersReducedMotion) {
            moldDirtyKeysRef.current.add(key);
          } else {
            moldTransitionsRef.current.set(key, {
              kind: 'growing',
              owner,
              startTime: now,
              bakedInStatic: false,
            });
          }
        } else if (prev !== owner) {
          // Conquered hex: immediately patch new owner ONCE into moldCanvas (never rebuilt again on grow finish)
          moldDirtyKeysRef.current.add(key);
          if (!prefersReducedMotion) {
            moldTransitionsRef.current.set(key, {
              kind: 'growing',
              owner,
              startTime: now,
              bakedInStatic: true,
            });
          }
        }
      }
      for (const [key, prevOwner] of prevOwners.entries()) {
        if (!nextOwners.has(key)) {
          // Lost/eaten hex: clear ONCE from moldCanvas now; zero redraw when shrivel finishes
          moldDirtyKeysRef.current.add(key);
          if (!prefersReducedMotion) {
            moldTransitionsRef.current.set(key, {
              kind: 'shriveling',
              owner: prevOwner,
              startTime: now,
              bakedInStatic: false,
            });
          }
        }
      }
    }

    prevOwnersRef.current = nextOwners;
    requestRenderRef.current?.();

    return () => {
      cancelIdleBuild?.();
    };
  }, [hexes, resetViewToken, playerTraits, rivalTraits, playerMold, rivalMold]);

  // Trigger a ~1 second light pulse from Capital when either mold evolves a trait
  useEffect(() => {
    if (
      !lastEvolutionEvent ||
      lastEvolutionEvent.id === lastEvolutionIdRef.current
    ) {
      return;
    }
    lastEvolutionIdRef.current = lastEvolutionEvent.id;
    evolutionPulsesRef.current.push({
      colony: lastEvolutionEvent.colony,
      startTime: performance.now(),
    });
  }, [lastEvolutionEvent]);

  // Trigger rising bubbles from Capital whenever either mold uses Ferment
  useEffect(() => {
    if (
      !lastFermentEvent ||
      lastFermentEvent.id === lastFermentIdRef.current
    ) {
      return;
    }
    lastFermentIdRef.current = lastFermentEvent.id;
    fermentBurstsRef.current.push({
      colony: lastFermentEvent.colony,
      startTime: performance.now(),
    });
    requestRenderRef.current?.();
  }, [lastFermentEvent]);

  // Trigger swarm move (~300ms) and eaten-hex red flash animations on new turn effects
  useEffect(() => {
    if (turnEffects.id === lastEffectIdRef.current) return;
    lastEffectIdRef.current = turnEffects.id;

    const now = performance.now();
    const moves = new Map<string, ActiveMoveAnim>();
    for (const ev of turnEffects.swarmMoves) {
      const from = parseKeyToPixel(ev.fromKey, CONFIG.hexSize);
      const to = parseKeyToPixel(ev.toKey, CONFIG.hexSize);
      moves.set(ev.swarmId, {
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        startTime: now,
      });
    }
    moveAnimsRef.current = moves;

    if (turnEffects.eatenHexKeys.length > 0) {
      flashAnimsRef.current = turnEffects.eatenHexKeys.map((key) => ({
        key,
        startTime: now,
      }));
    }
  }, [turnEffects]);

  // Trigger short hex highlight pulse when a Rival Alert banner is tapped
  useEffect(() => {
    if (!alertPulse || alertPulse.token === lastAlertPulseTokenRef.current) return;
    lastAlertPulseTokenRef.current = alertPulse.token;
    alertPulseAnimRef.current = {
      key: alertPulse.key,
      color: alertPulse.color,
      startTime: performance.now(),
    };
  }, [alertPulse]);

  // Trigger joyful completion burst on a hex when a tutorial step succeeds
  useEffect(() => {
    if (!happyBurst || happyBurst.token === lastHappyBurstTokenRef.current) return;
    lastHappyBurstTokenRef.current = happyBurst.token;
    happyBurstAnimRef.current = {
      key: happyBurst.key,
      color: happyBurst.color,
      startTime: performance.now(),
    };
  }, [happyBurst]);

  // Smoothly pan camera when "Find rival" or a Rival Alert banner is pressed
  useEffect(() => {
    if (!focusTarget || focusTarget.token === lastFocusTokenRef.current) return;
    lastFocusTokenRef.current = focusTarget.token;

    const targetPos = axialToPixel(
      focusTarget.coord.q,
      focusTarget.coord.r,
      CONFIG.hexSize
    );
    const cam = cameraRef.current;
    panAnimRef.current = {
      fromX: cam.x,
      fromY: cam.y,
      toX: targetPos.x,
      toY: targetPos.y,
      startTime: performance.now(),
    };
  }, [focusTarget]);

  // Reset camera centered on player's Capital whenever a new map is generated
  useEffect(() => {
    moveAnimsRef.current.clear();
    flashAnimsRef.current = [];
    evolutionPulsesRef.current = [];
    conidiaCloudsRef.current = [];
    lastEffectIdRef.current = 0;
    lastEvolutionIdRef.current = 0;
    panAnimRef.current = null;

    const { width, height } = viewportRef.current;
    if (width > 0 && height > 0) {
      const baseScale = computeBaseScale(width, height);
      const pCapPos = axialToPixel(
        propsRef.current.playerCapitalCoord.q,
        propsRef.current.playerCapitalCoord.r,
        CONFIG.hexSize
      );
      cameraRef.current = {
        x: pCapPos.x,
        y: pCapPos.y,
        scale: baseScale,
        baseScale,
        initialized: true,
      };
      clampCamera(cameraRef.current);
    } else {
      cameraRef.current.initialized = false;
    }
    requestRenderRef.current?.();
  }, [resetViewToken]);

  // Trigger an on-demand redraw whenever any reactive gameplay or UI prop changes
  useEffect(() => {
    if (reduceEffects) {
      sporeParticlesRef.current = [];
      conidiaCloudsRef.current = [];
    }
    requestRenderRef.current?.();
  }, [
    hexes,
    nests,
    swarms,
    yeastCells,
    playerCapitalCoord,
    rivalCapitalCoord,
    playerMold,
    rivalMold,
    playerTraits,
    rivalTraits,
    playerEnzymes,
    rivalEnzymes,
    lockedFoodKeys,
    claimableKeys,
    conquerableKeys,
    settlingKeys,
    damagedKeys,
    wornLevels,
    conquestBadges,
    pressureHighlightKeys,
    spreadYeastKeys,
    spreadYeastStrain,
    previewTrait,
    previewHighlightKeys,
    previewSupportDeltas,
    lastFermentEvent,
    selectedKey,
    turnEffects,
    lastEvolutionEvent,
    focusTarget,
    alertPulse,
    happyBurst,
    tutorialHighlightKeys,
    brighterClaimablePulse,
    isGameOver,
    reduceEffects,
  ]);

  // Resize observer + wheel listener + context recovery + requestAnimationFrame render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false }) ?? canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const buildVignetteCanvas = () => {
      // Compact 256x256 radial gradient saves ~6-8 MB of GPU VRAM vs full-viewport canvas
      const vigSize = 256;
      const vigCanvas = document.createElement('canvas');
      vigCanvas.width = vigSize;
      vigCanvas.height = vigSize;
      const vCtx = vigCanvas.getContext('2d');
      if (!vCtx) return null;
      const vigRadius = Math.hypot(vigSize, vigSize) * 0.62;
      const vignette = vCtx.createRadialGradient(
        vigSize * 0.5,
        vigSize * 0.5,
        vigRadius * 0.42,
        vigSize * 0.5,
        vigSize * 0.5,
        vigRadius
      );
      vignette.addColorStop(0, 'rgba(6, 8, 12, 0)');
      vignette.addColorStop(0.75, 'rgba(6, 8, 12, 0.22)');
      vignette.addColorStop(1, 'rgba(4, 6, 10, 0.64)');
      vCtx.fillStyle = vignette;
      vCtx.fillRect(0, 0, vigSize, vigSize);
      return vigCanvas;
    };

    let rafId = 0;
    let ambientTimerId = 0;
    let isDestroyed = false;
    let lastFrameTime = performance.now();

    const cancelScheduled = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (ambientTimerId) {
        window.clearTimeout(ambientTimerId);
        ambientTimerId = 0;
      }
    };

    const scheduleImmediateFrame = () => {
      if (isDestroyed || document.hidden) return;
      if (ambientTimerId) {
        window.clearTimeout(ambientTimerId);
        ambientTimerId = 0;
      }
      if (!rafId) {
        rafId = requestAnimationFrame(render);
      }
    };

    const scheduleAmbientFrame = () => {
      if (isDestroyed || document.hidden) return;
      if (rafId || ambientTimerId) return;
      // Ambient effects run at most 20 fps (~50 ms between frames)
      ambientTimerId = window.setTimeout(() => {
        ambientTimerId = 0;
        if (isDestroyed || document.hidden) return;
        if (!rafId) {
          rafId = requestAnimationFrame(render);
        }
      }, 50);
    };

    requestRenderRef.current = scheduleImmediateFrame;

    const updateCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      viewportRef.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (
        !vignetteCanvasRef.current ||
        vignetteCanvasRef.current.width <= 0 ||
        vignetteCanvasRef.current.height <= 0
      ) {
        releaseCanvas(vignetteCanvasRef.current);
        vignetteCanvasRef.current = buildVignetteCanvas();
      }

      const newBaseScale = computeBaseScale(width, height);
      const cam = cameraRef.current;

      if (!cam.initialized) {
        const pCapPos = axialToPixel(
          propsRef.current.playerCapitalCoord.q,
          propsRef.current.playerCapitalCoord.r,
          CONFIG.hexSize
        );
        cam.x = pCapPos.x;
        cam.y = pCapPos.y;
        cam.scale = newBaseScale;
        cam.baseScale = newBaseScale;
        cam.initialized = true;
        clampCamera(cam);
      } else {
        const relativeZoom = cam.scale / cam.baseScale;
        cam.baseScale = newBaseScale;
        cam.scale = newBaseScale * relativeZoom;
        clampCamera(cam);
      }
      scheduleImmediateFrame();
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      panAnimRef.current = null;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      const cam = cameraRef.current;
      const { width, height } = viewportRef.current;

      const worldXBefore = (sx - width / 2) / cam.scale + cam.x;
      const worldYBefore = (sy - height / 2) / cam.scale + cam.y;

      const clampedDeltaY = Math.max(-400, Math.min(400, e.deltaY));
      const zoomFactor = Math.exp(-clampedDeltaY * CONFIG.wheelZoomSensitivity);
      cam.scale *= zoomFactor;
      clampCamera(cam);

      cam.x = worldXBefore - (sx - width / 2) / cam.scale;
      cam.y = worldYBefore - (sy - height / 2) / cam.scale;
      clampCamera(cam);
      scheduleImmediateFrame();
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelScheduled();
    };

    const handleContextRestored = () => {
      clearTerrainCanvasCache();
      terrainTilesRef.current = null;
      terrainStrategicCanvasRef.current = null;
      terrainSigRef.current = '';
      releaseCanvas(moldCanvasRef.current);
      moldCanvasRef.current = null;
      moldFullRebuildRef.current = true;
      moldDirtyKeysRef.current.clear();
      releaseCanvas(vignetteCanvasRef.current);
      vignetteCanvasRef.current = null;
      updateCanvasSize();
      scheduleImmediateFrame();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        cancelScheduled();
      } else {
        lastFrameTime = performance.now();
        // If mobile browser evicted offscreen backing stores while backgrounded, trigger clean rebuild
        if (
          terrainTilesRef.current &&
          terrainTilesRef.current.some(
            (t) => t.canvas.width <= 0 || t.canvas.height <= 0
          )
        ) {
          terrainTilesRef.current = null;
          terrainStrategicCanvasRef.current = null;
          terrainSigRef.current = '';
        }
        if (
          moldCanvasRef.current &&
          (moldCanvasRef.current.width <= 0 || moldCanvasRef.current.height <= 0)
        ) {
          moldCanvasRef.current = null;
          moldFullRebuildRef.current = true;
        }
        scheduleImmediateFrame();
      }
    };

    function render(now: number) {
      rafId = 0;
      if (isDestroyed || document.hidden || !ctx) return;
      const ctxWithLoss = ctx as CanvasRenderingContext2D & {
        isContextLost?: () => boolean;
      };
      if (typeof ctxWithLoss.isContextLost === 'function' && ctxWithLoss.isContextLost()) {
        return;
      }

      const dtSec = Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const { width, height, dpr } = viewportRef.current;
      if (width <= 0 || height <= 0) return;
      const cam = cameraRef.current;

      try {

      // Advance smooth camera pan if active (e.g. "Find rival")
      const panAnim = panAnimRef.current;
      if (panAnim) {
        if (prefersReducedMotion) {
          cam.x = panAnim.toX;
          cam.y = panAnim.toY;
          clampCamera(cam);
          panAnimRef.current = null;
        } else {
          const t = Math.min(
            1,
            Math.max(0, (now - panAnim.startTime) / CONFIG.cameraPanAnimMs)
          );
          const eased = 1 - Math.pow(1 - t, 3);
          cam.x = panAnim.fromX + (panAnim.toX - panAnim.fromX) * eased;
          cam.y = panAnim.fromY + (panAnim.toY - panAnim.fromY) * eased;
          clampCamera(cam);
          if (t >= 1) panAnimRef.current = null;
        }
      }

      const {
        hexes: currentHexes,
        nests: currentNests,
        swarms: currentSwarms,
        yeastCells: currentYeastCells,
        playerCapitalCoord: currentPlayerCap,
        rivalCapitalCoord: currentRivalCap,
        playerMold: currentPlayerMold,
        rivalMold: currentRivalMold,
        playerTraits: currentPlayerTraits,
        rivalTraits: currentRivalTraits,
        playerEnzymes: currentPlayerEnzymes,
        rivalEnzymes: currentRivalEnzymes,
        lockedFoodKeys: currentLockedFoodKeys,
        claimableKeys: currentClaimable,
        conquerableKeys: currentConquerable,
        settlingKeys: currentSettlingKeys,
        damagedKeys: currentDamagedKeys,
        wornLevels: currentWornLevels,
        conquestBadges: currentConquestBadges,
        pressureHighlightKeys: currentPressureHighlights,
        spreadYeastKeys: currentSpreadYeastKeys,
        spreadYeastStrain: currentSpreadYeastStrain,
        selectedKey: currentSelected,
        isGameOver: currentIsGameOver,
        reduceEffects: currentReduceEffects,
      } = propsRef.current;
      const disableAmbient = prefersReducedMotion || currentReduceEffects;
      const size = CONFIG.hexSize;

      // Clean up completed grow-in / shrivel-out transitions:
      // - unbaked 'growing' hexes patch ONCE into moldCanvas when settled;
      // - 'shriveling' and already-baked conquered hexes need ZERO extra moldCanvas redraw.
      const transitions = moldTransitionsRef.current;
      if (transitions.size > 0) {
        for (const [key, tr] of transitions.entries()) {
          const duration = tr.kind === 'growing' ? MOLD_GROW_MS : MOLD_SHRIVEL_MS;
          if (prefersReducedMotion || now - tr.startTime >= duration) {
            transitions.delete(key);
            if (tr.kind === 'growing' && !tr.bakedInStatic) {
              moldDirtyKeysRef.current.add(key);
            }
          }
        }
      }

      // Ensure static terrain tiles are valid (self-heals if GPU evicted or cleared)
      const tilesInvalid =
        !terrainTilesRef.current ||
        terrainTilesRef.current.length !== 4 ||
        terrainTilesRef.current.some(
          (t) => t.canvas.width <= 0 || t.canvas.height <= 0
        );
      if (tilesInvalid) {
        terrainSigRef.current = computeTerrainSignature(currentHexes);
        terrainTilesRef.current = getCachedTerrainTiles(currentHexes);
        terrainStrategicCanvasRef.current = null;
      }

      // Full rebuild ONLY on fresh map / trait / mold change; otherwise incrementally patch changed hexes + 2-hex margin
      const moldMissingOrEvicted =
        !moldCanvasRef.current ||
        moldCanvasRef.current.width <= 0 ||
        moldCanvasRef.current.height <= 0;
      if (moldFullRebuildRef.current || moldMissingOrEvicted) {
        const animatingKeys = new Set<string>();
        for (const [key, tr] of transitions.entries()) {
          if (!tr.bakedInStatic) animatingKeys.add(key);
        }
        const prevMoldCanvas = moldCanvasRef.current;
        moldCanvasRef.current = renderStaticMoldCanvas(
          currentHexes,
          animatingKeys,
          currentPlayerCap,
          currentRivalCap,
          currentPlayerTraits,
          currentRivalTraits,
          currentPlayerMold,
          currentRivalMold
        );
        if (prevMoldCanvas && prevMoldCanvas !== moldCanvasRef.current) {
          releaseCanvas(prevMoldCanvas);
        }
        moldFullRebuildRef.current = false;
        moldDirtyKeysRef.current.clear();
      } else if (moldDirtyKeysRef.current.size > 0 && moldCanvasRef.current) {
        const animatingKeys = new Set<string>();
        for (const [key, tr] of transitions.entries()) {
          if (!tr.bakedInStatic) animatingKeys.add(key);
        }
        updateStaticMoldCanvasRegion(
          moldCanvasRef.current,
          currentHexes,
          moldDirtyKeysRef.current,
          animatingKeys,
          currentPlayerCap,
          currentRivalCap,
          currentPlayerTraits,
          currentRivalTraits,
          currentPlayerMold,
          currentRivalMold
        );
        moldDirtyKeysRef.current.clear();
      }

      // --- Screen Background (near-black with subtle void depth) ---
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = CONFIG.colors.background;
      ctx.fillRect(0, 0, width, height);

      // --- World-Space Transform ---
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(cam.scale, cam.scale);
      ctx.translate(-cam.x, -cam.y);

      const halfW = width / 2 / cam.scale + size * 2.2;
      const halfH = height / 2 / cam.scale + size * 2.2;
      const minX = cam.x - halfW;
      const maxX = cam.x + halfW;
      const minY = cam.y - halfH;
      const maxY = cam.y + halfH;

      // Pass 0: Faint specks floating in the dark void around the bread (skipped when Reduce effects is on)
      const specks = voidSpecksRef.current;
      if (specks && !currentReduceEffects) {
        for (let i = 0; i < specks.length; i++) {
          const sp = specks[i];
          if (sp.x < minX || sp.x > maxX || sp.y < minY || sp.y > maxY) continue;
          ctx.fillStyle = sp.warm
            ? `rgba(218, 198, 168, ${sp.alpha})`
            : `rgba(148, 214, 212, ${sp.alpha})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Strategic zoomed-out view reduces fine texture detail while preserving colours, territory & silhouettes
      const isStrategicView = cam.scale < cam.baseScale * 0.62;

      // Pass 1: Blit pre-rendered organic static bread landscape cropped strictly to the visible viewport
      const strategicCandidate = terrainStrategicCanvasRef.current;
      const strategicReady =
        strategicCandidate !== null &&
        strategicCandidate.width > 0 &&
        strategicCandidate.height > 0;
      if (isStrategicView && strategicReady) {
        drawWorldCanvasCropped(
          ctx,
          strategicCandidate,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          cam,
          width,
          height,
          dpr
        );
      } else if (terrainTilesRef.current) {
        for (const tile of terrainTilesRef.current) {
          drawWorldCanvasCropped(
            ctx,
            tile.canvas,
            tile.worldMinX,
            tile.worldMinY,
            tile.worldMaxX,
            tile.worldMaxY,
            tile.padMinX,
            tile.padMinY,
            tile.padMaxX,
            tile.padMaxY,
            cam,
            width,
            height,
            dpr
          );
        }
      } else if (strategicReady) {
        drawWorldCanvasCropped(
          ctx,
          strategicCandidate,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          cam,
          width,
          height,
          dpr
        );
      }

      // Pass 1b: Subtle animated terrain life (skipped in zoomed-out strategic view or when Reduce effects is on)
      if (!isStrategicView && !currentReduceEffects) {
        drawAnimatedTerrainAccents(
          ctx,
          currentHexes,
          minX,
          maxX,
          minY,
          maxY,
          now,
          disableAmbient
        );
      }

      // Pass 2: Blit cached fuzzy mold carpets + hyphal thread networks cropped strictly to the viewport
      if (
        moldCanvasRef.current &&
        moldCanvasRef.current.width > 0 &&
        moldCanvasRef.current.height > 0
      ) {
        drawWorldCanvasCropped(
          ctx,
          moldCanvasRef.current,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF,
          cam,
          width,
          height,
          dpr
        );
      }

      // Pass 2b: Active 500ms grow-in and shrivel-out mold hexes for either colony (on-screen only)
      if (transitions.size > 0) {
        for (const [key, tr] of transitions.entries()) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }
          const duration = tr.kind === 'growing' ? MOLD_GROW_MS : MOLD_SHRIVEL_MS;
          const rawT = Math.min(1, Math.max(0, (now - tr.startTime) / duration));
          const progress =
            tr.kind === 'growing'
              ? 1 - Math.pow(1 - rawT, 3)
              : Math.pow(1 - rawT, 2);

          const capCoord =
            tr.owner === 'player' ? currentPlayerCap : currentRivalCap;
          const colonyTraits =
            tr.owner === 'player' ? currentPlayerTraits : currentRivalTraits;
          const colonyMold =
            tr.owner === 'player' ? currentPlayerMold : currentRivalMold;
          drawFuzzyMoldHex(
            ctx,
            hex,
            currentHexes,
            size,
            progress,
            tr.owner,
            capCoord,
            colonyTraits,
            colonyMold
          );

          const parent = findClosestSameOwnerNeighbor(
            hex,
            currentHexes,
            tr.owner,
            capCoord
          );
          if (parent) {
            drawHyphalThreadLink(
              ctx,
              parent,
              hex,
              hexDistance(hex, capCoord),
              size,
              progress,
              tr.owner,
              colonyMold
            );
          }
        }
      }

      // Pass 2c: Red flash on recently eaten hexes (on-screen only)
      const activeFlashes = flashAnimsRef.current;
      if (activeFlashes.length > 0) {
        const remaining: ActiveFlashAnim[] = [];
        for (const flash of activeFlashes) {
          const elapsed = now - flash.startTime;
          if (elapsed >= CONFIG.eatenFlashMs) continue;
          remaining.push(flash);

          const hex = currentHexes.get(flash.key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }
          const progress = Math.max(0, elapsed / CONFIG.eatenFlashMs);
          const alpha = (1 - progress) * 0.72;
          const rg = ctx.createRadialGradient(
            pos.x,
            pos.y,
            4,
            pos.x,
            pos.y,
            size * 1.05
          );
          rg.addColorStop(0, `rgba(239, 68, 68, ${alpha.toFixed(3)})`);
          rg.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, size * 1.05, 0, Math.PI * 2);
          ctx.fill();
        }
        flashAnimsRef.current = remaining;
      }

      // Pass 3: Breathing glowing outer rims (or glossy black Melanin Wall rims) for both colonies
      drawGlowingTerritoryRim(
        ctx,
        currentHexes,
        currentPlayerTraits,
        currentRivalTraits,
        cam.scale,
        minX,
        maxX,
        minY,
        maxY,
        now,
        disableAmbient,
        currentPlayerMold,
        currentRivalMold
      );

      // Pass 3b: Thick glossy black barrage ridge wherever the two molds touch
      drawContactBlackRidge(
        ctx,
        currentHexes,
        cam.scale,
        minX,
        maxX,
        minY,
        maxY
      );

      const currentPreviewTrait = propsRef.current.previewTrait;
      const effectivePlayerTraits: readonly TraitId[] =
        currentPreviewTrait && !currentPlayerTraits.includes(currentPreviewTrait)
          ? [...currentPlayerTraits, currentPreviewTrait]
          : currentPlayerTraits;

      // Pass 3b2: Invasive Hyphae dark veins reaching into enemy hexes
      drawInvasiveHyphaeThreads(
        ctx,
        currentHexes,
        effectivePlayerTraits,
        currentRivalTraits,
        minX,
        maxX,
        minY,
        maxY,
        now,
        disableAmbient,
        currentPlayerMold,
        currentRivalMold
      );

      // Pass 3b3: Apical Growth tips, Fairy Ring mushrooms, Citric Etch crust bubbles
      drawTraitMapEffects(
        ctx,
        currentHexes,
        effectivePlayerTraits,
        currentRivalTraits,
        minX,
        maxX,
        minY,
        maxY,
        now,
        disableAmbient,
        currentPlayerMold,
        currentRivalMold
      );

      // Pass 3c: Faint pulsing radius-1 Antibiotic Halo & brighter Antibiotic Surge rings
      drawAntibioticHalos(
        ctx,
        currentHexes,
        effectivePlayerTraits,
        currentRivalTraits,
        cam.scale,
        minX,
        maxX,
        minY,
        maxY,
        now,
        disableAmbient,
        currentPlayerMold,
        currentRivalMold
      );

      // Collect owned hexes of both colonies for structures and spore emitters
      const colonyHexList: HexTile[] = [];
      for (const hex of currentHexes.values()) {
        if (hex.owner !== null) colonyHexList.push(hex);
      }

      // Pass 4: 3D District structures for both colonies
      for (const hex of colonyHexList) {
        if (!hex.district || hex.owner === null) continue;
        const pos = axialToPixel(hex.q, hex.r, size);
        if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;
        const ownerMold =
          hex.owner === 'player' ? currentPlayerMold : currentRivalMold;
        drawDistrictStructure(
          ctx,
          hex.district,
          pos.x,
          pos.y,
          size,
          hex.owner,
          ownerMold,
          hex,
          now,
          disableAmbient,
          isStrategicView
        );
      }

      // Pass 4b: Both Capitals' 3D dome clusters in the owner's active mold colour
      const playerCapital = currentHexes.get(
        hexKey(currentPlayerCap.q, currentPlayerCap.r)
      );
      if (playerCapital && playerCapital.owner !== null) {
        const capPos = axialToPixel(
          currentPlayerCap.q,
          currentPlayerCap.r,
          size
        );
        if (
          capPos.x >= minX &&
          capPos.x <= maxX &&
          capPos.y >= minY &&
          capPos.y <= maxY
        ) {
          const capMold =
            playerCapital.owner === 'player'
              ? currentPlayerMold
              : currentRivalMold;
          drawCapitalDome(
            ctx,
            capPos.x,
            capPos.y,
            size,
            now,
            disableAmbient,
            playerCapital.owner,
            capMold,
            isStrategicView
          );
        }
      }

      const rivalCapital = currentHexes.get(
        hexKey(currentRivalCap.q, currentRivalCap.r)
      );
      if (rivalCapital && rivalCapital.owner !== null) {
        const rCapPos = axialToPixel(
          currentRivalCap.q,
          currentRivalCap.r,
          size
        );
        if (
          rCapPos.x >= minX &&
          rCapPos.x <= maxX &&
          rCapPos.y >= minY &&
          rCapPos.y <= maxY
        ) {
          const capMold =
            rivalCapital.owner === 'player'
              ? currentPlayerMold
              : currentRivalMold;
          drawCapitalDome(
            ctx,
            rCapPos.x,
            rCapPos.y,
            size,
            now,
            disableAmbient,
            rivalCapital.owner,
            capMold,
            isStrategicView
          );
        }
      }

      // Pass 4c: 1-second light pulse spreading from Capital across territory on evolution
      drawEvolutionPulses(
        ctx,
        currentHexes,
        evolutionPulsesRef.current,
        currentPlayerCap,
        currentRivalCap,
        minX,
        maxX,
        minY,
        maxY,
        now,
        prefersReducedMotion,
        currentPlayerMold,
        currentRivalMold
      );

      // Pass 4d: Ferment bubbles rising from Capitals
      drawFermentBubbles(
        ctx,
        currentHexes,
        effectivePlayerTraits,
        currentRivalTraits,
        currentPlayerCap,
        currentRivalCap,
        fermentBurstsRef.current,
        minX,
        maxX,
        minY,
        maxY,
        now,
        disableAmbient
      );

      // Pass 5: Wet glossy dark-green slime Nests
      const nestKeySet = new Set<string>();
      for (const nest of currentNests) {
        nestKeySet.add(nest.key);
        const pos = axialToPixel(nest.q, nest.r, size);
        if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;
        drawSlimeNest(ctx, nest, pos.x, pos.y, size, now, disableAmbient);
      }

      // Pass 5b: Crawling glossy yellow-green Swarms (with 300ms move animation)
      const activeMoves = moveAnimsRef.current;
      for (const swarm of currentSwarms) {
        let sx: number;
        let sy: number;
        const moveAnim = activeMoves.get(swarm.id);

        if (moveAnim && !prefersReducedMotion) {
          const t = Math.min(
            1,
            Math.max(0, (now - moveAnim.startTime) / CONFIG.swarmMoveAnimMs)
          );
          const eased = 1 - Math.pow(1 - t, 3);
          sx = moveAnim.fromX + (moveAnim.toX - moveAnim.fromX) * eased;
          sy = moveAnim.fromY + (moveAnim.toY - moveAnim.fromY) * eased;
          if (t >= 1) activeMoves.delete(swarm.id);
        } else {
          const pos = axialToPixel(swarm.q, swarm.r, size);
          sx = pos.x;
          sy = pos.y;
          if (moveAnim) activeMoves.delete(swarm.id);
        }

        if (sx < minX || sx > maxX || sy < minY || sy > maxY) continue;

        const hasNestUnderneath =
          nestKeySet.has(swarm.key) && !activeMoves.has(swarm.id);
        drawCrawlingSwarm(
          ctx,
          swarm,
          sx,
          sy,
          size,
          now,
          disableAmbient,
          hasNestUnderneath
        );
      }

      // Pass 5c: Yeast cells drawn on top of their hexes (with Dimorphic & Killer visuals)
      for (const cell of currentYeastCells) {
        const pos = axialToPixel(cell.q, cell.r, size);
        if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;
        const ownerMold =
          cell.owner === 'player' ? currentPlayerMold : currentRivalMold;
        const ownerTraits =
          cell.owner === 'player' ? effectivePlayerTraits : currentRivalTraits;
        drawYeastCell(
          ctx,
          cell,
          pos.x,
          pos.y,
          size,
          ownerMold,
          now,
          disableAmbient,
          ownerTraits,
          isYeastBlocked(currentYeastCells, cell)
        );
      }

      // Pass 6: Slow drifting spore particles + Airborne Conidia powder clouds (skipped when Reduce effects is on)
      if (!currentReduceEffects) {
        updateAndDrawSporeParticles(
          ctx,
          sporeParticlesRef.current,
          colonyHexList,
          minX,
          maxX,
          minY,
          maxY,
          dtSec,
          now,
          disableAmbient,
          currentPlayerMold,
          currentRivalMold,
          currentPlayerTraits,
          currentRivalTraits,
          currentYeastCells,
          currentPlayerEnzymes,
          currentRivalEnzymes
        );
        updateAndDrawConidiaClouds(
          ctx,
          conidiaCloudsRef.current,
          currentHexes,
          currentPlayerTraits,
          currentRivalTraits,
          minX,
          maxX,
          minY,
          maxY,
          dtSec,
          now,
          disableAmbient,
          currentPlayerMold,
          currentRivalMold
        );
      }

      // Pass 7a: Claimable hexes — 30% dark hex border + crisp mold-tinted inset highlight (no harsh white box)
      if (currentClaimable.size > 0) {
        const brighter = propsRef.current.brighterClaimablePulse;
        const pulse = disableAmbient
          ? brighter
            ? 0.82
            : 0.55
          : 0.5 +
            0.5 *
              Math.sin(
                now * CONFIG.pulseSpeedRadPerMs * (brighter ? 1.45 : 1)
              );
        const playerColor = CONFIG.molds[currentPlayerMold].color;
        const gridLineW = Math.max(1.0, 1.15 / cam.scale);

        ctx.save();
        ctx.lineJoin = 'round';

        const insetRadius = size * 0.89;
        for (const key of currentClaimable) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

          // 30% dark hex grid emphasis on actionable hexes
          traceHexPath(ctx, pos.x, pos.y, size);
          ctx.strokeStyle = 'rgba(18, 12, 8, 0.30)';
          ctx.lineWidth = gridLineW;
          ctx.stroke();

          // Crisp subtle mold-tinted inset ring (brighter pulse during tutorial tip 3)
          traceHexPath(ctx, pos.x, pos.y, insetRadius);
          if (brighter) {
            ctx.save();
            ctx.globalAlpha = 0.16 + 0.16 * pulse;
            ctx.fillStyle = playerColor;
            ctx.fill();
            ctx.restore();
          }
          ctx.save();
          ctx.globalAlpha = brighter ? 0.68 + 0.32 * pulse : 0.28 + 0.32 * pulse;
          ctx.strokeStyle = playerColor;
          ctx.lineWidth = brighter
            ? Math.max(2.0, 3.0 / cam.scale)
            : Math.max(1.2, 1.8 / cam.scale);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      // Pass 7b: Conquerable enemy hexes — 30% dark border + crisp dashed mold-colour inset
      if (currentConquerable.size > 0) {
        const pulse = disableAmbient
          ? 0.7
          : 0.5 + 0.5 * Math.sin(now * CONFIG.pulseSpeedRadPerMs + 1.2);
        const alpha = 0.5 + 0.42 * pulse;

        ctx.save();
        ctx.lineJoin = 'round';
        const insetRadius = size * 0.86;
        const gridLineW = Math.max(1.0, 1.15 / cam.scale);

        for (const key of currentConquerable) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

          traceHexPath(ctx, pos.x, pos.y, size);
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = 'rgba(18, 12, 8, 0.30)';
          ctx.lineWidth = gridLineW;
          ctx.stroke();

          traceHexPath(ctx, pos.x, pos.y, insetRadius);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = CONFIG.molds[currentPlayerMold].textColor;
          ctx.lineWidth = Math.max(1.6, 2.3 / cam.scale);
          ctx.setLineDash([6, 4]);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pass 7b1: Settling hexes — thin dashed ring in conqueror's mold color a little inside the hex edge
      if (currentSettlingKeys && currentSettlingKeys.size > 0) {
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const settlingRadius = size * 0.77;
        const haloW = Math.max(2.2, 2.8 / cam.scale);
        const ringW = Math.max(1.2, 1.6 / cam.scale);

        for (const key of currentSettlingKeys) {
          const hex = currentHexes.get(key);
          if (!hex || hex.owner === null) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }
          const moldId =
            hex.owner === 'player' ? currentPlayerMold : currentRivalMold;
          const ringColor = CONFIG.molds[moldId].color;

          traceHexPath(ctx, pos.x, pos.y, settlingRadius);
          ctx.setLineDash([4, 4]);
          ctx.globalAlpha = 0.55;
          ctx.strokeStyle = 'rgba(11, 13, 18, 0.9)';
          ctx.lineWidth = haloW;
          ctx.stroke();

          ctx.globalAlpha = 0.92;
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = ringW;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pass 7b1b: Damaged Cladosporium hexes — crisp jagged fracture crack across the hex
      if (currentDamagedKeys && currentDamagedKeys.size > 0) {
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const darkW = Math.max(2.6, 3.4 / cam.scale);
        const glowW = Math.max(1.2, 1.6 / cam.scale);

        for (const key of currentDamagedKeys) {
          const hex = currentHexes.get(key);
          if (!hex || hex.owner === null) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

          // Subtle cracked tint inside hex
          traceHexPath(ctx, pos.x, pos.y, size * 0.9);
          ctx.fillStyle = 'rgba(249, 115, 22, 0.14)';
          ctx.fill();

          // Jagged fracture line across the hex
          ctx.beginPath();
          ctx.moveTo(pos.x - size * 0.44, pos.y - size * 0.34);
          ctx.lineTo(pos.x - size * 0.12, pos.y - size * 0.08);
          ctx.lineTo(pos.x - size * 0.22, pos.y + size * 0.08);
          ctx.lineTo(pos.x + size * 0.14, pos.y + size * 0.12);
          ctx.lineTo(pos.x + size * 0.42, pos.y + size * 0.36);
          ctx.moveTo(pos.x - size * 0.12, pos.y - size * 0.08);
          ctx.lineTo(pos.x + size * 0.18, pos.y - size * 0.28);

          ctx.strokeStyle = 'rgba(11, 13, 18, 0.88)';
          ctx.lineWidth = darkW;
          ctx.stroke();

          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = glowW;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pass 7b1c: Worn hexes (n >= 1) — subtle semi-transparent hairline cracks, more for higher n
      if (currentWornLevels && currentWornLevels.size > 0) {
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const crackDarkW = Math.max(1.0, 1.35 / cam.scale);
        const crackLightW = Math.max(0.55, 0.7 / cam.scale);

        for (const [key, wornN] of currentWornLevels.entries()) {
          if (wornN < 1) continue;
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

          const crackCount = Math.min(6, wornN * 2);
          const seedAngle =
            (((hex.q * 73856093) ^ (hex.r * 19349663)) & 0xff) * (Math.PI / 128);
          const darkAlpha = Math.min(0.52, 0.28 + wornN * 0.08);
          const lightAlpha = Math.min(0.24, 0.1 + wornN * 0.04);

          ctx.beginPath();
          for (let i = 0; i < crackCount; i++) {
            const ang = seedAngle + (i * Math.PI * 2) / crackCount + (i % 2 === 0 ? 0.18 : -0.14);
            const rStart = size * (0.12 + ((i * 37) % 10) * 0.015);
            const rMid = size * (0.42 + ((i * 53) % 10) * 0.014);
            const rEnd = size * (0.68 + ((i * 29) % 10) * 0.012);
            const bend = (i % 2 === 0 ? 1 : -1) * 0.22;

            const x0 = pos.x + Math.cos(ang) * rStart;
            const y0 = pos.y + Math.sin(ang) * rStart;
            const x1 = pos.x + Math.cos(ang + bend) * rMid;
            const y1 = pos.y + Math.sin(ang + bend) * rMid;
            const x2 = pos.x + Math.cos(ang - bend * 0.5) * rEnd;
            const y2 = pos.y + Math.sin(ang - bend * 0.5) * rEnd;

            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.lineTo(x2, y2);
          }

          ctx.strokeStyle = `rgba(15, 10, 6, ${darkAlpha.toFixed(2)})`;
          ctx.lineWidth = crackDarkW;
          ctx.stroke();

          ctx.strokeStyle = `rgba(248, 232, 200, ${lightAlpha.toFixed(2)})`;
          ctx.lineWidth = crackLightW;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pass 7b1d: Small lock icon on locked unowned food hexes (Butter, Jam, Salt needing an enzyme)
      if (currentLockedFoodKeys && currentLockedFoodKeys.size > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const badgeR = size * 0.23;
        const bodyW = size * 0.24;
        const bodyH = size * 0.18;
        const shackleR = size * 0.085;
        for (const key of currentLockedFoodKeys) {
          const hex = currentHexes.get(key);
          if (!hex || hex.owner !== null) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }
          const cx = pos.x;
          const cy = pos.y + size * 0.04;

          // Subtle dark circular badge so the lock stays crisp over light Butter / Salt / Jam
          ctx.beginPath();
          ctx.arc(cx, cy - size * 0.02, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(11, 13, 18, 0.56)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.24)';
          ctx.lineWidth = Math.max(0.9, 1.1 / cam.scale);
          ctx.stroke();

          // Lock shackle
          ctx.beginPath();
          ctx.arc(cx, cy - bodyH * 0.48, shackleR, Math.PI, 0, false);
          ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
          ctx.lineWidth = Math.max(1.25, size * 0.055);
          ctx.stroke();

          // Lock body
          const bx = cx - bodyW / 2;
          const by = cy - bodyH * 0.42;
          const cr = size * 0.04;
          ctx.beginPath();
          ctx.moveTo(bx + cr, by);
          ctx.lineTo(bx + bodyW - cr, by);
          ctx.quadraticCurveTo(bx + bodyW, by, bx + bodyW, by + cr);
          ctx.lineTo(bx + bodyW, by + bodyH - cr);
          ctx.quadraticCurveTo(bx + bodyW, by + bodyH, bx + bodyW - cr, by + bodyH);
          ctx.lineTo(bx + cr, by + bodyH);
          ctx.quadraticCurveTo(bx, by + bodyH, bx, by + bodyH - cr);
          ctx.lineTo(bx, by + cr);
          ctx.quadraticCurveTo(bx, by, bx + cr, by);
          ctx.closePath();
          ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
          ctx.fill();

          // Tiny keyhole dot
          ctx.beginPath();
          ctx.arc(cx, by + bodyH * 0.5, size * 0.028, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fill();
        }
        ctx.restore();
      }

      // Pass 7b2: Soft amber highlight on distance-2 hexes that add Attacker Pressure
      if (currentPressureHighlights && currentPressureHighlights.size > 0) {
        const pulse = disableAmbient
          ? 0.72
          : 0.58 + 0.42 * Math.sin(now * CONFIG.pulseSpeedRadPerMs * 0.9);
        ctx.save();
        ctx.lineJoin = 'round';
        const insetRadius = size * 0.87;
        for (const key of currentPressureHighlights) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }
          traceHexPath(ctx, pos.x, pos.y, insetRadius);
          ctx.fillStyle = `rgba(251, 191, 36, ${(0.1 + 0.08 * pulse).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(252, 211, 77, ${(0.48 + 0.28 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.4, 2.0 / cam.scale);
          ctx.setLineDash([4, 4]);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pass 7c: Valid border hexes when player is in Spread Yeast mode — pulsing Leech cream or Dry frost-blue outline
      if (currentSpreadYeastKeys && currentSpreadYeastKeys.size > 0) {
        const isDryMode = currentSpreadYeastStrain === 'dry';
        const pulse = disableAmbient
          ? 0.85
          : 0.65 + 0.35 * Math.sin(now * CONFIG.pulseSpeedRadPerMs * 1.3);

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const insetRadius = size * 0.88;
        for (const key of currentSpreadYeastKeys) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

          traceHexPath(ctx, pos.x, pos.y, insetRadius);
          ctx.fillStyle = isDryMode
            ? `rgba(186, 230, 253, ${(0.14 + 0.1 * pulse).toFixed(3)})`
            : `rgba(243, 226, 179, ${(0.12 + 0.1 * pulse).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = 'rgba(11, 13, 18, 0.78)';
          ctx.lineWidth = Math.max(3.2, 4.2 / cam.scale);
          ctx.stroke();
          ctx.strokeStyle = isDryMode ? CONFIG.colors.yeastDryFill : CONFIG.colors.yeastFill;
          ctx.globalAlpha = 0.82 + 0.18 * pulse;
          ctx.lineWidth = Math.max(1.8, 2.5 / cam.scale);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      // Pass 7d: Yeast 2.0 effects — Leech hatch + "½" + 1-3 red dots, and Dry frost rim + 1-3 sky-blue dots
      if (currentYeastCells.length > 0) {
        ctx.save();
        ctx.font = `800 ${Math.round(size * 0.26)}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const hatchSpacing = Math.max(6, size * 0.22);

        for (const hex of colonyHexList) {
          if (hex.owner === null) continue;
          const enemyTraits =
            hex.owner === 'player' ? currentRivalTraits : effectivePlayerTraits;
          const leechStacks = getEnemyLeechStackCount(
            currentYeastCells,
            hex.owner,
            hex,
            enemyTraits
          );
          const dryStacks = getEnemyDryStackCount(
            currentYeastCells,
            hex.owner,
            hex,
            enemyTraits
          );
          if (leechStacks === 0 && dryStacks === 0) continue;

          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

          if (leechStacks > 0) {
            // Thin diagonal red hatch clipped to the affected hex
            ctx.save();
            traceHexPath(ctx, pos.x, pos.y, size * 0.96);
            ctx.clip();
            ctx.fillStyle = 'rgba(239, 68, 68, 0.09)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.42)';
            ctx.lineWidth = Math.max(0.9, 1.15 / cam.scale);
            ctx.beginPath();
            for (let d = -size * 1.8; d <= size * 1.8; d += hatchSpacing) {
              ctx.moveTo(pos.x + d - size, pos.y - size);
              ctx.lineTo(pos.x + d + size, pos.y + size);
            }
            ctx.stroke();
            ctx.restore();

            // Crisp "½" badge on each leeched hex
            const bx = pos.x + size * 0.42;
            const by = pos.y - size * 0.42;
            const br = size * 0.21;

            ctx.fillStyle = 'rgba(14, 12, 16, 0.92)';
            ctx.strokeStyle = CONFIG.colors.yeastLeechRing;
            ctx.lineWidth = Math.max(1.1, 1.4 / cam.scale);
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#fca5a5';
            ctx.fillText('½', bx, by + 0.5);
          }

          if (dryStacks > 0) {
            // Cracked dry fissures + frost rim indicating Moisture drain
            ctx.save();
            traceHexPath(ctx, pos.x, pos.y, size * 0.92);
            ctx.fillStyle = 'rgba(224, 242, 254, 0.1)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.62)';
            ctx.lineWidth = Math.max(1.1, 1.4 / cam.scale);
            ctx.stroke();

            // Desiccated crack network inside the drained hex
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
            ctx.lineWidth = Math.max(1.0, 1.35 / cam.scale);
            ctx.beginPath();
            ctx.moveTo(pos.x - size * 0.42, pos.y - size * 0.14);
            ctx.lineTo(pos.x - size * 0.08, pos.y + size * 0.02);
            ctx.lineTo(pos.x + size * 0.26, pos.y - size * 0.22);
            ctx.moveTo(pos.x - size * 0.08, pos.y + size * 0.02);
            ctx.lineTo(pos.x + size * 0.18, pos.y + size * 0.36);
            ctx.moveTo(pos.x + size * 0.05, pos.y - size * 0.08);
            ctx.lineTo(pos.x + size * 0.42, pos.y + size * 0.1);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
            ctx.lineWidth = Math.max(0.65, 0.85 / cam.scale);
            ctx.stroke();
            ctx.restore();
          }

          // 1-4 small stacking dots on the affected hex (red = Leech, sky-blue = Dry)
          const dotR = Math.max(2.6, size * 0.074);
          const dotStep = dotR * 2.35;
          if (leechStacks > 0) {
            const startX = pos.x - size * 0.46;
            const dotY = pos.y - size * 0.44;
            for (let i = 0; i < leechStacks; i++) {
              const dx = startX + i * dotStep;
              ctx.fillStyle = 'rgba(11, 13, 18, 0.9)';
              ctx.beginPath();
              ctx.arc(dx, dotY, dotR + 1.1, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#f87171';
              ctx.beginPath();
              ctx.arc(dx, dotY, dotR, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          if (dryStacks > 0) {
            const startX = pos.x - size * 0.46;
            const dotY = leechStacks > 0 ? pos.y - size * 0.24 : pos.y - size * 0.44;
            for (let i = 0; i < dryStacks; i++) {
              const dx = startX + i * dotStep;
              ctx.fillStyle = 'rgba(11, 13, 18, 0.9)';
              ctx.beginPath();
              ctx.arc(dx, dotY, dotR + 1.1, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#38bdf8';
              ctx.beginPath();
              ctx.arc(dx, dotY, dotR, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.restore();
      }

      // Pass 7d2: Live Evolution Trait Map Preview overlay
      const currentPreviewHighlights = propsRef.current.previewHighlightKeys;
      const currentPreviewDeltas = propsRef.current.previewSupportDeltas;
      if (
        currentPreviewTrait &&
        ((currentPreviewHighlights && currentPreviewHighlights.size > 0) ||
          (currentPreviewDeltas && currentPreviewDeltas.size > 0))
      ) {
        const pathColor = TRAIT_PATHS[CONFIG.traits[currentPreviewTrait].path].color;
        const pulse = disableAmbient
          ? 0.8
          : 0.58 + 0.42 * Math.sin(now * 0.0055);
        ctx.save();
        ctx.lineJoin = 'round';
        if (currentPreviewHighlights) {
          for (const key of currentPreviewHighlights) {
            const hex = currentHexes.get(key);
            if (!hex) continue;
            const pos = axialToPixel(hex.q, hex.r, size);
            if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
              continue;
            }
            traceHexPath(ctx, pos.x, pos.y, size * 0.9);
            ctx.fillStyle = pathColor;
            ctx.globalAlpha = 0.14 + 0.12 * pulse;
            ctx.fill();
            ctx.globalAlpha = 0.72 + 0.24 * pulse;
            ctx.strokeStyle = pathColor;
            ctx.lineWidth = Math.max(1.8, 2.5 / cam.scale);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
        if (currentPreviewDeltas && currentPreviewDeltas.size > 0) {
          const fontSize = Math.max(10, Math.round(size * 0.25));
          ctx.font = `800 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const [key, delta] of currentPreviewDeltas.entries()) {
            const hex = currentHexes.get(key);
            if (!hex || delta <= 0) continue;
            const pos = axialToPixel(hex.q, hex.r, size);
            if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
              continue;
            }
            const label = `+${delta} sup`;
            const w = ctx.measureText(label).width + 10;
            const h = Math.max(15, size * 0.34);
            const cx = pos.x;
            const cy = pos.y - size * 0.35;
            ctx.fillStyle = 'rgba(6, 78, 59, 0.96)';
            ctx.strokeStyle = pathColor;
            ctx.lineWidth = Math.max(1.2, 1.6 / cam.scale);
            ctx.beginPath();
            ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h * 0.4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ecfdf5';
            ctx.fillText(label, cx, cy + 0.5);
          }
        }
        ctx.restore();
      }

      // Pass 7e: Conquest support badge ("2/3") on every enemy hex touching player's colony
      if (currentConquestBadges && currentConquestBadges.size > 0 && !currentIsGameOver) {
        ctx.save();
        const fontSize = Math.max(10, Math.round(size * 0.25));
        ctx.font = `800 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (const [key, badge] of currentConquestBadges.entries()) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

          const label = `${badge.support}/${badge.needed}`;
          const textW = ctx.measureText(label).width;
          const padX = Math.max(4, size * 0.12);
          const pillW = Math.max(size * 0.56, textW + padX * 2);
          const pillH = Math.max(14, size * 0.34);
          const pillR = pillH * 0.46;
          const cx = pos.x;
          const cy = pos.y + size * 0.48;
          const left = cx - pillW * 0.5;
          const top = cy - pillH * 0.5;

          ctx.fillStyle = badge.conquerable
            ? 'rgba(6, 95, 70, 0.95)'
            : 'rgba(13, 18, 29, 0.9)';
          ctx.strokeStyle = badge.conquerable
            ? '#34d399'
            : 'rgba(203, 213, 225, 0.45)';
          ctx.lineWidth = Math.max(1.1, 1.4 / cam.scale);

          ctx.beginPath();
          ctx.moveTo(left + pillR, top);
          ctx.lineTo(left + pillW - pillR, top);
          ctx.quadraticCurveTo(left + pillW, top, left + pillW, top + pillR);
          ctx.lineTo(left + pillW, top + pillH - pillR);
          ctx.quadraticCurveTo(left + pillW, top + pillH, left + pillW - pillR, top + pillH);
          ctx.lineTo(left + pillR, top + pillH);
          ctx.quadraticCurveTo(left, top + pillH, left, top + pillH - pillR);
          ctx.lineTo(left, top + pillR);
          ctx.quadraticCurveTo(left, top, left + pillR, top);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = badge.conquerable ? '#ecfdf5' : '#e2e8f0';
          ctx.fillText(label, cx, cy + 0.5);
        }
        ctx.restore();
      }

      // Pass 8a: Hover cue on desktop pointer — crisp glow on claimable/conquerable hexes
      const hoveredKey = hoveredKeyRef.current;
      if (hoveredKey && hoveredKey !== currentSelected) {
        const hoveredHex = currentHexes.get(hoveredKey);
        if (hoveredHex) {
          const pos = axialToPixel(hoveredHex.q, hoveredHex.r, size);
          const isClaimableHover = currentClaimable.has(hoveredKey);
          const isConquerableHover = currentConquerable.has(hoveredKey);
          if (isClaimableHover || isConquerableHover) {
            const hoverColor = isClaimableHover
              ? CONFIG.molds[currentPlayerMold].color
              : CONFIG.molds[currentPlayerMold].textColor;
            ctx.save();
            ctx.lineJoin = 'round';
            traceHexPath(ctx, pos.x, pos.y, size * 0.93);
            ctx.fillStyle = hoverColor;
            ctx.globalAlpha = 0.22;
            ctx.fill();
            ctx.globalAlpha = 0.95;
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = Math.max(2.0, 2.8 / cam.scale);
            ctx.stroke();
            ctx.restore();
          } else {
            traceHexPath(ctx, pos.x, pos.y, size);
            ctx.strokeStyle = 'rgba(18, 12, 8, 0.24)';
            ctx.lineWidth = Math.max(1.1, 1.4 / cam.scale);
            ctx.stroke();
          }
        }
      }

      // Pass 8a2: Pulsing golden glow on active tutorial target hex(es)
      const currentTutHighlights = propsRef.current.tutorialHighlightKeys;
      if (currentTutHighlights && currentTutHighlights.size > 0) {
        const tutPulse = disableAmbient
          ? 0.85
          : 0.55 + 0.45 * Math.sin(now * 0.0065);
        ctx.save();
        ctx.lineJoin = 'round';
        for (const key of currentTutHighlights) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }
          traceHexPath(ctx, pos.x, pos.y, size * 0.92);
          ctx.fillStyle = '#fef08a';
          ctx.globalAlpha = 0.14 + 0.18 * tutPulse;
          ctx.fill();

          ctx.globalAlpha = 0.8 + 0.2 * tutPulse;
          ctx.strokeStyle = '#0b0d12';
          ctx.lineWidth = Math.max(4.0, 5.2 / cam.scale);
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = Math.max(2.4, 3.2 / cam.scale);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pass 8b: Selected hex — 30% dark outer hex border + crisp luminous inner highlight
      if (currentSelected) {
        const selectedHex = currentHexes.get(currentSelected);
        if (selectedHex) {
          const pos = axialToPixel(selectedHex.q, selectedHex.r, size);
          ctx.save();
          ctx.lineJoin = 'round';

          // 30% dark outer grid line on the selected hex
          traceHexPath(ctx, pos.x, pos.y, size);
          ctx.strokeStyle = 'rgba(18, 12, 8, 0.30)';
          ctx.lineWidth = Math.max(1.2, 1.5 / cam.scale);
          ctx.stroke();

          // Crisp high-contrast inner selection ring
          const selRadius = size * 0.92;
          traceHexPath(ctx, pos.x, pos.y, selRadius);
          ctx.strokeStyle = 'rgba(11, 13, 18, 0.78)';
          ctx.lineWidth = Math.max(2.8, 4.0 / cam.scale);
          ctx.stroke();

          ctx.strokeStyle = '#f8f4e8';
          ctx.lineWidth = Math.max(1.5, 2.2 / cam.scale);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Pass 8c: Short highlight pulse when a Rival Alert banner is tapped
      const activeAlertPulse = alertPulseAnimRef.current;
      if (activeAlertPulse) {
        const PULSE_DURATION_MS = 1400;
        const elapsed = now - activeAlertPulse.startTime;
        if (elapsed >= PULSE_DURATION_MS) {
          alertPulseAnimRef.current = null;
        } else {
          const hex = currentHexes.get(activeAlertPulse.key);
          if (hex) {
            const pos = axialToPixel(hex.q, hex.r, size);
            const t = Math.max(0, Math.min(1, elapsed / PULSE_DURATION_MS));
            const fade = 1 - t;
            const ringScale = 0.85 + t * 0.95;

            ctx.save();
            ctx.lineJoin = 'round';
            // Expanding outer ring
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, size * ringScale, 0, Math.PI * 2);
            ctx.globalAlpha = fade * 0.85;
            ctx.strokeStyle = activeAlertPulse.color;
            ctx.lineWidth = Math.max(2.6, 3.6 / cam.scale);
            ctx.stroke();

            // Crisp pulsing hex outline
            const pulseAlpha = prefersReducedMotion
              ? fade * 0.8
              : fade * (0.55 + 0.45 * Math.sin(elapsed * 0.018));
            traceHexPath(ctx, pos.x, pos.y, size * 0.95);
            ctx.globalAlpha = pulseAlpha * 0.3;
            ctx.fillStyle = activeAlertPulse.color;
            ctx.fill();
            ctx.globalAlpha = pulseAlpha;
            ctx.strokeStyle = activeAlertPulse.color;
            ctx.lineWidth = Math.max(2.4, 3.2 / cam.scale);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Pass 8d: Joyful sparkle burst on hex when a tutorial step completes
      const activeHappy = happyBurstAnimRef.current;
      if (activeHappy) {
        const BURST_MS = 780;
        const elapsed = now - activeHappy.startTime;
        if (elapsed >= BURST_MS) {
          happyBurstAnimRef.current = null;
        } else {
          const hex = currentHexes.get(activeHappy.key);
          if (hex) {
            const pos = axialToPixel(hex.q, hex.r, size);
            const t = Math.max(0, Math.min(1, elapsed / BURST_MS));
            const eased = 1 - Math.pow(1 - t, 3);
            const fade = 1 - t;
            ctx.save();
            // Expanding golden celebration ring
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, size * (0.65 + eased * 1.1), 0, Math.PI * 2);
            ctx.globalAlpha = fade * 0.9;
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = Math.max(2.5, 3.4 / cam.scale);
            ctx.stroke();

            // 8 outward burst particles
            for (let i = 0; i < 8; i++) {
              const ang = (Math.PI * 2 * i) / 8 + 0.25;
              const dist = size * (0.45 + eased * 1.15);
              const px = pos.x + Math.cos(ang) * dist;
              const py = pos.y + Math.sin(ang) * dist;
              ctx.beginPath();
              ctx.arc(px, py, Math.max(2.4, (4.2 * (1 - t * 0.5)) / cam.scale), 0, Math.PI * 2);
              ctx.fillStyle = i % 2 === 0 ? '#fef08a' : activeHappy.color;
              ctx.globalAlpha = fade * 0.95;
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }

      ctx.restore();

      // --- Screen-Space Dark Vignette framing the viewport (cached offscreen; rebuilt only on resize) ---
      if (
        vignetteCanvasRef.current &&
        vignetteCanvasRef.current.width > 0 &&
        vignetteCanvasRef.current.height > 0
      ) {
        ctx.drawImage(vignetteCanvasRef.current, 0, 0, width, height);
      }

      // Schedule next frame only when needed:
      // - full refresh rate while dragging/pinching or running a timed animation
      // - max 20 fps for ambient effects during active play
      // - completely stopped when tab is hidden, game is over, or Reduce effects is on
      const hasActiveTimedAnim =
        panAnimRef.current !== null ||
        transitions.size > 0 ||
        moveAnimsRef.current.size > 0 ||
        flashAnimsRef.current.length > 0 ||
        evolutionPulsesRef.current.length > 0 ||
        alertPulseAnimRef.current !== null ||
        happyBurstAnimRef.current !== null ||
        (currentTutHighlights !== undefined && currentTutHighlights.size > 0) ||
        pointersRef.current.size > 0;

      if (hasActiveTimedAnim) {
        scheduleImmediateFrame();
      } else if (!currentIsGameOver && !disableAmbient) {
        scheduleAmbientFrame();
      }
      } catch {
        // Recover cleanly from transient canvas/GPU errors without killing the render loop
        try {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        } catch {
          // Ignore if context is currently lost
        }
        scheduleAmbientFrame();
      }
    }

    updateCanvasSize();
    const resizeObserver = new ResizeObserver(updateCanvasSize);
    resizeObserver.observe(canvas);
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    canvas.addEventListener('contextlost', handleContextLost);
    canvas.addEventListener('contextrestored', handleContextRestored);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isDestroyed = true;
      requestRenderRef.current = null;
      cancelScheduled();
      resizeObserver.disconnect();
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('contextlost', handleContextLost);
      canvas.removeEventListener('contextrestored', handleContextRestored);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseCanvas(moldCanvasRef.current);
      moldCanvasRef.current = null;
      releaseCanvas(vignetteCanvasRef.current);
      vignetteCanvasRef.current = null;
    };
  }, []);

  const getPinchMetrics = (pointers: Map<number, PointerPoint>) => {
    const pts = Array.from(pointers.values());
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy),
      midX: (pts[0].x + pts[1].x) / 2,
      midY: (pts[0].y + pts[1].y) / 2,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const pointers = pointersRef.current;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      gestureRef.current.totalDragDist = 0;
      gestureRef.current.hadPinch = false;
    } else if (pointers.size === 2) {
      panAnimRef.current = null;
      const pinch = getPinchMetrics(pointers);
      gestureRef.current.hadPinch = true;
      gestureRef.current.prevPinchDist = Math.max(1, pinch.dist);
      gestureRef.current.prevPinchMidX = pinch.midX;
      gestureRef.current.prevPinchMidY = pinch.midY;
    }
    requestRenderRef.current?.();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pointers = pointersRef.current;
    const prev = pointers.get(e.pointerId);

    if (!prev) {
      if (e.pointerType === 'mouse') {
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const cam = cameraRef.current;
        const { width, height } = viewportRef.current;
        const wx = (sx - width / 2) / cam.scale + cam.x;
        const wy = (sy - height / 2) / cam.scale + cam.y;
        const axial = pixelToAxial(wx, wy, CONFIG.hexSize);
        const key = hexKey(axial.q, axial.r);
        const nextHover = propsRef.current.hexes.has(key) ? key : null;
        const isInteractiveHover =
          nextHover !== null &&
          (propsRef.current.claimableKeys.has(nextHover) ||
            propsRef.current.conquerableKeys.has(nextHover) ||
            Boolean(propsRef.current.spreadYeastKeys?.has(nextHover)) ||
            Boolean(propsRef.current.tutorialHighlightKeys?.has(nextHover)));
        canvas.style.cursor = isInteractiveHover ? 'pointer' : '';
        if (nextHover !== hoveredKeyRef.current) {
          hoveredKeyRef.current = nextHover;
          requestRenderRef.current?.();
        }
        propsRef.current.onHoverHex?.(
          nextHover ? { key: nextHover, screenX: e.clientX, screenY: e.clientY } : null
        );
      }
      return;
    }

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const cam = cameraRef.current;

    if (pointers.size === 1) {
      gestureRef.current.totalDragDist += Math.hypot(dx, dy);
      if (
        gestureRef.current.totalDragDist > 3 ||
        gestureRef.current.hadPinch
      ) {
        propsRef.current.onHoverHex?.(null);
        panAnimRef.current = null;
        cam.x -= dx / cam.scale;
        cam.y -= dy / cam.scale;
        clampCamera(cam);
        requestRenderRef.current?.();
      }
    } else if (pointers.size >= 2) {
      panAnimRef.current = null;
      const pinch = getPinchMetrics(pointers);
      const rect = canvas.getBoundingClientRect();
      const { width, height } = viewportRef.current;

      const prevMidSx = gestureRef.current.prevPinchMidX - rect.left;
      const prevMidSy = gestureRef.current.prevPinchMidY - rect.top;
      const newMidSx = pinch.midX - rect.left;
      const newMidSy = pinch.midY - rect.top;

      const worldAnchorX = (prevMidSx - width / 2) / cam.scale + cam.x;
      const worldAnchorY = (prevMidSy - height / 2) / cam.scale + cam.y;

      const ratio =
        Math.max(1, pinch.dist) / Math.max(1, gestureRef.current.prevPinchDist);
      cam.scale *= ratio;
      clampCamera(cam);

      cam.x = worldAnchorX - (newMidSx - width / 2) / cam.scale;
      cam.y = worldAnchorY - (newMidSy - height / 2) / cam.scale;
      clampCamera(cam);

      gestureRef.current.prevPinchDist = Math.max(1, pinch.dist);
      gestureRef.current.prevPinchMidX = pinch.midX;
      gestureRef.current.prevPinchMidY = pinch.midY;
      requestRenderRef.current?.();
    }
  };

  const handlePointerEnd = (
    e: React.PointerEvent<HTMLCanvasElement>,
    cancelled: boolean
  ) => {
    const canvas = canvasRef.current;
    const pointers = pointersRef.current;
    if (!pointers.has(e.pointerId)) return;

    pointers.delete(e.pointerId);

    if (
      !cancelled &&
      pointers.size === 0 &&
      !gestureRef.current.hadPinch &&
      gestureRef.current.totalDragDist < CONFIG.tapMoveThresholdPx &&
      canvas
    ) {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      const cam = cameraRef.current;
      const { width, height } = viewportRef.current;

      const wx = (sx - width / 2) / cam.scale + cam.x;
      const wy = (sy - height / 2) / cam.scale + cam.y;
      const axial = pixelToAxial(wx, wy, CONFIG.hexSize);
      const key = hexKey(axial.q, axial.r);

      const tappedHex = propsRef.current.hexes.get(key);
      propsRef.current.onSelectHex(tappedHex ? tappedHex.key : null);
    }

    if (pointers.size === 2) {
      const pinch = getPinchMetrics(pointers);
      gestureRef.current.prevPinchDist = Math.max(1, pinch.dist);
      gestureRef.current.prevPinchMidX = pinch.midX;
      gestureRef.current.prevPinchMidY = pinch.midY;
    }
    requestRenderRef.current?.();
  };

  const handlePointerLeave = () => {
    if (canvasRef.current) {
      canvasRef.current.style.cursor = '';
    }
    if (hoveredKeyRef.current !== null) {
      hoveredKeyRef.current = null;
      requestRenderRef.current?.();
    }
    propsRef.current.onHoverHex?.(null);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => handlePointerEnd(e, false)}
      onPointerCancel={(e) => handlePointerEnd(e, true)}
      onPointerLeave={handlePointerLeave}
      className="fixed inset-0 h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
      aria-label="MoldX hex map"
    />
  );
};
