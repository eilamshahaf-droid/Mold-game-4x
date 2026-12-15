import React, { useMemo, useState } from 'react';
import {
  Cable,
  Check,
  ChevronLeft,
  ChevronsRight,
  CircleDot,
  CupSoda,
  Droplet,
  DropletOff,
  Egg,
  Eye,
  FlaskConical,
  Grid2x2,
  Layers,
  Lock,
  MoveUpRight,
  Network,
  Pickaxe,
  Plus,
  Radar,
  Repeat,
  Shield,
  Sprout,
  Swords,
  Wind,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  CONFIG,
  ENZYME_ORDER,
  EnzymeId,
  GameState,
  MUTATION_PATH_ORDER,
  MutationPath,
  TRAIT_PATHS,
  TRAIT_PATH_ORDER,
  TraitId,
  WIN_PATH_ORDER,
  canBuyEnzymeForColony,
  canBuyMutationForColony,
  countPathTier1TraitsOwned,
  getEnzymesBoughtThisTurn,
  getMutationCost,
  getMutationLevel,
  getMutationsBoughtThisTurn,
  getTraitStatusInfo,
  hasColonyCoreUnlocked,
  hasColonyEnzyme,
  isMutationUnlocked,
  mutationPathToTraitPath,
  traitPathToMutationPath,
} from './rules';
import { TraitDiagram } from './TraitDiagram';

interface EvolutionModalProps {
  gameState: GameState;
  isRivalThinking: boolean;
  previewTrait: TraitId | null;
  previewSummary: string | null;
  onSelectPreviewTrait: (trait: TraitId | null) => void;
  onBuyTrait: (trait: TraitId) => void;
  onBuyEnzyme: (enzyme: EnzymeId) => void;
  onBuyMutation: (path: MutationPath) => void;
  onClose: () => void;
}

type SelectedItem =
  | { kind: 'trait'; id: TraitId }
  | { kind: 'enzyme'; id: EnzymeId }
  | { kind: 'mutation'; id: MutationPath };

const TRAIT_ICONS: Record<string, LucideIcon> = {
  MoveUpRight,
  Network,
  ChevronsRight,
  CircleDot,
  Radar,
  Shield,
  Droplet,
  Zap,
  Egg,
  DropletOff,
  Grid2x2,
  Repeat,
  Plus,
  CupSoda,
  Wind,
  Pickaxe,
  Cable,
  FlaskConical,
  Layers,
  Swords,
  Sprout,
};

const ENZYME_SHORT_LABELS: Record<EnzymeId, string> = {
  lipase: 'Butter',
  pectinase: 'Jam',
  halotolerance: 'Salt',
  amylase: 'Flour',
};

const HEX_CLIP =
  'polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)';

function findDefaultSelectedItem(gameState: GameState): SelectedItem {
  if (!hasColonyCoreUnlocked(gameState, 'player')) {
    const amylaseStatus = getTraitStatusInfo(
      gameState,
      'player',
      'amylase_burst'
    );
    if (amylaseStatus.affordable) {
      return { kind: 'trait', id: 'amylase_burst' };
    }
    for (const enzId of ENZYME_ORDER) {
      if (canBuyEnzymeForColony(gameState, 'player', enzId)) {
        return { kind: 'enzyme', id: enzId };
      }
    }
    return { kind: 'trait', id: 'amylase_burst' };
  }

  for (const pathId of TRAIT_PATH_ORDER) {
    const pathDef = TRAIT_PATHS[pathId];
    for (const traitId of [...pathDef.tier1, ...pathDef.tier2]) {
      const status = getTraitStatusInfo(gameState, 'player', traitId);
      if (status.affordable) return { kind: 'trait', id: traitId };
    }
  }
  for (const mPath of MUTATION_PATH_ORDER) {
    if (canBuyMutationForColony(gameState, 'player', mPath)) {
      return { kind: 'mutation', id: mPath };
    }
  }
  return { kind: 'trait', id: 'amylase_burst' };
}

function getMutationCurrentBonusText(
  path: MutationPath,
  level: number
): string {
  if (level <= 0) return 'Not mutated yet';
  if (path === 'spread') {
    const disc = level * CONFIG.matClaimDiscount;
    return `−${disc} Sugar claim cost (min 1)`;
  }
  if (path === 'invade') {
    const bonus = level * CONFIG.siegeSupport;
    return `+${bonus} support on/next to rival Capital`;
  }
  const spores = level * CONFIG.sporulationSpores;
  return `+${spores} Spores per turn`;
}

