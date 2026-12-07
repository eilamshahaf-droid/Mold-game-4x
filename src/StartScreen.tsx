import React, { useEffect, useMemo, useRef, useState } from 'react';
import { generateMap, generateRandomSeed } from './mapgen';
import {
  TERRAIN_WORLD_HALF,
  renderStaticTerrainCanvas,
} from './drawTerrain';
import {
  drawMoldPatchPreview,
  renderStaticMoldCanvas,
} from './drawMoldAndBacteria';
import {
  CONFIG,
  DIFFICULTY_ORDER,
  DifficultyId,
  MAP_TYPE_ORDER,
  MOLD_ORDER,
  MapTypeId,
  MoldId,
  getDifficultyDefinition,
  getMapTypeDefinition,
  getMoldDefinition,
} from './rules';
import { HowToPlayModal } from './Tutorial';
import { SaveRecord, formatSavedTimestamp } from './saves';
import { BUILD_VERSION_LABEL } from './testerTools';

export type RivalChoice = 'random' | MoldId;

interface StartScreenProps {
  playerMold: MoldId;
  rivalChoice: RivalChoice;
  difficulty: DifficultyId;
  mapType: MapTypeId;
  tutorialEnabled: boolean;
  devMode: boolean;
  autosave: SaveRecord | null;
  hasAnySaves: boolean;
  view: 'welcome' | 'setup';
  onChangeView: (view: 'welcome' | 'setup') => void;
  onPlayPress: () => void;
  onSelectPlayerMold: (mold: MoldId) => void;
  onSelectRivalChoice: (choice: RivalChoice) => void;
  onSelectDifficulty: (difficulty: DifficultyId) => void;
  onSelectMapType: (mapType: MapTypeId) => void;
  onToggleTutorial: (enabled: boolean) => void;
  onToggleDevMode: (enabled: boolean) => void;
  onOpenFieldGuide: () => void;
  onContinue: () => void;
  onOpenSaves: () => void;
  onStart: () => void;
}

const DriftingMapBackdrop: React.FC<{
  playerMold: MoldId;
  rivalChoice: RivalChoice;
  mapType: MapTypeId;
}> = ({ playerMold, rivalChoice, mapType }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewSeedRef = useRef<number>(generateRandomSeed());

  const previewMap = useMemo(() => {
    return generateMap(previewSeedRef.current, CONFIG.mapRadius, mapType);
  }, [mapType]);

  const previewRivalMold: MoldId = useMemo(() => {
    if (rivalChoice !== 'random' && rivalChoice !== playerMold) {
      return rivalChoice;
    }
    return MOLD_ORDER.find((m) => m !== playerMold) ?? 'neurospora';
  }, [playerMold, rivalChoice]);

  const terrainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const moldCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    terrainCanvasRef.current = renderStaticTerrainCanvas(previewMap.hexes);
  }, [previewMap]);

  useEffect(() => {
    const pTrait = CONFIG.molds[playerMold].startingTrait;
    const rTrait = CONFIG.molds[previewRivalMold].startingTrait;
    moldCanvasRef.current = renderStaticMoldCanvas(
      previewMap.hexes,
      new Set<string>(),
      previewMap.playerCapitalCoord,
      previewMap.rivalCapitalCoord,
      pTrait ? [pTrait] : [],
      rTrait ? [rTrait] : [],
      playerMold,
      previewRivalMold
    );
  }, [previewMap, playerMold, previewRivalMold]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 1;
    let height = 1;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    const startMs = performance.now();

    const draw = (now: number) => {
      const elapsedSec = prefersReducedMotion ? 0 : (now - startMs) / 1000;
      const driftRadius = 190;
      const speedRad = CONFIG.startScreenDriftSpeedPxPerSec / driftRadius;
      const camX = Math.sin(elapsedSec * speedRad) * driftRadius;
      const camY = Math.cos(elapsedSec * speedRad * 0.73) * driftRadius * 0.78;
      const scale = Math.max(width, height) / (TERRAIN_WORLD_HALF * 1.18);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = CONFIG.colors.background;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-camX, -camY);

      if (terrainCanvasRef.current) {
        ctx.drawImage(
          terrainCanvasRef.current,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF * 2,
          TERRAIN_WORLD_HALF * 2
        );
      }
      if (moldCanvasRef.current) {
        ctx.drawImage(
          moldCanvasRef.current,
          -TERRAIN_WORLD_HALF,
          -TERRAIN_WORLD_HALF,
          TERRAIN_WORLD_HALF * 2,
          TERRAIN_WORLD_HALF * 2
        );
      }
      ctx.restore();

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <canvas
        ref={canvasRef}
        className="h-full w-full scale-105 blur-[7px] brightness-[0.58] saturate-[1.08]"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0b0d12]/72 via-[#0b0d12]/58 to-[#0b0d12]/88" />
    </div>
  );
};

