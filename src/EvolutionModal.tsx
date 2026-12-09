import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CONFIG,
  GameState,
  TRAIT_PATHS,
  TRAIT_PATH_ORDER,
  TraitId,
  TraitPath,
  countPathTier1TraitsOwned,
  getTraitStatusInfo,
} from './rules';

interface EvolutionModalProps {
  gameState: GameState;
  isRivalThinking: boolean;
  previewTrait: TraitId | null;
  previewSummary: string | null;
  onSelectPreviewTrait: (trait: TraitId | null) => void;
  onBuyTrait: (trait: TraitId) => void;
  onClose: () => void;
}

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  gameState,
  isRivalThinking,
  previewTrait,
  previewSummary,
  onSelectPreviewTrait,
  onBuyTrait,
  onClose,
}) => {
  const [activePathIdx, setActivePathIdx] = useState<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (dx < 0) {
      setActivePathIdx((idx) => (idx + 1) % TRAIT_PATH_ORDER.length);
    } else {
      setActivePathIdx(
        (idx) => (idx - 1 + TRAIT_PATH_ORDER.length) % TRAIT_PATH_ORDER.length
      );
    }
  };

  // Compact live map preview bar when a trait card is tapped
  if (previewTrait) {
    const def = CONFIG.traits[previewTrait];
    const pathDef = TRAIT_PATHS[def.path];
    const status = getTraitStatusInfo(gameState, 'player', previewTrait);
    const canBuy = status.affordable && !isRivalThinking;

    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-3 sm:p-5">
        <div
          className="pointer-events-auto w-full max-w-2xl rounded-xl border border-slate-600/80 bg-[#0d111a]/95 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md sm:p-4"
          style={{ borderTopColor: pathDef.color, borderTopWidth: 2 }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span style={{ color: pathDef.color }}>{pathDef.name}</span>
                <span>·</span>
                <span>Tier {def.tier}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Eye className="h-3 w-3" /> Map preview
                </span>
              </div>
              <h3 className="mt-0.5 text-base font-bold text-white">
                {def.name}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {def.effectText}
              </p>
              {previewSummary && (
                <p
                  className="mt-1.5 text-xs font-medium"
                  style={{ color: pathDef.color }}
                >
                  {previewSummary}
                </p>
              )}
              <p className="mt-1 text-[11px] text-slate-400">
                {status.isHalfPrice
                  ? `Half price active (${status.currentCost} Spores instead of ${status.baseCost})`
                  : `Half price when: ${def.adaptConditionLabel} (${Math.min(status.progress, status.target)}/${status.target})`}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Evolution"
              className="shrink-0 rounded-lg border border-slate-700/80 bg-slate-900/90 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 pt-3">
            <button
              type="button"
              onClick={() => onSelectPreviewTrait(null)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Back to tree
            </button>

            <div className="flex items-center gap-2">
              {status.owned ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  Owned
                </span>
              ) : status.lockedReason === 'chose_other' &&
                status.lockedByTrait ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Lock className="h-3.5 w-3.5" />
                  Locked: you chose {CONFIG.traits[status.lockedByTrait].name}
                </span>
              ) : status.lockedReason === 'need_tier1' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Lock className="h-3.5 w-3.5" />
                  Own 2 Tier 1 in {pathDef.name} ({status.tier1OwnedCount}/2)
                </span>
              ) : (
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => {
                    onBuyTrait(previewTrait);
                    onSelectPreviewTrait(null);
                  }}
                  className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    canBuy
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-900 text-slate-500'
                  }`}
                >
                  {canBuy
                    ? `Buy · ${status.currentCost} Spores`
                    : `Need ${status.currentCost} Spores`}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const renderTraitCard = (traitId: TraitId, pathColor: string) => {
    const def = CONFIG.traits[traitId];
    const status = getTraitStatusInfo(gameState, 'player', traitId);
    const canBuy = status.affordable && !isRivalThinking;
    const isChoseOtherLocked =
      status.lockedReason === 'chose_other' && status.lockedByTrait !== null;
    const isNeedTier1Locked = status.lockedReason === 'need_tier1';

    return (
      <div
        key={traitId}
        role="button"
        tabIndex={0}
        onClick={() => onSelectPreviewTrait(traitId)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectPreviewTrait(traitId);
          }
        }}
        className={`group relative flex flex-col justify-between rounded-lg border p-2.5 text-left transition cursor-pointer ${
          status.owned
            ? 'border-emerald-500/50 bg-emerald-950/25'
            : isChoseOtherLocked
              ? 'border-slate-800/80 bg-slate-950/60 opacity-55'
              : isNeedTier1Locked
                ? 'border-slate-800/80 bg-slate-900/45 opacity-75'
                : canBuy
                  ? 'border-slate-600/90 bg-slate-900/85 hover:border-slate-400/90 hover:bg-slate-800/85'
                  : 'border-slate-800/90 bg-slate-900/65 hover:border-slate-600/80'
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13px] font-bold leading-snug text-white">
              {def.name}
            </span>
            {status.owned ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                Owned
              </span>
            ) : isChoseOtherLocked ? (
              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            ) : (
              <span className="shrink-0 font-mono text-xs font-bold tabular-nums">
                {status.isHalfPrice ? (
                  <span className="inline-flex items-baseline gap-1">
                    <span className="text-[10px] text-slate-500 line-through">
                      {status.baseCost}
                    </span>
                    <span className="text-emerald-300">
                      {status.currentCost} Sp
                    </span>
                  </span>
                ) : (
                  <span
                    className={
                      canBuy ? 'text-amber-300' : 'text-slate-400'
                    }
                  >
                    {status.currentCost} Sp
                  </span>
                )}
              </span>
            )}
          </div>

          <p className="mt-1 text-[11.5px] leading-snug text-slate-300">
            {def.effectText}
          </p>

          {!status.owned && !isChoseOtherLocked && (
            <p className="mt-1.5 text-[10.5px] leading-snug text-slate-400">
              {status.isHalfPrice ? (
                <span className="font-medium text-emerald-300/90">
                  Half price active
                </span>
              ) : (
                <>
                  Half price: {def.adaptConditionLabel}{' '}
                  <span className="font-mono text-slate-300">
                    ({Math.min(status.progress, status.target)}/{status.target})
                  </span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-800/70 pt-2">
          {status.owned ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400 group-hover:text-slate-200">
              <Eye className="h-3 w-3" />
              Show on map
            </span>
          ) : isChoseOtherLocked && status.lockedByTrait ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Lock className="h-3 w-3 shrink-0" />
              Locked: you chose {CONFIG.traits[status.lockedByTrait].name}
            </span>
          ) : isNeedTier1Locked ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Lock className="h-3 w-3 shrink-0" />
              Own 2 Tier 1 ({status.tier1OwnedCount}/2)
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400 group-hover:text-slate-200">
                <Eye className="h-3 w-3" />
                Preview
              </span>
              {canBuy ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onBuyTrait(traitId);
                  }}
                  className="whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:brightness-110"
                  style={{ backgroundColor: pathColor }}
                >
                  Buy · {status.currentCost} Sp
                </button>
              ) : (
                <span className="text-[10.5px] font-medium text-slate-500">
                  Not enough Spores
                </span>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const renderPathColumn = (pathId: TraitPath) => {
    const pathDef = TRAIT_PATHS[pathId];
    const t1Owned = countPathTier1TraitsOwned(gameState, 'player', pathId);
    const tier2Unlocked = t1Owned >= CONFIG.tier2UnlockPerPath;
    const chosenTier2 = pathDef.tier2.find((t) =>
      gameState.playerTraits.includes(t)
    );

    return (
      <section
        key={pathId}
        className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0f1420]/90 p-3"
        style={{ borderTopColor: pathDef.color, borderTopWidth: 2 }}
      >
        <div className="mb-2.5 flex items-baseline justify-between gap-2">
          <div>
            <h3
              className="text-sm font-bold tracking-tight"
              style={{ color: pathDef.color }}
            >
              {pathDef.name}
            </h3>
            <p className="text-[11px] text-slate-400">{pathDef.subtitle}</p>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            T1 {t1Owned}/{pathDef.tier1.length}
          </span>
        </div>

        {/* Tier 1 traits */}
        <div className="flex flex-col gap-2">
          {pathDef.tier1.map((traitId) =>
            renderTraitCard(traitId, pathDef.color)
          )}
        </div>

        {/* Tree branch connector from Tier 1 -> Tier 2 */}
        <div className="my-2 flex flex-col items-center">
          <svg
            width="120"
            height="24"
            viewBox="0 0 120 24"
            className="overflow-visible"
            aria-hidden="true"
          >
            <line
              x1="60"
              y1="0"
              x2="60"
              y2="12"
              stroke={tier2Unlocked || chosenTier2 ? pathDef.color : '#334155'}
              strokeWidth="1.5"
              strokeOpacity={tier2Unlocked || chosenTier2 ? 0.8 : 0.7}
            />
            <line
              x1="28"
              y1="12"
              x2="92"
              y2="12"
              stroke={tier2Unlocked || chosenTier2 ? pathDef.color : '#334155'}
              strokeWidth="1.5"
              strokeOpacity={tier2Unlocked || chosenTier2 ? 0.8 : 0.7}
            />
            <line
              x1="28"
              y1="12"
              x2="28"
              y2="24"
              stroke={tier2Unlocked || chosenTier2 ? pathDef.color : '#334155'}
              strokeWidth="1.5"
              strokeOpacity={tier2Unlocked || chosenTier2 ? 0.8 : 0.7}
            />
            <line
              x1="92"
              y1="12"
              x2="92"
              y2="24"
              stroke={tier2Unlocked || chosenTier2 ? pathDef.color : '#334155'}
              strokeWidth="1.5"
              strokeOpacity={tier2Unlocked || chosenTier2 ? 0.8 : 0.7}
            />
          </svg>
          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {chosenTier2
              ? `Tier 2 chosen: ${CONFIG.traits[chosenTier2].name}`
              : tier2Unlocked
                ? 'Tier 2 · Choose one'
                : `Tier 2 · Unlock at 2 Tier 1 (${t1Owned}/2)`}
          </span>
        </div>

        {/* Tier 2 mutually exclusive pair */}
        <div className="flex flex-col gap-2">
          {pathDef.tier2.map((traitId) =>
            renderTraitCard(traitId, pathDef.color)
          )}
        </div>
      </section>
    );
  };

  const activePath = TRAIT_PATH_ORDER[activePathIdx];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-2.5 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b0f17] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
              <h2 className="truncate text-base font-bold text-white sm:text-lg">
                Evolution Tree
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Own 2 Tier 1 traits in a path to unlock its Tier 2 choice. Tap any
              trait to preview it on the map.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Spores
              </div>
              <div className="font-mono text-base font-bold tabular-nums text-amber-300">
                {gameState.resources.spores}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Evolution"
              className="rounded-lg border border-slate-700/80 bg-slate-900/90 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mobile swipeable path tab bar (< lg) */}
        <div className="flex items-center justify-between gap-1 border-b border-slate-800/90 bg-slate-950/60 px-2 py-2 lg:hidden">
          <button
            type="button"
            aria-label="Previous path"
            onClick={() =>
              setActivePathIdx(
                (i) => (i - 1 + TRAIT_PATH_ORDER.length) % TRAIT_PATH_ORDER.length
              )
            }
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex flex-1 items-center justify-center gap-1 overflow-x-auto">
            {TRAIT_PATH_ORDER.map((pathId, idx) => {
              const p = TRAIT_PATHS[pathId];
              const isActive = idx === activePathIdx;
              return (
                <button
                  key={pathId}
                  type="button"
                  onClick={() => setActivePathIdx(idx)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  style={
                    isActive
                      ? { boxShadow: `inset 0 -2px 0 0 ${p.color}` }
                      : undefined
                  }
                >
                  {p.name}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Next path"
            onClick={() =>
              setActivePathIdx((i) => (i + 1) % TRAIT_PATH_ORDER.length)
            }
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Desktop 4-column grid */}
        <div className="hidden flex-1 overflow-y-auto p-4 lg:grid lg:grid-cols-4 lg:gap-3.5">
          {TRAIT_PATH_ORDER.map((pathId) => renderPathColumn(pathId))}
        </div>

        {/* Mobile single-path swipeable content */}
        <div
          className="flex-1 overflow-y-auto p-3 lg:hidden"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {renderPathColumn(activePath)}
          <p className="mt-2.5 text-center text-[11px] text-slate-500">
            Swipe left or right to switch paths
          </p>
        </div>
      </div>
    </div>
  );
};
