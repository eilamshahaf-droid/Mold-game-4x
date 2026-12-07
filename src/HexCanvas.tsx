import React, { useEffect, useRef } from 'react';
import {
  AxialCoord,
  BacteriaNest,
  BacteriaSwarm,
  CONFIG,
  ColonyId,
  EvolutionPulseEvent,
  HEX_DIRECTIONS,
  HexTile,
  MoldId,
  TraitId,
  TurnVisualEffects,
  YeastCell,
  countColonyAntibioticSourcesInRange,
  getYeastDigestTargetHex,
  getYeastPlannedPath,
  getYeastTurnsLeft,
  hexDistance,
  hexKey,
  isHexLeechedByEnemy,
  isYeastOutsideTerritory,
  planDormantYeastRoute,
} from './rules';
import {
  SQRT3,
  TERRAIN_WORLD_HALF,
  axialToPixel,
  computeTerrainSignature,
  drawAnimatedTerrainAccents,
  getCachedTerrainCanvas,
  traceHexPath,
} from './drawTerrain';
import {
  ConidiaCloud,
  EvolutionPulseAnim,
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
  drawFuzzyMoldHex,
  drawGlowingTerritoryRim,
  drawHyphalThreadLink,
  drawInvasiveHyphaeThreads,
  drawSlimeNest,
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
  claimableKeys: Set<string>;
  conquerableKeys: Set<string>;
  yeastMoveKeys: Set<string>;
  yeastTargetValidKeys?: Set<string>;
  selectedKey: string | null;
  turnEffects: TurnVisualEffects;
  lastEvolutionEvent: EvolutionPulseEvent | null;
  resetViewToken: number;
  focusTarget: CameraFocusTarget | null;
  alertPulse?: AlertPulseTarget | null;
  brighterClaimablePulse?: boolean;
  projectCoordRef?: React.MutableRefObject<CoordProjector | null>;
  canClearYeastTarget?: boolean;
  onClearYeastTarget?: (cellId: string) => void;
  isGameOver?: boolean;
  reduceEffects?: boolean;
  onSelectHex: (key: string | null) => void;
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
  const minScale = cam.baseScale * CONFIG.minZoomFactor;
  const maxScale = cam.baseScale * CONFIG.maxZoomFactor;
  cam.scale = Math.max(minScale, Math.min(maxScale, cam.scale));

  const maxOffset =
    (CONFIG.mapRadius + CONFIG.panPaddingHexes) * SQRT3 * CONFIG.hexSize;
  cam.x = Math.max(-maxOffset, Math.min(maxOffset, cam.x));
  cam.y = Math.max(-maxOffset, Math.min(maxOffset, cam.y));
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
  claimableKeys,
  conquerableKeys,
  yeastMoveKeys,
  yeastTargetValidKeys,
  selectedKey,
  turnEffects,
  lastEvolutionEvent,
  resetViewToken,
  focusTarget,
  alertPulse = null,
  brighterClaimablePulse = false,
  projectCoordRef,
  canClearYeastTarget = true,
  onClearYeastTarget,
  isGameOver = false,
  reduceEffects = false,
  onSelectHex,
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
    claimableKeys,
    conquerableKeys,
    yeastMoveKeys,
    yeastTargetValidKeys,
    selectedKey,
    brighterClaimablePulse,
    canClearYeastTarget,
    onClearYeastTarget,
    isGameOver,
    reduceEffects,
    onSelectHex,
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
    claimableKeys,
    conquerableKeys,
    yeastMoveKeys,
    yeastTargetValidKeys,
    selectedKey,
    brighterClaimablePulse,
    canClearYeastTarget,
    onClearYeastTarget,
    isGameOver,
    reduceEffects,
    onSelectHex,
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

  // Offscreen static terrain caches (full detail shared via LRU; zoomed-out strategic built in idle time)
  const terrainCanvasRef = useRef<HTMLCanvasElement | null>(null);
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
  const prevYeastDormantRef = useRef<Map<string, boolean>>(new Map());
  const yeastWakeAnimsRef = useRef<Map<string, number>>(new Map());
  const stopChipRectsRef = useRef<
    Array<{ cellId: string; x: number; y: number; w: number; h: number }>
  >([]);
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
  const alertPulseAnimRef = useRef<{
    key: string;
    color: string;
    startTime: number;
  } | null>(null);
  const lastAlertPulseTokenRef = useRef<number>(0);
  const lastEffectIdRef = useRef<number>(0);
  const lastEvolutionIdRef = useRef<number>(0);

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

    if (sig !== terrainSigRef.current || !terrainCanvasRef.current) {
      terrainSigRef.current = sig;
      terrainCanvasRef.current = getCachedTerrainCanvas(hexes, { lowDetail: false });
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

  // Trigger a short swelling & bubbling animation when any yeast cell wakes from dormant
  useEffect(() => {
    const prev = prevYeastDormantRef.current;
    const next = new Map<string, boolean>();
    const now = performance.now();
    for (const cell of yeastCells) {
      const wasDormant = prev.get(cell.id);
      const isDormant = Boolean(cell.dormant);
      if (wasDormant === true && !isDormant) {
        yeastWakeAnimsRef.current.set(cell.id, now);
      }
      next.set(cell.id, isDormant);
    }
    prevYeastDormantRef.current = next;
  }, [yeastCells]);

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
    claimableKeys,
    conquerableKeys,
    yeastMoveKeys,
    yeastTargetValidKeys,
    selectedKey,
    turnEffects,
    lastEvolutionEvent,
    focusTarget,
    alertPulse,
    brighterClaimablePulse,
    canClearYeastTarget,
    isGameOver,
    reduceEffects,
  ]);

  // Resize observer + wheel listener + requestAnimationFrame render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const buildVignetteCanvas = (width: number, height: number) => {
      const vigCanvas = document.createElement('canvas');
      vigCanvas.width = width;
      vigCanvas.height = height;
      const vCtx = vigCanvas.getContext('2d');
      if (!vCtx) return null;
      const vigRadius = Math.hypot(width, height) * 0.62;
      const vignette = vCtx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        vigRadius * 0.42,
        width * 0.5,
        height * 0.5,
        vigRadius
      );
      vignette.addColorStop(0, 'rgba(6, 8, 12, 0)');
      vignette.addColorStop(0.75, 'rgba(6, 8, 12, 0.22)');
      vignette.addColorStop(1, 'rgba(4, 6, 10, 0.64)');
      vCtx.fillStyle = vignette;
      vCtx.fillRect(0, 0, width, height);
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
      vignetteCanvasRef.current = buildVignetteCanvas(width, height);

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

      const zoomFactor = Math.exp(-e.deltaY * CONFIG.wheelZoomSensitivity);
      cam.scale *= zoomFactor;
      clampCamera(cam);

      cam.x = worldXBefore - (sx - width / 2) / cam.scale;
      cam.y = worldYBefore - (sy - height / 2) / cam.scale;
      clampCamera(cam);
      scheduleImmediateFrame();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        cancelScheduled();
      } else {
        lastFrameTime = performance.now();
        scheduleImmediateFrame();
      }
    };

    function render(now: number) {
      rafId = 0;
      if (isDestroyed || document.hidden || !ctx) return;

      const dtSec = Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const { width, height, dpr } = viewportRef.current;
      if (width <= 0 || height <= 0) return;
      const cam = cameraRef.current;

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
        claimableKeys: currentClaimable,
        conquerableKeys: currentConquerable,
        yeastMoveKeys: currentYeastMoveKeys,
        yeastTargetValidKeys: currentYeastTargetValidKeys,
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

      // Full rebuild ONLY on fresh map / trait / mold change; otherwise incrementally patch changed hexes + 2-hex margin
      if (moldFullRebuildRef.current || !moldCanvasRef.current) {
        const animatingKeys = new Set<string>();
        for (const [key, tr] of transitions.entries()) {
          if (!tr.bakedInStatic) animatingKeys.add(key);
        }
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
        moldFullRebuildRef.current = false;
        moldDirtyKeysRef.current.clear();
      } else if (moldDirtyKeysRef.current.size > 0) {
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

      // Pass 1: Blit pre-rendered organic static bread landscape (falls back to full detail until idle strategic finishes)
      const activeTerrainCanvas = isStrategicView
        ? (terrainStrategicCanvasRef.current ?? terrainCanvasRef.current)
        : terrainCanvasRef.current;
      if (activeTerrainCanvas) {
        ctx.drawImage(
          activeTerrainCanvas,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF * 2,
          TERRAIN_WORLD_HALF * 2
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

      // Pass 2: Blit cached fuzzy mold carpets + hyphal thread networks directly (no costly full-layer globalAlpha)
      if (moldCanvasRef.current) {
        ctx.drawImage(
          moldCanvasRef.current,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF * 2,
          TERRAIN_WORLD_HALF * 2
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

      // Pass 3b2: Invasive Hyphae sharp finger-like threads reaching into enemy hexes
      drawInvasiveHyphaeThreads(
        ctx,
        currentHexes,
        currentPlayerTraits,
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

      // Pass 3c: Faint pulsing radius-2 Antibiotic Halo rings around Brushes and Capitals
      drawAntibioticHalos(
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

      // Pass 5c-pre: Planned dotted paths & small target flags for travelling Yeast Cells
      interface YeastMapOverlay {
        flagWorldX: number;
        flagWorldY: number;
        turnsLabel: string;
        ownerColor: string;
        wakeLabelWorldX: number | null;
        wakeLabelWorldY: number | null;
      }
      const yeastMapOverlays: YeastMapOverlay[] = [];

      if (currentYeastCells.length > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const dotLen = Math.max(1.8, 2.2 / cam.scale);
        const dotGap = Math.max(4.8, 5.8 / cam.scale);

        const strokeDottedKeys = (
          keys: readonly string[],
          color: string,
          alpha: number
        ) => {
          if (keys.length < 2) return;
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i < keys.length; i++) {
            const pt = parseKeyToPixel(keys[i], size);
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.setLineDash([dotLen, dotGap]);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = 'rgba(11, 13, 18, 0.78)';
          ctx.lineWidth = Math.max(3.2, 4.0 / cam.scale);
          ctx.stroke();

          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1.8, 2.3 / cam.scale);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        };

        for (const cell of currentYeastCells) {
          if (!cell.targetKey) continue;
          const targetHex = currentHexes.get(cell.targetKey);
          if (!targetHex) continue;

          const ownerMold =
            cell.owner === 'player' ? currentPlayerMold : currentRivalMold;
          const ownerColor = CONFIG.molds[ownerMold].color;
          const enemyTraits =
            cell.owner === 'player' ? currentRivalTraits : currentPlayerTraits;

          let totalTurns = 1;
          let wakeLabelWorldX: number | null = null;
          let wakeLabelWorldY: number | null = null;

          if (cell.dormant) {
            const dormantRoute = planDormantYeastRoute(
              currentHexes,
              currentYeastCells,
              cell,
              enemyTraits,
              false
            );
            if (dormantRoute && dormantRoute.needsWakeToContinue) {
              // Full-opacity dotted path inside own land to the border exit hex
              strokeDottedKeys(dormantRoute.ownPath, ownerColor, 0.96);

              // Subtle exit waypoint ring on the border exit hex (when distinct from cell position)
              const exitPos = parseKeyToPixel(dormantRoute.exitKey, size);
              if (dormantRoute.exitKey !== cell.key) {
                ctx.save();
                ctx.strokeStyle = 'rgba(11, 13, 18, 0.75)';
                ctx.lineWidth = Math.max(2.6, 3.2 / cam.scale);
                ctx.beginPath();
                ctx.arc(exitPos.x, exitPos.y, size * 0.16, 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = ownerColor;
                ctx.lineWidth = Math.max(1.4, 1.8 / cam.scale);
                ctx.stroke();
                ctx.restore();
              }

              // Faded dotted path from the border exit hex to the destination
              strokeDottedKeys(dormantRoute.afterWakePath, ownerColor, 0.36);

              const ownSteps = Math.max(0, dormantRoute.ownPath.length - 1);
              const afterSteps = Math.max(
                1,
                dormantRoute.afterWakePath.length - 1
              );
              const ownTurns =
                ownSteps > 0 ? Math.ceil(ownSteps / CONFIG.yeastMove) : 0;
              const afterTurns = Math.ceil(afterSteps / CONFIG.yeastMove);
              totalTurns = Math.max(1, ownTurns + afterTurns);

              if (dormantRoute.exitKey === cell.key && dormantRoute.afterWakePath.length >= 2) {
                const nextPt = parseKeyToPixel(dormantRoute.afterWakePath[1], size);
                wakeLabelWorldX = (exitPos.x + nextPt.x) * 0.5;
                wakeLabelWorldY = (exitPos.y + nextPt.y) * 0.5 + size * 0.42;
              } else {
                wakeLabelWorldX = exitPos.x;
                wakeLabelWorldY = exitPos.y + size * 0.52;
              }
            } else {
              const keysToTrace =
                dormantRoute && dormantRoute.ownPath.length >= 2
                  ? dormantRoute.ownPath
                  : [cell.key, targetHex.key];
              strokeDottedKeys(keysToTrace, ownerColor, 0.96);
              const steps = Math.max(1, keysToTrace.length - 1);
              totalTurns = Math.max(1, Math.ceil(steps / CONFIG.yeastMove));
            }
          } else {
            const plannedPath = getYeastPlannedPath(
              currentHexes,
              currentYeastCells,
              cell,
              enemyTraits,
              false
            );
            const keysToTrace =
              plannedPath.length >= 2 ? plannedPath : [cell.key, targetHex.key];
            strokeDottedKeys(keysToTrace, ownerColor, 0.96);
            const steps = Math.max(1, keysToTrace.length - 1);
            totalTurns = Math.max(1, Math.ceil(steps / CONFIG.yeastMove));
          }

          // Small crisp flag standing on the target hex
          const tPos = axialToPixel(targetHex.q, targetHex.r, size);
          if (
            tPos.x >= minX &&
            tPos.x <= maxX &&
            tPos.y >= minY &&
            tPos.y <= maxY
          ) {
            const poleX = tPos.x - size * 0.08;
            const baseY = tPos.y + size * 0.22;
            const topY = tPos.y - size * 0.3;
            const flagW = size * 0.34;
            const flagH = size * 0.24;

            // Ground shadow & anchor ring
            ctx.fillStyle = 'rgba(11, 13, 18, 0.55)';
            ctx.beginPath();
            ctx.ellipse(poleX + 1.5, baseY + 1.5, size * 0.16, size * 0.08, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = ownerColor;
            ctx.lineWidth = Math.max(1.2, 1.5 / cam.scale);
            ctx.beginPath();
            ctx.ellipse(poleX, baseY, size * 0.13, size * 0.065, 0, 0, Math.PI * 2);
            ctx.stroke();

            // Flagpole (dark casing + crisp light mast)
            ctx.strokeStyle = 'rgba(11, 13, 18, 0.9)';
            ctx.lineWidth = Math.max(3.2, 3.6 / cam.scale);
            ctx.beginPath();
            ctx.moveTo(poleX, baseY);
            ctx.lineTo(poleX, topY);
            ctx.stroke();

            ctx.strokeStyle = '#f8f4e8';
            ctx.lineWidth = Math.max(1.5, 1.8 / cam.scale);
            ctx.beginPath();
            ctx.moveTo(poleX, baseY);
            ctx.lineTo(poleX, topY);
            ctx.stroke();

            // Pennant triangle in owner's colour
            ctx.beginPath();
            ctx.moveTo(poleX, topY);
            ctx.lineTo(poleX + flagW, topY + flagH * 0.48);
            ctx.lineTo(poleX, topY + flagH);
            ctx.closePath();
            ctx.fillStyle = ownerColor;
            ctx.fill();
            ctx.strokeStyle = 'rgba(11, 13, 18, 0.88)';
            ctx.lineWidth = Math.max(1.1, 1.35 / cam.scale);
            ctx.stroke();

            yeastMapOverlays.push({
              flagWorldX: tPos.x,
              flagWorldY: topY - size * 0.12,
              turnsLabel: totalTurns === 1 ? '1 turn' : `${totalTurns} turns`,
              ownerColor,
              wakeLabelWorldX,
              wakeLabelWorldY,
            });
          } else if (wakeLabelWorldX !== null && wakeLabelWorldY !== null) {
            yeastMapOverlays.push({
              flagWorldX: tPos.x,
              flagWorldY: tPos.y,
              turnsLabel: '',
              ownerColor,
              wakeLabelWorldX,
              wakeLabelWorldY,
            });
          }
        }
        ctx.restore();
      }

      // Pass 5c: Yeast Cells drawn on top of their hexes (same visual cues for player & enemy cells)
      const WAKE_ANIM_MS = 760;
      for (const cell of currentYeastCells) {
        const pos = axialToPixel(cell.q, cell.r, size);
        if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;
        const ownerMold =
          cell.owner === 'player' ? currentPlayerMold : currentRivalMold;
        const isOutside = isYeastOutsideTerritory(currentHexes, cell);
        const turnsLeft = getYeastTurnsLeft(currentHexes, cell);
        const standingHex = currentHexes.get(cell.key);
        const onFlourDigest =
          !cell.dormant &&
          cell.mode === 'digest' &&
          standingHex?.terrain === 'flour_dunes';
        let wakeProgress = 1;
        const wakeStart = yeastWakeAnimsRef.current.get(cell.id);
        if (wakeStart !== undefined) {
          const elapsed = now - wakeStart;
          if (elapsed >= WAKE_ANIM_MS || prefersReducedMotion) {
            yeastWakeAnimsRef.current.delete(cell.id);
            wakeProgress = 1;
          } else {
            wakeProgress = Math.max(0, elapsed / WAKE_ANIM_MS);
          }
        }
        drawYeastCell(
          ctx,
          cell,
          pos.x,
          pos.y,
          size,
          ownerMold,
          now,
          disableAmbient,
          isOutside,
          turnsLeft,
          onFlourDigest,
          wakeProgress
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
          currentYeastCells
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

      // Pass 7c: Reachable hexes for a selected movable player Yeast Cell — white outline + red cross if inside enemy antibiotic range
      if (currentYeastMoveKeys.size > 0) {
        const pulse = disableAmbient
          ? 0.85
          : 0.65 + 0.35 * Math.sin(now * CONFIG.pulseSpeedRadPerMs * 1.25);
        const gridLineW = Math.max(1.0, 1.15 / cam.scale);

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const insetRadius = size * 0.88;
        for (const key of currentYeastMoveKeys) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

          traceHexPath(ctx, pos.x, pos.y, size);
          ctx.strokeStyle = 'rgba(18, 12, 8, 0.30)';
          ctx.lineWidth = gridLineW;
          ctx.stroke();

          traceHexPath(ctx, pos.x, pos.y, insetRadius);
          ctx.fillStyle = `rgba(255, 255, 255, ${(0.07 + 0.06 * pulse).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = 'rgba(11, 13, 18, 0.72)';
          ctx.lineWidth = Math.max(3.0, 4.0 / cam.scale);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 0.78 + 0.22 * pulse;
          ctx.lineWidth = Math.max(1.6, 2.2 / cam.scale);
          ctx.stroke();
          ctx.globalAlpha = 1;

          // Small red cross ("danger") if hex is inside rival antibiotic range
          const inEnemyAntibioticRange =
            countColonyAntibioticSourcesInRange(
              currentHexes,
              'rival',
              currentRivalTraits,
              hex
            ) > 0;
          if (inEnemyAntibioticRange) {
            const crossR = size * 0.16;
            const cx = pos.x;
            const cy = pos.y;
            ctx.beginPath();
            ctx.moveTo(cx - crossR, cy - crossR);
            ctx.lineTo(cx + crossR, cy + crossR);
            ctx.moveTo(cx + crossR, cy - crossR);
            ctx.lineTo(cx - crossR, cy + crossR);
            ctx.strokeStyle = 'rgba(11, 13, 18, 0.88)';
            ctx.lineWidth = Math.max(3.6, 4.4 / cam.scale);
            ctx.stroke();
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = Math.max(1.9, 2.4 / cam.scale);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Pass 7c2: Farther legal destination hexes (faint dotted outline) when a player Yeast Cell is selected
      if (currentYeastTargetValidKeys && currentYeastTargetValidKeys.size > 0) {
        const dotDash = Math.max(1.6, 2.0 / cam.scale);
        const dotSpace = Math.max(3.8, 4.6 / cam.scale);
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const insetRadius = size * 0.89;
        for (const key of currentYeastTargetValidKeys) {
          const hex = currentHexes.get(key);
          if (!hex) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }
          traceHexPath(ctx, pos.x, pos.y, insetRadius);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
          ctx.lineWidth = Math.max(1.15, 1.45 / cam.scale);
          ctx.setLineDash([dotDash, dotSpace]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Subtle red cross warning if inside rival antibiotic range
          if (
            countColonyAntibioticSourcesInRange(
              currentHexes,
              'rival',
              currentRivalTraits,
              hex
            ) > 0
          ) {
            const crossR = size * 0.14;
            ctx.beginPath();
            ctx.moveTo(pos.x - crossR, pos.y - crossR);
            ctx.lineTo(pos.x + crossR, pos.y + crossR);
            ctx.moveTo(pos.x + crossR, pos.y - crossR);
            ctx.lineTo(pos.x - crossR, pos.y + crossR);
            ctx.strokeStyle = 'rgba(11, 13, 18, 0.8)';
            ctx.lineWidth = Math.max(3.0, 3.6 / cam.scale);
            ctx.stroke();
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = Math.max(1.5, 1.9 / cam.scale);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Pass 7d: LEECH effect — thin red hatch + crisp "½" on every hex affected by an enemy LEECH cell (both player & rival)
      if (currentYeastCells.length > 0) {
        ctx.save();
        ctx.font = `800 ${Math.round(size * 0.26)}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const hatchSpacing = Math.max(6, size * 0.22);

        for (const hex of colonyHexList) {
          if (hex.owner === null) continue;
          if (!isHexLeechedByEnemy(currentYeastCells, hex.owner, hex)) continue;
          const pos = axialToPixel(hex.q, hex.r, size);
          if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
            continue;
          }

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
        ctx.restore();
      }

      // Pass 7e: DIGEST target indicator — small cream dot with turns left on the Crust/Burnt hex about to become Crumb
      if (currentYeastCells.length > 0) {
        const digestTargetTurns = new Map<string, { hex: HexTile; turnsLeft: number }>();
        for (const cell of currentYeastCells) {
          if (cell.dormant || cell.mode !== 'digest') continue;
          const target = getYeastDigestTargetHex(currentHexes, cell, false);
          if (!target) continue;
          const turnsLeft = Math.max(1, CONFIG.yeastDigestTurns - cell.digestCounter);
          const existing = digestTargetTurns.get(target.key);
          if (!existing || turnsLeft < existing.turnsLeft) {
            digestTargetTurns.set(target.key, { hex: target, turnsLeft });
          }
        }

        if (digestTargetTurns.size > 0) {
          ctx.save();
          ctx.font = `800 ${Math.round(size * 0.24)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const dotR = size * 0.22;

          for (const { hex, turnsLeft } of digestTargetTurns.values()) {
            const pos = axialToPixel(hex.q, hex.r, size);
            if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) {
              continue;
            }
            ctx.fillStyle = 'rgba(11, 13, 18, 0.72)';
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, dotR + 1.8, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = CONFIG.colors.yeastFill;
            ctx.strokeStyle = '#3b2e1a';
            ctx.lineWidth = Math.max(1.2, 1.5 / cam.scale);
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, dotR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#1b1710';
            ctx.fillText(String(turnsLeft), pos.x, pos.y + 0.5);
          }
          ctx.restore();
        }
      }

      // Pass 8a: Subtle dark hover cue on desktop pointer (no harsh white box)
      const hoveredKey = hoveredKeyRef.current;
      if (hoveredKey && hoveredKey !== currentSelected) {
        const hoveredHex = currentHexes.get(hoveredKey);
        if (hoveredHex) {
          const pos = axialToPixel(hoveredHex.q, hoveredHex.r, size);
          traceHexPath(ctx, pos.x, pos.y, size);
          ctx.strokeStyle = 'rgba(18, 12, 8, 0.24)';
          ctx.lineWidth = Math.max(1.1, 1.4 / cam.scale);
          ctx.stroke();
        }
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

      ctx.restore();

      // --- Screen-Space Dark Vignette framing the viewport (cached offscreen; rebuilt only on resize) ---
      if (vignetteCanvasRef.current) {
        ctx.drawImage(vignetteCanvasRef.current, 0, 0, width, height);
      }

      // --- Screen-Space Yeast Route Labels ("N turns", "zz · wake to continue") & tappable "✕ Stop" chips ---
      const nextStopChips: Array<{
        cellId: string;
        x: number;
        y: number;
        w: number;
        h: number;
      }> = [];

      const drawScreenPill = (
        cxScreen: number,
        cyScreen: number,
        text: string,
        borderColor: string,
        textColor: string,
        bgColor: string = 'rgba(14, 18, 28, 0.92)',
        font: string = '700 10.5px ui-sans-serif, system-ui, -apple-system, sans-serif'
      ): { x: number; y: number; w: number; h: number } => {
        ctx.save();
        ctx.font = font;
        const textW = ctx.measureText(text).width;
        const padX = 7;
        const h = 20;
        const w = Math.ceil(textW + padX * 2);
        const x = Math.round(cxScreen - w * 0.5);
        const y = Math.round(cyScreen - h * 0.5);
        const r = h * 0.5;

        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();

        ctx.fillStyle = bgColor;
        ctx.fill();
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + w * 0.5, y + h * 0.5 + 0.5);
        ctx.restore();
        return { x, y, w, h };
      };

      const toScreenX = (wx: number) => width / 2 + (wx - cam.x) * cam.scale;
      const toScreenY = (wy: number) => height / 2 + (wy - cam.y) * cam.scale;

      for (const ov of yeastMapOverlays) {
        if (ov.turnsLabel) {
          const sx = toScreenX(ov.flagWorldX);
          const sy = toScreenY(ov.flagWorldY) - 11;
          if (sx >= -80 && sx <= width + 80 && sy >= -40 && sy <= height + 40) {
            drawScreenPill(sx, sy, ov.turnsLabel, ov.ownerColor, '#f8fafc');
          }
        }
        if (ov.wakeLabelWorldX !== null && ov.wakeLabelWorldY !== null) {
          const wxS = toScreenX(ov.wakeLabelWorldX);
          const wyS = toScreenY(ov.wakeLabelWorldY);
          if (wxS >= -120 && wxS <= width + 120 && wyS >= -40 && wyS <= height + 40) {
            drawScreenPill(
              wxS,
              wyS,
              'zz · wake to continue',
              'rgba(214, 207, 192, 0.55)',
              '#e6dfd0',
              'rgba(14, 18, 28, 0.9)',
              'italic 600 10px ui-sans-serif, system-ui, -apple-system, sans-serif'
            );
          }
        }
      }

      if (propsRef.current.canClearYeastTarget) {
        for (const cell of currentYeastCells) {
          if (cell.owner !== 'player' || !cell.targetKey) continue;
          const pos = axialToPixel(cell.q, cell.r, size);
          const chipScreenX = toScreenX(pos.x + size * 0.52) + 22;
          const chipScreenY = toScreenY(pos.y);
          if (
            chipScreenX < -60 ||
            chipScreenX > width + 60 ||
            chipScreenY < -40 ||
            chipScreenY > height + 40
          ) {
            continue;
          }
          const rect = drawScreenPill(
            chipScreenX,
            chipScreenY,
            '✕ Stop',
            'rgba(248, 113, 113, 0.7)',
            '#fecaca',
            'rgba(24, 16, 22, 0.94)',
            '700 11px ui-sans-serif, system-ui, -apple-system, sans-serif'
          );
          nextStopChips.push({ cellId: cell.id, ...rect });
        }
      }
      stopChipRectsRef.current = nextStopChips;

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
        yeastWakeAnimsRef.current.size > 0 ||
        pointersRef.current.size > 0;

      if (hasActiveTimedAnim) {
        scheduleImmediateFrame();
      } else if (!currentIsGameOver && !disableAmbient) {
        scheduleAmbientFrame();
      }
    }

    updateCanvasSize();
    const resizeObserver = new ResizeObserver(updateCanvasSize);
    resizeObserver.observe(canvas);
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isDestroyed = true;
      requestRenderRef.current = null;
      cancelScheduled();
      resizeObserver.disconnect();
      canvas.removeEventListener('wheel', handleWheel);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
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
        const overStopChip = stopChipRectsRef.current.some(
          (chip) =>
            sx >= chip.x - 4 &&
            sx <= chip.x + chip.w + 4 &&
            sy >= chip.y - 4 &&
            sy <= chip.y + chip.h + 4
        );
        canvas.style.cursor = overStopChip ? 'pointer' : '';
        const cam = cameraRef.current;
        const { width, height } = viewportRef.current;
        const wx = (sx - width / 2) / cam.scale + cam.x;
        const wy = (sy - height / 2) / cam.scale + cam.y;
        const axial = pixelToAxial(wx, wy, CONFIG.hexSize);
        const key = hexKey(axial.q, axial.r);
        const nextHover = overStopChip
          ? null
          : propsRef.current.hexes.has(key)
            ? key
            : null;
        if (nextHover !== hoveredKeyRef.current) {
          hoveredKeyRef.current = nextHover;
          requestRenderRef.current?.();
        }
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

      // Check tappable "✕ Stop" chips on travelling player yeast cells first
      if (propsRef.current.canClearYeastTarget && propsRef.current.onClearYeastTarget) {
        const hitPad = 8;
        const hitChip = stopChipRectsRef.current.find(
          (chip) =>
            sx >= chip.x - hitPad &&
            sx <= chip.x + chip.w + hitPad &&
            sy >= chip.y - hitPad &&
            sy <= chip.y + chip.h + hitPad
        );
        if (hitChip) {
          propsRef.current.onClearYeastTarget(hitChip.cellId);
          requestRenderRef.current?.();
          return;
        }
      }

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
    if (hoveredKeyRef.current !== null) {
      hoveredKeyRef.current = null;
      requestRenderRef.current?.();
    }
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
      aria-label="Mold City hex map"
    />
  );
};
