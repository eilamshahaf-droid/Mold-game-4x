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
  MOLD_ORDER,
  MoldId,
  getDifficultyDefinition,
  getMoldDefinition,
} from './rules';
import { HowToPlayModal } from './Tutorial';
import { SaveRecord, formatSavedTimestamp } from './saves';

export type RivalChoice = 'random' | MoldId;

interface StartScreenProps {
  playerMold: MoldId;
  rivalChoice: RivalChoice;
  difficulty: DifficultyId;
  tutorialEnabled: boolean;
  autosave: SaveRecord | null;
  hasAnySaves: boolean;
  onSelectPlayerMold: (mold: MoldId) => void;
  onSelectRivalChoice: (choice: RivalChoice) => void;
  onSelectDifficulty: (difficulty: DifficultyId) => void;
  onToggleTutorial: (enabled: boolean) => void;
  onContinue: () => void;
  onOpenSaves: () => void;
  onStart: () => void;
}

const DriftingMapBackdrop: React.FC<{
  playerMold: MoldId;
  rivalChoice: RivalChoice;
}> = ({ playerMold, rivalChoice }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const previewMap = useMemo(() => {
    const seed = generateRandomSeed();
    return generateMap(seed, CONFIG.mapRadius);
  }, []);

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

export const StartScreen: React.FC<StartScreenProps> = ({
  playerMold,
  rivalChoice,
  difficulty,
  tutorialEnabled,
  autosave,
  hasAnySaves,
  onSelectPlayerMold,
  onSelectRivalChoice,
  onSelectDifficulty,
  onToggleTutorial,
  onContinue,
  onOpenSaves,
  onStart,
}) => {
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const selectedMoldDef = getMoldDefinition(playerMold);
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

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#0b0d12] font-sans text-slate-100">
      <DriftingMapBackdrop playerMold={playerMold} rivalChoice={rivalChoice} />

      <main className="relative z-10 flex h-full w-full flex-col overflow-y-auto px-3.5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-7">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-between gap-4">
          {/* Header */}
          <header className="pt-1 text-center">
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenSaves}
                className="rounded-lg border border-white/15 bg-white/6 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.98]"
              >
                {hasAnySaves ? 'Saved games' : 'Import save'}
              </button>
              <button
                type="button"
                onClick={() => setShowHowToPlay(true)}
                className="rounded-lg border border-white/15 bg-white/6 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.98]"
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
          </div>
        </div>
      </main>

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