interface HexBadgeProps {
  iconName: string;
  color: string;
  state: 'owned' | 'can_buy' | 'unaffordable' | 'locked';
  selected?: boolean;
  size: 'xs' | 'sm' | 'md' | 'lg';
}

const HexBadge: React.FC<HexBadgeProps> = ({
  iconName,
  color,
  state,
  selected = false,
  size,
}) => {
  const Icon = TRAIT_ICONS[iconName] ?? Zap;

  const dims =
    size === 'lg'
      ? { w: 48, h: 41, icon: 19 }
      : size === 'md'
        ? { w: 44, h: 38, icon: 17 }
        : size === 'sm'
          ? { w: 36, h: 31, icon: 14 }
          : { w: 32, h: 28, icon: 13 };

  const isOwned = state === 'owned';
  const isLocked = state === 'locked';
  const outlineColor = isLocked ? '#475569' : color;
  const innerBg = isOwned ? color : isLocked ? '#141b29' : '#0d1320';
  const iconColor = isOwned ? '#0b0f17' : isLocked ? '#64748b' : color;
  const opacityClass =
    state === 'locked'
      ? 'opacity-40'
      : state === 'unaffordable'
        ? 'opacity-70'
        : 'opacity-100';

  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: dims.w + 8, height: dims.h + 8 }}
    >
      {selected && (
        <svg
          width={dims.w + 8}
          height={dims.h + 8}
          viewBox="0 0 108 94"
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <polygon
            points="28,3 80,3 105,47 80,91 28,91 3,47"
            fill="none"
            stroke={isLocked ? '#cbd5e1' : color}
            strokeWidth="4"
            strokeLinejoin="round"
          />
        </svg>
      )}

      <span
        className={`relative inline-flex items-center justify-center transition-opacity ${opacityClass}`}
        style={{
          width: dims.w,
          height: dims.h,
          clipPath: HEX_CLIP,
          backgroundColor: outlineColor,
        }}
      >
        <span
          className="flex items-center justify-center"
          style={{
            width: dims.w - 4,
            height: dims.h - 4,
            clipPath: HEX_CLIP,
            backgroundColor: innerBg,
          }}
        >
          <Icon
            style={{ width: dims.icon, height: dims.icon, color: iconColor }}
            strokeWidth={2.2}
          />
        </span>
      </span>
    </span>
  );
};

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  gameState,
  isRivalThinking,
  previewTrait,
  previewSummary,
  onSelectPreviewTrait,
  onBuyTrait,
  onBuyEnzyme,
  onBuyMutation,
  onClose,
}) => {
  const [selectedItem, setSelectedItem] = useState<SelectedItem | null>(null);

  const activeItem: SelectedItem = useMemo(
    () => selectedItem ?? findDefaultSelectedItem(gameState),
    [selectedItem, gameState]
  );

  const coreUnlocked = hasColonyCoreUnlocked(gameState, 'player');

  // Compact live map preview bar when "Show on map" is tapped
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
              ) : status.lockedReason === 'need_core' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300/90">
                  <Lock className="h-3.5 w-3.5" />
                  Buy a Core item first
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
                  Need 2 Tier 1 in {pathDef.name}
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
                      ? 'text-slate-950 hover:brightness-110'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-900 text-slate-500'
                  }`}
                  style={canBuy ? { backgroundColor: pathDef.color } : undefined}
                >
                  {canBuy
                    ? `Evolve · ${status.currentCost} Spores`
                    : `Need ${status.currentCost} Spores`}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const getVisualState = (
    traitId: TraitId
  ): 'owned' | 'can_buy' | 'unaffordable' | 'locked' => {
    const status = getTraitStatusInfo(gameState, 'player', traitId);
    if (status.owned) return 'owned';
    if (status.locked) return 'locked';
    if (status.affordable) return 'can_buy';
    return 'unaffordable';
  };

  const renderCoreStrip = () => {
    const coreDef = TRAIT_PATHS.digestion;
    const amylaseId: TraitId = 'amylase_burst';
    const amylaseDef = CONFIG.traits[amylaseId];
    const amylaseStatus = getTraitStatusInfo(gameState, 'player', amylaseId);
    const amylaseState = getVisualState(amylaseId);
    const amylaseSelected =
      activeItem.kind === 'trait' && activeItem.id === amylaseId;

    return (
      <div className="rounded-xl border border-amber-400/20 bg-slate-900/55 px-2 py-2 lg:px-3 lg:py-2.5">
        <div className="mb-1.5 flex items-baseline justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-baseline gap-2">
            <h3
              className="text-xs font-bold tracking-tight lg:text-sm"
              style={{ color: coreDef.color }}
            >
              {coreDef.name}
            </h3>
            <span className="truncate text-[10.5px] text-slate-400 lg:text-xs">
              {coreDef.subtitle}
            </span>
          </div>
          {coreUnlocked && (
            <span className="shrink-0 text-[10px] font-semibold text-emerald-300">
              Paths open ✓
            </span>
          )}
        </div>

        <div className="grid grid-cols-5 gap-0.5 sm:gap-2">
          {/* 1. Amylase Burst trait */}
          <button
            type="button"
            onClick={() => setSelectedItem({ kind: 'trait', id: amylaseId })}
            aria-pressed={amylaseSelected}
            className="flex min-w-0 flex-col items-center rounded-md px-0.5 py-0.5 text-center transition-transform focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 active:scale-[0.97]"
          >
            <span className="lg:hidden">
              <HexBadge
                iconName={amylaseDef.icon}
                color={coreDef.color}
                state={amylaseState}
                selected={amylaseSelected}
                size="xs"
              />
            </span>
            <span className="hidden lg:inline-flex">
              <HexBadge
                iconName={amylaseDef.icon}
                color={coreDef.color}
                state={amylaseState}
                selected={amylaseSelected}
                size="md"
              />
            </span>
            <span
              className={`mt-0.5 w-full truncate text-[10px] font-semibold leading-tight lg:text-[11px] ${
                amylaseSelected
                  ? 'text-white'
                  : amylaseStatus.owned
                    ? 'text-slate-100'
                    : 'text-slate-300'
              }`}
            >
              Amylase
            </span>
            <span
              className={`mt-0.5 whitespace-nowrap font-mono text-[9px] leading-none tabular-nums lg:text-[10px] ${
                amylaseStatus.owned
                  ? 'font-bold text-emerald-300'
                  : amylaseStatus.affordable
                    ? 'font-semibold text-amber-300'
                    : 'text-slate-500'
              }`}
            >
              {amylaseStatus.owned ? '✓' : `${amylaseStatus.currentCost} Spores`}
            </span>
          </button>

          {/* 2–5. Enzymes (Butter, Jam, Salt, Flour) */}
          {ENZYME_ORDER.map((enzymeId) => {
            const enzDef = CONFIG.enzymes[enzymeId];
            const owned = hasColonyEnzyme(gameState, 'player', enzymeId);
            const affordable =
              !owned &&
              !isRivalThinking &&
              canBuyEnzymeForColony(gameState, 'player', enzymeId);
            const visualState: 'owned' | 'can_buy' | 'unaffordable' = owned
              ? 'owned'
              : affordable
                ? 'can_buy'
                : 'unaffordable';
            const isSelected =
              activeItem.kind === 'enzyme' && activeItem.id === enzymeId;

            return (
              <button
                key={enzymeId}
                type="button"
                onClick={() => setSelectedItem({ kind: 'enzyme', id: enzymeId })}
                aria-pressed={isSelected}
                className="flex min-w-0 flex-col items-center rounded-md px-0.5 py-0.5 text-center transition-transform focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 active:scale-[0.97]"
              >
                <span className="lg:hidden">
                  <HexBadge
                    iconName="FlaskConical"
                    color={enzDef.color}
                    state={visualState}
                    selected={isSelected}
                    size="xs"
                  />
                </span>
                <span className="hidden lg:inline-flex">
                  <HexBadge
                    iconName="FlaskConical"
                    color={enzDef.color}
                    state={visualState}
                    selected={isSelected}
                    size="md"
                  />
                </span>
                <span
                  className={`mt-0.5 w-full truncate text-[10px] font-semibold leading-tight lg:text-[11px] ${
                    isSelected
                      ? 'text-white'
                      : owned
                        ? 'text-slate-100'
                        : 'text-slate-300'
                  }`}
                >
                  {ENZYME_SHORT_LABELS[enzymeId]}
                </span>
                <span
                  className={`mt-0.5 whitespace-nowrap font-mono text-[9px] leading-none tabular-nums lg:text-[10px] ${
                    owned
                      ? 'font-bold text-emerald-300'
                      : affordable
                        ? 'font-semibold text-amber-300'
                        : 'text-slate-500'
                  }`}
                >
                  {owned ? '✓' : `${CONFIG.enzymeCost} Spores`}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderTraitNode = (traitId: TraitId, pathColor: string) => {
    const def = CONFIG.traits[traitId];
    const visualState = getVisualState(traitId);
    const isSelected =
      activeItem.kind === 'trait' && activeItem.id === traitId;

    return (
      <button
        key={traitId}
        type="button"
        onClick={() => setSelectedItem({ kind: 'trait', id: traitId })}
        aria-pressed={isSelected}
        className="group flex w-full flex-col items-center rounded-md px-0.5 py-0.5 text-center transition-transform focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 active:scale-[0.97]"
      >
        <span className="lg:hidden">
          <HexBadge
            iconName={def.icon}
            color={pathColor}
            state={visualState}
            selected={isSelected}
            size="sm"
          />
        </span>
        <span className="hidden lg:inline-flex">
          <HexBadge
            iconName={def.icon}
            color={pathColor}
            state={visualState}
            selected={isSelected}
            size="lg"
          />
        </span>

        <span
          className={`mt-0.5 line-clamp-2 max-w-[104px] text-[10px] leading-[1.15] lg:mt-1 lg:max-w-[144px] lg:text-[11px] ${
            isSelected
              ? 'font-semibold text-white'
              : visualState === 'locked'
                ? 'text-slate-500'
                : visualState === 'owned'
                  ? 'font-medium text-slate-100'
                  : 'text-slate-300'
          }`}
        >
          {def.shortText}
        </span>
      </button>
    );
  };

  const renderMutationNode = (mPath: MutationPath, pathColor: string) => {
    const def = CONFIG.mutations[mPath];
    const level = getMutationLevel(gameState, 'player', mPath);
    const unlocked = isMutationUnlocked(gameState, 'player', mPath);
    const canBuy =
      !isRivalThinking && canBuyMutationForColony(gameState, 'player', mPath);
    const maxed = level >= CONFIG.mutationMaxLevel;
    const nextCost = getMutationCost(level);
    const isSelected =
      activeItem.kind === 'mutation' && activeItem.id === mPath;

    const visualState: 'owned' | 'can_buy' | 'unaffordable' | 'locked' =
      level > 0
        ? 'owned'
        : !unlocked
          ? 'locked'
          : canBuy
            ? 'can_buy'
            : 'unaffordable';

    return (
      <button
        type="button"
        onClick={() => setSelectedItem({ kind: 'mutation', id: mPath })}
        aria-pressed={isSelected}
        className="group flex w-full flex-col items-center rounded-md px-0.5 py-0.5 text-center transition-transform focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 active:scale-[0.97]"
      >
        <span className="lg:hidden">
          <HexBadge
            iconName={def.icon}
            color={pathColor}
            state={visualState}
            selected={isSelected}
            size="sm"
          />
        </span>
        <span className="hidden lg:inline-flex">
          <HexBadge
            iconName={def.icon}
            color={pathColor}
            state={visualState}
            selected={isSelected}
            size="lg"
          />
        </span>

        <span
          className={`mt-0.5 w-full truncate text-[10px] font-semibold leading-tight lg:mt-1 lg:text-[11px] ${
            isSelected
              ? 'text-white'
              : visualState === 'locked'
                ? 'text-slate-500'
                : 'text-slate-200'
          }`}
        >
          {def.name}
        </span>

        {/* 3 level dots */}
        <div
          className="mt-1 flex items-center justify-center gap-1"
          aria-label={`Level ${level} of ${CONFIG.mutationMaxLevel}`}
        >
          {Array.from({ length: CONFIG.mutationMaxLevel }).map((_, idx) => {
            const filled = idx < level;
            return (
              <span
                key={idx}
                className="h-1.5 w-1.5 rounded-full lg:h-2 lg:w-2"
                style={{
                  backgroundColor: filled ? pathColor : 'transparent',
                  border: `1.5px solid ${
                    filled ? pathColor : unlocked ? '#64748b' : '#334155'
                  }`,
                }}
              />
            );
          })}
        </div>

        <span
          className={`mt-0.5 whitespace-nowrap font-mono text-[9.5px] leading-none tabular-nums lg:text-[10.5px] ${
            maxed
              ? 'font-bold text-emerald-300'
              : canBuy
                ? 'font-semibold text-amber-300'
                : 'text-slate-500'
          }`}
        >
          {maxed ? 'Max' : `${nextCost} Spores`}
        </span>
      </button>
    );
  };

  // Compute accent color for the detail sheet border
  const activeAccentColor =
    activeItem.kind === 'enzyme'
      ? CONFIG.enzymes[activeItem.id].color
      : activeItem.kind === 'mutation'
        ? TRAIT_PATHS[mutationPathToTraitPath(activeItem.id)].color
        : TRAIT_PATHS[CONFIG.traits[activeItem.id].path].color;

  const renderDetailSheet = () => {
    if (activeItem.kind === 'enzyme') {
      const enzDef = CONFIG.enzymes[activeItem.id];
      const owned = hasColonyEnzyme(gameState, 'player', activeItem.id);
      const boughtThisTurn = getEnzymesBoughtThisTurn(gameState, 'player');
      const limitReached = boughtThisTurn >= CONFIG.enzymesPerTurn;
      const canBuy =
        !owned &&
        !isRivalThinking &&
        canBuyEnzymeForColony(gameState, 'player', activeItem.id);
      const visualState: 'owned' | 'can_buy' | 'unaffordable' = owned
        ? 'owned'
        : canBuy
          ? 'can_buy'
          : 'unaffordable';

      let btnLabel = `Release · ${CONFIG.enzymeCost} Spores`;
      if (owned) {
        btnLabel = 'Owned ✓';
      } else if (limitReached) {
        btnLabel = '1 enzyme per turn (used)';
      } else if (gameState.resources.spores < CONFIG.enzymeCost) {
        btnLabel = `Need ${CONFIG.enzymeCost} Spores`;
      }

      return (
        <>
          <div className="space-y-2.5 lg:space-y-4">
            <div className="flex items-center gap-2.5">
              <HexBadge
                iconName="FlaskConical"
                color={enzDef.color}
                state={visualState}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-bold text-white sm:text-base">
                  {enzDef.name}
                </h3>
                <p
                  className="truncate text-xs font-semibold"
                  style={{ color: enzDef.color }}
                >
                  Core Enzyme · {CONFIG.enzymeCost} Spores
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-bold leading-snug text-white">
                {enzDef.shortText}
              </p>
              {!CONFIG.playtestMinimal && (
                <p className="text-[11px] leading-snug text-slate-400">
                  Max 1 enzyme per turn · paid in Spores · opens the 3 win paths.
                </p>
              )}
            </div>

            {!CONFIG.playtestMinimal && (
              <p className="text-[11px] italic leading-snug text-slate-400">
                {enzDef.fact}
              </p>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-2.5 lg:mt-5 lg:pt-3.5">
            {owned ? (
              <button
                type="button"
                disabled
                className="min-h-[40px] flex-1 cursor-default whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"
              >
                Owned ✓
              </button>
            ) : (
              <button
                type="button"
                disabled={!canBuy}
                onClick={() => onBuyEnzyme(activeItem.id)}
                className={`min-h-[40px] min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-xs font-bold transition ${
                  canBuy
                    ? 'text-slate-950 hover:brightness-110 active:scale-[0.99]'
                    : 'cursor-not-allowed border border-slate-700/90 bg-slate-900/90 text-slate-400'
                }`}
                style={canBuy ? { backgroundColor: enzDef.color } : undefined}
              >
                {btnLabel}
              </button>
            )}
          </div>
        </>
      );
    }

    if (activeItem.kind === 'mutation') {
      const mPath = activeItem.id;
      const mutDef = CONFIG.mutations[mPath];
      const traitPath = mutationPathToTraitPath(mPath);
      const pathDef = TRAIT_PATHS[traitPath];
      const level = getMutationLevel(gameState, 'player', mPath);
      const maxed = level >= CONFIG.mutationMaxLevel;
      const unlocked = isMutationUnlocked(gameState, 'player', mPath);
      const boughtThisTurn = getMutationsBoughtThisTurn(gameState, 'player');
      const limitReached = boughtThisTurn >= CONFIG.mutationsPerTurn;
      const nextCost = getMutationCost(level);
      const canBuy =
        !isRivalThinking && canBuyMutationForColony(gameState, 'player', mPath);

      const visualState: 'owned' | 'can_buy' | 'unaffordable' | 'locked' =
        level > 0
          ? 'owned'
          : !unlocked
            ? 'locked'
            : canBuy
              ? 'can_buy'
              : 'unaffordable';

      let btnLabel = `Mutate · ${nextCost} Spores`;
      if (maxed) {
        btnLabel = 'Max level ✓';
      } else if (!coreUnlocked) {
        btnLabel = 'Buy a Core item first';
      } else if (!unlocked) {
        btnLabel = `Need 2 Tier 1 in ${pathDef.name}`;
      } else if (limitReached) {
        btnLabel = '1 mutation per turn (used)';
      } else if (gameState.resources.spores < nextCost) {
        btnLabel = `Need ${nextCost} Spores`;
      }

      return (
        <>
          <div className="space-y-2.5 lg:space-y-4">
            <div className="flex items-center gap-2.5">
              <HexBadge
                iconName={mutDef.icon}
                color={pathDef.color}
                state={visualState}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-bold text-white sm:text-base">
                  {mutDef.name}
                </h3>
                <p
                  className="truncate text-xs font-semibold"
                  style={{ color: pathDef.color }}
                >
                  {mutDef.shortText}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold tabular-nums text-slate-200">
                  Level {level} / {CONFIG.mutationMaxLevel}
                </span>
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: CONFIG.mutationMaxLevel }).map(
                    (_, idx) => (
                      <span
                        key={idx}
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor:
                            idx < level ? pathDef.color : 'transparent',
                          border: `1.5px solid ${
                            idx < level ? pathDef.color : '#64748b'
                          }`,
                        }}
                      />
                    )
                  )}
                </div>
              </div>

              <p className="text-xs font-medium text-slate-300">
                Current: {getMutationCurrentBonusText(mPath, level)}
              </p>

              {!maxed ? (
                <p className="text-xs font-bold text-white">
                  Next level: {mutDef.effectPerLevel} ·{' '}
                  <span className="font-mono text-amber-300">
                    {nextCost} Spores
                  </span>
                </p>
              ) : (
                <p className="text-xs font-semibold text-emerald-300">
                  Maximum level reached
                </p>
              )}

              {!CONFIG.playtestMinimal && (
                <p className="text-[11px] leading-snug text-slate-400">
                  Repeatable Tier 3 ({CONFIG.mutationBaseCost} /{' '}
                  {CONFIG.mutationBaseCost + CONFIG.mutationStepCost} /{' '}
                  {CONFIG.mutationBaseCost + CONFIG.mutationStepCost * 2} Spores,
                  1 per turn). Opens after {CONFIG.tier2UnlockPerPath} Tier 1 in{' '}
                  {pathDef.name} (no Tier 2 needed).
                </p>
              )}
            </div>

            {!CONFIG.playtestMinimal && (
              <p className="text-[11px] italic leading-snug text-slate-400">
                {mutDef.fact}
              </p>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-2.5 lg:mt-5 lg:pt-3.5">
            {maxed ? (
              <button
                type="button"
                disabled
                className="min-h-[40px] flex-1 cursor-default whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"
              >
                Max level ✓
              </button>
            ) : (
              <button
                type="button"
                disabled={!canBuy}
                onClick={() => onBuyMutation(mPath)}
                className={`min-h-[40px] min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-xs font-bold transition ${
                  canBuy
                    ? 'text-slate-950 hover:brightness-110 active:scale-[0.99]'
                    : 'cursor-not-allowed border border-slate-700/90 bg-slate-900/90 text-slate-400'
                }`}
                style={canBuy ? { backgroundColor: pathDef.color } : undefined}
              >
                {btnLabel}
              </button>
            )}
          </div>
        </>
      );
    }

    const activeTrait = activeItem.id;
    const selDef = CONFIG.traits[activeTrait];
    const selPathDef = TRAIT_PATHS[selDef.path];
    const selStatus = getTraitStatusInfo(gameState, 'player', activeTrait);
    const selVisualState = getVisualState(activeTrait);
    const canBuySelected = selStatus.affordable && !isRivalThinking;

    let mainBtnLabel = `Evolve · ${selStatus.currentCost} Spores`;
    if (selStatus.owned) {
      mainBtnLabel = 'Owned ✓';
    } else if (selStatus.lockedReason === 'need_core') {
      mainBtnLabel = 'Buy a Core item first';
    } else if (selStatus.lockedReason === 'need_tier1') {
      mainBtnLabel = `Need 2 Tier 1 in ${selPathDef.name}`;
    } else if (
      selStatus.lockedReason === 'chose_other' &&
      selStatus.lockedByTrait
    ) {
      mainBtnLabel = `Locked: you chose ${CONFIG.traits[selStatus.lockedByTrait].name}`;
    } else if (!selStatus.affordable) {
      mainBtnLabel = `Need ${selStatus.currentCost} Spores`;
    }

    return (
      <>
        <div className="space-y-2.5 lg:space-y-4">
          <div className="flex items-center gap-2.5">
            <HexBadge
              iconName={selDef.icon}
              color={selPathDef.color}
              state={selVisualState}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-bold text-white sm:text-base">
                {selDef.name}
              </h3>
              <p
                className="truncate text-xs font-semibold"
                style={{ color: selPathDef.color }}
              >
                {selDef.shortText}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <TraitDiagram traitId={activeTrait} color={selPathDef.color} />

            <div className="min-w-0 flex-1 space-y-1">
              {selDef.detailLines.map((line, idx) => {
                const hasNumber = /\d/.test(line);
                return (
                  <p
                    key={idx}
                    className={`text-xs leading-snug ${
                      hasNumber
                        ? 'font-bold text-white'
                        : 'font-normal text-slate-300'
                    }`}
                  >
                    {line}
                  </p>
                );
              })}

              {!selStatus.owned && selStatus.lockedReason !== 'chose_other' && (
                <p className="pt-1 text-[11px] leading-snug text-slate-400">
                  {selStatus.isHalfPrice ? (
                    <span className="font-medium text-emerald-300">
                      Half price unlocked ({selStatus.currentCost} Spores)
                    </span>
                  ) : (
                    <>
                      Half price: {selDef.adaptConditionLabel} (
                      <span className="font-mono tabular-nums text-slate-300">
                        {Math.min(selStatus.progress, selStatus.target)}/
                        {selStatus.target}
                      </span>
                      )
                    </>
                  )}
                </p>
              )}
            </div>
          </div>

          {!CONFIG.playtestMinimal && (
            <p className="text-[11px] italic leading-snug text-slate-400">
              {selDef.fact}
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-2.5 lg:mt-5 lg:pt-3.5">
          {selStatus.owned ? (
            <button
              type="button"
              disabled
              className="min-h-[40px] flex-1 cursor-default whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"
            >
              Owned ✓
            </button>
          ) : (
            <button
              type="button"
              disabled={!canBuySelected}
              onClick={() => onBuyTrait(activeTrait)}
              className={`min-h-[40px] min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-xs font-bold transition ${
                canBuySelected
                  ? 'text-slate-950 hover:brightness-110 active:scale-[0.99]'
                  : 'cursor-not-allowed border border-slate-700/90 bg-slate-900/90 text-slate-400'
              }`}
              style={
                canBuySelected
                  ? { backgroundColor: selPathDef.color }
                  : undefined
              }
            >
              {mainBtnLabel}
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectPreviewTrait(activeTrait)}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-900/90 px-2.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 hover:text-white"
          >
            <Eye className="h-3.5 w-3.5" />
            Show on map
          </button>
        </div>
      </>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-1.5 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[97dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b0f17] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 px-3.5 py-2.5 sm:px-5 sm:py-3">
          <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
            Evolve
          </h2>

          <div className="flex shrink-0 items-center gap-3.5">
            <div className="flex items-baseline gap-1 font-mono text-xs font-bold tabular-nums text-yellow-200 sm:text-sm">
              <span>{gameState.resources.sugar}</span>
              <span className="font-sans text-[11px] font-medium text-yellow-200/75">
                Sugar
              </span>
            </div>

            <div className="flex items-baseline gap-1 font-mono text-xs font-bold tabular-nums text-amber-300 sm:text-sm">
              <span>{gameState.resources.spores}</span>
              <span className="font-sans text-[11px] font-medium text-amber-200/80">
                Spores
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Evolution"
              className="rounded-lg border border-slate-700/80 bg-slate-900/90 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: stacked (tree top, sheet bottom) on phone; side-by-side on lg+ */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Tree section: zero horizontal scroll, aligned tiers across all 3 columns */}
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 pt-2 pb-2 lg:px-5 lg:py-4">
            <div className="flex flex-col gap-2.5 lg:gap-3.5">
              {/* Full-width Core strip */}
              {renderCoreStrip()}

              {/* Core lock callout when no Core item is owned yet */}
              {!coreUnlocked && (
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-amber-300/90">
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>Buy a Core item first</span>
                </div>
              )}

              {/* 3 aligned columns: Spread, Invade, Endure */}
              <div
                className={`grid grid-cols-3 gap-x-1.5 sm:gap-x-3 lg:gap-x-4 ${
                  !coreUnlocked ? 'opacity-55' : ''
                }`}
              >
                {/* Row 1: Path names & win-condition subtitles */}
                {WIN_PATH_ORDER.map((pathId) => {
                  const pathDef = TRAIT_PATHS[pathId];
                  return (
                    <div
                      key={`hdr-${pathId}`}
                      className="mb-1.5 flex min-w-0 flex-col items-center text-center lg:mb-2"
                    >
                      <h3
                        className="w-full truncate text-xs font-bold tracking-tight lg:text-sm"
                        style={{ color: pathDef.color }}
                      >
                        {pathDef.name}
                      </h3>
                      <p className="line-clamp-2 text-[9.5px] leading-tight text-slate-400 lg:text-[11px]">
                        {pathDef.subtitle}
                      </p>
                    </div>
                  );
                })}

                {/* Row 2: Tier 1 traits (all 3 columns share the same row height) */}
                {WIN_PATH_ORDER.map((pathId) => {
                  const pathDef = TRAIT_PATHS[pathId];
                  return (
                    <div
                      key={`t1-${pathId}`}
                      className="flex min-w-0 flex-col items-center gap-1 lg:gap-2"
                    >
                      {pathDef.tier1.map((traitId) =>
                        renderTraitNode(traitId, pathDef.color)
                      )}
                    </div>
                  );
                })}

                {/* Row 3: Connector Tier 1 -> Tier 2 */}
                {WIN_PATH_ORDER.map((pathId) => {
                  const pathDef = TRAIT_PATHS[pathId];
                  const t1Owned = countPathTier1TraitsOwned(
                    gameState,
                    'player',
                    pathId
                  );
                  const active =
                    coreUnlocked && t1Owned >= CONFIG.tier2UnlockPerPath;
                  return (
                    <div
                      key={`c12-${pathId}`}
                      className="my-1 flex justify-center lg:my-1.5"
                      aria-hidden="true"
                    >
                      <span
                        className="h-3 w-[2px] rounded-full lg:h-4"
                        style={{
                          backgroundColor: active ? pathDef.color : '#334155',
                          opacity: active ? 0.85 : 0.7,
                        }}
                      />
                    </div>
                  );
                })}

                {/* Row 4: Tier 2 traits (all 3 columns start at the exact same height) */}
                {WIN_PATH_ORDER.map((pathId) => {
                  const pathDef = TRAIT_PATHS[pathId];
                  return (
                    <div
                      key={`t2-${pathId}`}
                      className="flex min-w-0 flex-col items-center gap-1 lg:gap-2"
                    >
                      {pathDef.tier2.map((traitId) =>
                        renderTraitNode(traitId, pathDef.color)
                      )}
                    </div>
                  );
                })}

                {/* Row 5: Connector Tier 2 -> Tier 3 Mutation */}
                {WIN_PATH_ORDER.map((pathId) => {
                  const pathDef = TRAIT_PATHS[pathId];
                  const mPath = traitPathToMutationPath(pathId);
                  const active =
                    mPath !== null &&
                    isMutationUnlocked(gameState, 'player', mPath);
                  return (
                    <div
                      key={`c23-${pathId}`}
                      className="my-1 flex justify-center lg:my-1.5"
                      aria-hidden="true"
                    >
                      <span
                        className="h-3 w-[2px] rounded-full lg:h-4"
                        style={{
                          backgroundColor: active ? pathDef.color : '#334155',
                          opacity: active ? 0.85 : 0.7,
                        }}
                      />
                    </div>
                  );
                })}

                {/* Row 6: Tier 3 repeatable Mutations (all 3 columns start at the exact same height) */}
                {WIN_PATH_ORDER.map((pathId) => {
                  const pathDef = TRAIT_PATHS[pathId];
                  const mPath = traitPathToMutationPath(pathId);
                  return (
                    <div
                      key={`t3-${pathId}`}
                      className="flex min-w-0 flex-col items-center"
                    >
                      {mPath && renderMutationNode(mPath, pathDef.color)}
                    </div>
                  );
                })}
              </div>

              <p className="pt-0.5 text-center text-[10px] text-slate-400 lg:pt-1 lg:text-xs">
                Filled = yours · Outline = can buy · Faded = locked
              </p>
            </div>
          </div>

          {/* Detail sheet: compact bottom sheet on phone, right sidebar on lg+ */}
          <aside
            className="flex max-h-[42dvh] shrink-0 flex-col justify-between overflow-y-auto border-t-2 bg-[#0e1421] px-3.5 py-3 lg:max-h-none lg:w-[350px] lg:border-t-0 lg:border-l-2 lg:p-5"
            style={{ borderColor: activeAccentColor }}
          >
            {renderDetailSheet()}
          </aside>
        </div>
      </div>
    </div>
  );
};