const MoldPatchCanvas: React.FC<{ mold: MoldId }> = ({ mold }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 88;
    let height = 56;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(48, Math.round(rect.width));
      height = Math.max(40, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const render = (now: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      drawMoldPatchPreview(ctx, mold, width, height, now, prefersReducedMotion);
      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [mold]);

  return (
    <canvas
      ref={canvasRef}
      className="h-14 w-full rounded-lg border border-white/10"
      aria-hidden="true"
    />
  );
};

const COVER_ART_URL = '/src/assets/images/mold_city_cover_1796159134140.jpg';
const APP_ICON_URL = '/app-icon.png';

interface MoldGuideEntry {
  summary: string;
  playstyle: string;
}

function getMoldGuideEntry(moldId: MoldId): MoldGuideEntry {
  switch (moldId) {
    case 'penicillium':
      return {
        summary:
          'Turquoise velvety tufts beaded with amber droplets. Built to lock down territory and wipe out nearby bacteria.',
        playstyle: `Capital and Brushes strike swarms and enemy yeast up to ${CONFIG.antibioticHaloRange} hexes away from turn 1.`,
      };
    case 'neurospora':
      return {
        summary:
          'Fast-creeping neon-orange coral fingers that thrive where other molds stall.',
        playstyle: `Every claim costs ${CONFIG.rivalClaimDiscount} less Sugar, and Burnt Lands yield +${CONFIG.rivalBurntLandsYield.sugar} Sugar and +${CONFIG.rivalBurntLandsYield.spores} Spore.`,
      };
    case 'fusarium':
      return {
        summary:
          'Aggressive magenta sickles and rimmed discs with violet shadows, built for frontline assaults.',
        playstyle: `Conquer up to ${CONFIG.invasiveHyphaeMaxConquestsPerTurn} enemy hexes per turn at -${CONFIG.invasiveHyphaeConquestMultiplierReduction}x conquest cost.`,
      };
    case 'aspergillus':
      return {
        summary:
          'Near-black carpet crowned with golden beaded star heads that eats straight through hard barriers.',
        playstyle: `Dissolve Crust ridges into fertile Crumb (+${CONFIG.citricEtchExtraSugarCost} Sugar) to carve hidden flanking paths.`,
      };
    case 'rhizopus':
      return {
        summary:
          'Tall silver-white cobweb fluff tipped with dark pearls that casts spores across open gaps.',
        playstyle: `Leap ${CONFIG.airborneClaimRange} hexes (+${CONFIG.airborneExtraSugarCost} Sugar) over Jam, Salt, or bare Counter to reach distant food first.`,
      };
    case 'cladosporium':
      return {
        summary:
          'Dark armored violet-indigo colony wrapped in tough melanin walls that resist conquest.',
        playstyle: `Rivals need at least +${CONFIG.melaninConquestMargin} more bordering hexes to take your tiles, securing rich hubs.`,
      };
  }
}

export const StartScreen: React.FC<StartScreenProps> = ({
  playerMold,
  rivalChoice,
  difficulty,
  mapType,
  tutorialEnabled,
  devMode,
  autosave,
  hasAnySaves,
  view,
  onChangeView,
  onPlayPress,
  onSelectPlayerMold,
  onSelectRivalChoice,
  onSelectDifficulty,
  onSelectMapType,
  onToggleTutorial,
  onToggleDevMode,
  onOpenFieldGuide,
  onContinue,
  onOpenSaves,
  onStart,
}) => {
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [devToast, setDevToast] = useState<string | null>(null);
  const versionTapCountRef = useRef<number>(0);
  const versionTapTimerRef = useRef<number | null>(null);
  const devToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (versionTapTimerRef.current !== null) {
        window.clearTimeout(versionTapTimerRef.current);
      }
      if (devToastTimerRef.current !== null) {
        window.clearTimeout(devToastTimerRef.current);
      }
    };
  }, []);

  const handleVersionTap = () => {
    versionTapCountRef.current += 1;
    if (versionTapTimerRef.current !== null) {
      window.clearTimeout(versionTapTimerRef.current);
    }
    if (versionTapCountRef.current >= 5) {
      versionTapCountRef.current = 0;
      const next = !devMode;
      onToggleDevMode(next);
      setDevToast(next ? 'Dev mode on' : 'Dev mode off');
      if (devToastTimerRef.current !== null) {
        window.clearTimeout(devToastTimerRef.current);
      }
      devToastTimerRef.current = window.setTimeout(() => {
        setDevToast(null);
      }, 2400);
    } else {
      versionTapTimerRef.current = window.setTimeout(() => {
        versionTapCountRef.current = 0;
      }, 2500);
    }
  };

  const selectedMoldDef = getMoldDefinition(playerMold);
  const hasActiveAutosave = Boolean(
    autosave && !autosave.meta.isGameOver
  );
  const autosavePlayerDef = autosave
    ? getMoldDefinition(autosave.meta.playerMold)
    : null;
  const autosaveRivalDef = autosave
    ? getMoldDefinition(autosave.meta.rivalMold)
    : null;
  const autosaveDiffDef = autosave
    ? getDifficultyDefinition(autosave.meta.difficulty)
    : null;
  const rivalMoldOptions = useMemo(
    () => MOLD_ORDER.filter((m) => m !== playerMold),
    [playerMold]
  );

  const handlePickMoldFromGuide = (moldId: MoldId) => {
    onSelectPlayerMold(moldId);
    onChangeView('setup');
  };

  if (view === 'welcome') {
    return (
      <div className="relative h-dvh w-screen overflow-hidden bg-[#0b0d12] font-sans text-slate-100">
        <DriftingMapBackdrop
          playerMold={playerMold}
          rivalChoice={rivalChoice}
          mapType={mapType}
        />

        <main className="relative z-10 flex h-full w-full flex-col overflow-y-auto px-3.5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
            {/* Hero Opening Cover Card */}
            <section className="overflow-hidden rounded-2xl border border-white/14 bg-[#101520]/90 shadow-2xl backdrop-blur-md">
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#090c12]">
                <img
                  src={COVER_ART_URL}
                  alt="Six colorful mold colonies spreading across a slice of bread"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#101520] via-[#101520]/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex items-end gap-3.5 px-4 pb-3.5 sm:px-5 sm:pb-4">
                  <img
                    src={APP_ICON_URL}
                    alt="Mold City emblem"
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 rounded-xl border border-white/20 shadow-lg sm:h-14 sm:w-14"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-teal-300/90">
                      Turn-Based 4X Strategy
                    </p>
                    <h1 className="text-3xl font-bold leading-none tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.9)] sm:text-4xl">
                      Mold City
                    </h1>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
                <p className="text-sm leading-relaxed text-slate-300">
                  Lead a living mold colony across slices of bread and kitchen counters.
                  Harvest Sugar and Moisture, grow districts, raise yeast cells, evolve
                  traits, and outlast rival molds and invading bacteria.
                </p>

                <div className="flex flex-col gap-2">
                  {hasActiveAutosave &&
                    autosave &&
                    autosavePlayerDef &&
                    autosaveRivalDef &&
                    autosaveDiffDef && (
                      <button
                        type="button"
                        onClick={onContinue}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border bg-[#141c2c]/95 px-4 py-3 text-left shadow-lg transition-all hover:brightness-115 active:scale-[0.985]"
                        style={{
                          borderColor: `${autosavePlayerDef.color}70`,
                        }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-xs font-extrabold uppercase tracking-wider"
                              style={{ color: autosavePlayerDef.textColor }}
                            >
                              Continue Match
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {formatSavedTimestamp(autosave.meta.savedAt)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-200">
                            <span
                              className="font-semibold"
                              style={{ color: autosavePlayerDef.textColor }}
                            >
                              {autosavePlayerDef.name}
                            </span>
                            <span className="text-slate-500">vs</span>
                            <span
                              className="font-semibold"
                              style={{ color: autosaveRivalDef.textColor }}
                            >
                              {autosaveRivalDef.name}
                            </span>
                            <span className="text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-slate-300">
                              Turn {autosave.meta.turn}/{autosave.meta.turnLimit}
                            </span>
                            <span className="text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-300">
                              {autosaveDiffDef.label}
                            </span>
                          </div>
                        </div>
                        <span
                          className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold tracking-wide"
                          style={{
                            backgroundColor: `${autosavePlayerDef.color}26`,
                            color: autosavePlayerDef.textColor,
                          }}
                        >
                          Resume
                        </span>
                      </button>
                    )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onPlayPress}
                      className="flex h-12 flex-1 items-center justify-center rounded-xl px-5 text-sm font-extrabold tracking-widest shadow-xl transition-transform hover:brightness-110 active:scale-[0.985]"
                      style={{
                        backgroundColor: selectedMoldDef.color,
                        color: selectedMoldDef.contrastText,
                        boxShadow: `0 10px 28px -8px ${selectedMoldDef.color}88`,
                      }}
                    >
                      {hasActiveAutosave ? 'NEW MATCH' : 'PLAY'}
                    </button>

                    <button
                      type="button"
                      onClick={onOpenFieldGuide}
                      className="h-12 rounded-xl border border-white/15 bg-white/6 px-4 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.98]"
                    >
                      Field Guide
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowHowToPlay(true)}
                      className="h-12 rounded-xl border border-white/15 bg-white/6 px-4 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.98]"
                    >
                      How to play
                    </button>

                    {hasAnySaves && (
                      <button
                        type="button"
                        onClick={onOpenSaves}
                        className="h-12 rounded-xl border border-white/15 bg-white/6 px-4 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.98]"
                      >
                        Saves
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* The Six Molds — Field Guide */}
            <section aria-labelledby="molds-guide-heading" className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between gap-2 px-0.5">
                <h2
                  id="molds-guide-heading"
                  className="text-xs font-bold uppercase tracking-wider text-slate-200"
                >
                  The Six Molds
                </h2>
                <span className="text-[11px] text-slate-400">
                  Tap a mold to play as it
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {MOLD_ORDER.map((moldId) => {
                  const def = getMoldDefinition(moldId);
                  const guide = getMoldGuideEntry(moldId);
                  const isCurrent = moldId === playerMold;
                  return (
                    <button
                      key={moldId}
                      type="button"
                      onClick={() => handlePickMoldFromGuide(moldId)}
                      className="group flex flex-col gap-2 rounded-xl border bg-[#101520]/90 p-3 text-left backdrop-blur-md transition-all hover:bg-[#151c2c]/95 active:scale-[0.985]"
                      style={{
                        borderColor: isCurrent
                          ? `${def.color}99`
                          : 'rgba(255, 255, 255, 0.12)',
                      }}
                    >
                      <MoldPatchCanvas mold={moldId} />

                      <div className="flex items-baseline justify-between gap-2 pt-0.5">
                        <span
                          className="text-base font-bold leading-tight"
                          style={{ color: def.textColor }}
                        >
                          {def.name}
                        </span>
                        <span
                          className="shrink-0 text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: `${def.textColor}cc` }}
                        >
                          {def.role}
                        </span>
                      </div>

                      <p className="text-xs leading-snug text-slate-200">
                        {guide.summary}
                      </p>

                      <p className="border-t border-white/8 pt-1.5 text-[11px] leading-snug text-slate-400">
                        <span className="font-semibold text-slate-200">Power: </span>
                        {guide.playstyle}
                      </p>

                      <div className="mt-auto flex items-center justify-end pt-0.5">
                        <span
                          className="text-[11px] font-bold tracking-wide transition-transform group-hover:translate-x-0.5"
                          style={{ color: def.textColor }}
                        >
                          Play as {def.name} →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <footer className="pb-1 pt-2 text-center">
              <button
                type="button"
                onClick={handleVersionTap}
                className="font-mono text-[11px] text-slate-500 transition-colors hover:text-slate-300"
              >
                {BUILD_VERSION_LABEL}
                {devMode ? ' · dev' : ''}
              </button>
            </footer>
          </div>
        </main>

        {devToast && (
          <div
            role="status"
            className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/20 bg-[#121826]/95 px-4 py-2 text-xs font-semibold text-white shadow-2xl backdrop-blur-md"
          >
            {devToast}
          </div>
        )}

        <HowToPlayModal
          open={showHowToPlay}
          accentColor={selectedMoldDef.color}
          accentTextColor={selectedMoldDef.textColor}
          accentContrastText={selectedMoldDef.contrastText}
          onClose={() => setShowHowToPlay(false)}
        />
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#0b0d12] font-sans text-slate-100">
      <DriftingMapBackdrop
        playerMold={playerMold}
        rivalChoice={rivalChoice}
        mapType={mapType}
      />

      <main className="relative z-10 flex h-full w-full flex-col overflow-y-auto px-3.5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-7">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-between gap-4">
          {/* Header with quick return to Opening Screen & Mold Guide */}
          <header className="relative flex items-center justify-center pt-1 text-center">
            <button
              type="button"
              onClick={() => onChangeView('welcome')}
              className="absolute left-0 rounded-lg border border-white/14 bg-[#101520]/80 px-2.5 py-1.5 text-xs font-semibold text-slate-300 backdrop-blur-md transition-colors hover:border-white/30 hover:text-white active:scale-[0.98]"
            >
              ← Molds
            </button>
            <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.8)] sm:text-4xl">
              Mold City
            </h1>
          </header>

          {/* Choose your mold — 6 cards in a 2-column grid */}
          <section aria-labelledby="choose-mold-heading" className="flex flex-col gap-2">
            <h2
              id="choose-mold-heading"
              className="text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              Choose your mold
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              {MOLD_ORDER.map((moldId) => {
                const def = getMoldDefinition(moldId);
                const selected = moldId === playerMold;
                return (
                  <button
                    key={moldId}
                    type="button"
                    onClick={() => onSelectPlayerMold(moldId)}
                    aria-pressed={selected}
                    className={`flex flex-col gap-1.5 rounded-xl border bg-[#101520]/90 p-2.5 text-left backdrop-blur-md transition-all active:scale-[0.985] ${
                      selected
                        ? 'bg-[#151c2c]/95 shadow-lg'
                        : 'border-white/12 hover:border-white/25 hover:bg-[#141a28]/92'
                    }`}
                    style={
                      selected
                        ? {
                            borderColor: def.color,
                            boxShadow: `0 0 0 1px ${def.color}, 0 8px 24px -8px ${def.color}66`,
                          }
                        : undefined
                    }
                  >
                    <MoldPatchCanvas mold={moldId} />

                    <div className="flex items-baseline justify-between gap-1.5 pt-0.5">
                      <span
                        className="text-sm font-bold leading-tight"
                        style={{ color: def.textColor }}
                      >
                        {def.name}
                      </span>
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {def.role}
                      </span>
                    </div>

                    <p className="text-[11px] leading-snug text-slate-300">
                      {def.abilityText}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Rival selector */}
          <section aria-labelledby="choose-rival-heading" className="flex flex-col gap-2">
            <h2
              id="choose-rival-heading"
              className="text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              Rival
            </h2>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onSelectRivalChoice('random')}
                aria-pressed={rivalChoice === 'random'}
                className={`flex min-h-[38px] items-center justify-center rounded-lg border px-2 py-1.5 text-xs font-semibold backdrop-blur-md transition-all active:scale-[0.98] ${
                  rivalChoice === 'random'
                    ? 'border-white/75 bg-white/16 text-white'
                    : 'border-white/12 bg-[#101520]/82 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                Random
              </button>

              {rivalMoldOptions.map((moldId) => {
                const def = getMoldDefinition(moldId);
                const selected = rivalChoice === moldId;
                return (
                  <button
                    key={moldId}
                    type="button"
                    onClick={() => onSelectRivalChoice(moldId)}
                    aria-pressed={selected}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold backdrop-blur-md transition-all active:scale-[0.98] ${
                      selected
                        ? 'bg-[#171e2f]/95'
                        : 'border-white/12 bg-[#101520]/82 text-slate-300 hover:border-white/25'
                    }`}
                    style={
                      selected
                        ? {
                            borderColor: def.color,
                            color: def.textColor,
                            boxShadow: `0 0 0 1px ${def.color}aa`,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/40"
                      style={{ backgroundColor: def.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{def.name}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Map selector */}
          <section aria-labelledby="choose-map-heading" className="flex flex-col gap-2">
            <h2
              id="choose-map-heading"
              className="text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              Map
            </h2>

            <div className="grid grid-cols-3 gap-2">
              {MAP_TYPE_ORDER.map((id) => {
                const def = getMapTypeDefinition(id);
                const selected = mapType === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectMapType(id)}
                    aria-pressed={selected}
                    className={`flex min-h-[40px] items-center justify-center rounded-lg border px-2 py-1.5 text-xs font-bold tracking-wide backdrop-blur-md transition-all active:scale-[0.98] ${
                      selected
                        ? 'border-white/80 bg-white/18 text-white'
                        : 'border-white/12 bg-[#101520]/82 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {def.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Difficulty selector */}
          <section aria-labelledby="choose-difficulty-heading" className="flex flex-col gap-2">
            <h2
              id="choose-difficulty-heading"
              className="text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              Difficulty
            </h2>

            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTY_ORDER.map((diffId) => {
                const def = getDifficultyDefinition(diffId);
                const selected = difficulty === diffId;
                return (
                  <button
                    key={diffId}
                    type="button"
                    onClick={() => onSelectDifficulty(diffId)}
                    aria-pressed={selected}
                    className={`flex min-h-[40px] items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-bold tracking-wide backdrop-blur-md transition-all active:scale-[0.98] ${
                      selected
                        ? 'border-white/80 bg-white/18 text-white'
                        : 'border-white/12 bg-[#101520]/82 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {def.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tutorial switch & How to play */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#101520]/84 px-3.5 py-2.5 backdrop-blur-md">
            <button
              type="button"
              role="switch"
              aria-checked={tutorialEnabled}
              onClick={() => onToggleTutorial(!tutorialEnabled)}
              className="flex items-center gap-2.5 text-left focus:outline-none"
            >
              <span
                className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-white/15 transition-colors"
                style={{
                  backgroundColor: tutorialEnabled
                    ? selectedMoldDef.color
                    : 'rgba(255, 255, 255, 0.14)',
                }}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full shadow transition-transform ${
                    tutorialEnabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                  style={{
                    backgroundColor: tutorialEnabled
                      ? selectedMoldDef.contrastText
                      : '#cbd5e1',
                  }}
                />
              </span>
              <span className="text-xs font-semibold text-slate-200">
                Tutorial
              </span>
            </button>

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={onOpenFieldGuide}
                className="rounded-lg border border-white/15 bg-white/6 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.98]"
              >
                Field Guide
              </button>
              <button
                type="button"
                onClick={onOpenSaves}
                className="rounded-lg border border-white/15 bg-white/6 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.98]"
              >
                {hasAnySaves ? 'Saved games' : 'Import save'}
              </button>
              <button
                type="button"
                onClick={() => setShowHowToPlay(true)}
                className="rounded-lg border border-white/15 bg-white/6 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.98]"
              >
                How to play
              </button>
            </div>
          </div>

          {/* Continue autosave + START buttons */}
          <div className="flex flex-col gap-2 pt-0.5">
            {autosave &&
              !autosave.meta.isGameOver &&
              autosavePlayerDef &&
              autosaveRivalDef &&
              autosaveDiffDef && (
                <button
                  type="button"
                  onClick={onContinue}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border bg-[#121927]/94 px-4 py-3 text-left shadow-lg backdrop-blur-md transition-all hover:brightness-115 active:scale-[0.985]"
                  style={{
                    borderColor: `${autosavePlayerDef.color}70`,
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-xs font-extrabold uppercase tracking-wider"
                        style={{ color: autosavePlayerDef.textColor }}
                      >
                        Continue
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatSavedTimestamp(autosave.meta.savedAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-200">
                      <span
                        className="font-semibold"
                        style={{ color: autosavePlayerDef.textColor }}
                      >
                        {autosavePlayerDef.name}
                      </span>
                      <span className="text-slate-500">vs</span>
                      <span
                        className="font-semibold"
                        style={{ color: autosaveRivalDef.textColor }}
                      >
                        {autosaveRivalDef.name}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-300">
                        Turn {autosave.meta.turn}/{autosave.meta.turnLimit}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-300">
                        {autosaveDiffDef.label}
                      </span>
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold tracking-wide"
                    style={{
                      backgroundColor: `${autosavePlayerDef.color}26`,
                      color: autosavePlayerDef.textColor,
                    }}
                  >
                    Resume
                  </span>
                </button>
              )}

            <button
              type="button"
              onClick={onStart}
              className="flex h-14 w-full items-center justify-center rounded-xl text-base font-extrabold tracking-widest shadow-xl transition-transform hover:brightness-110 active:scale-[0.985]"
              style={{
                backgroundColor: selectedMoldDef.color,
                color: selectedMoldDef.contrastText,
                boxShadow: `0 12px 32px -8px ${selectedMoldDef.color}88`,
              }}
            >
              START
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={handleVersionTap}
                className="font-mono text-[11px] text-slate-500 transition-colors hover:text-slate-300"
              >
                {BUILD_VERSION_LABEL}
                {devMode ? ' · dev' : ''}
              </button>
            </div>
          </div>
        </div>
      </main>

      {devToast && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/20 bg-[#121826]/95 px-4 py-2 text-xs font-semibold text-white shadow-2xl backdrop-blur-md"
        >
          {devToast}
        </div>
      )}

      <HowToPlayModal
        open={showHowToPlay}
        accentColor={selectedMoldDef.color}
        accentTextColor={selectedMoldDef.textColor}
        accentContrastText={selectedMoldDef.contrastText}
        onClose={() => setShowHowToPlay(false)}
      />
    </div>
  );
};
