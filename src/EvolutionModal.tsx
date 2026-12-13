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
  Lock,
  MoveUpRight,
  Network,
  Pickaxe,
  Plus,
  Radar,
  Repeat,
  Shield,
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
  TRAIT_PATHS,
  TRAIT_PATH_ORDER,
  TraitId,
  TraitPath,
  canBuyEnzymeForColony,
  countPathTier1TraitsOwned,
  getEnzymesBoughtThisTurn,
  getTraitStatusInfo,
  hasColonyEnzyme,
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
  onClose: () => void;
}

type SelectedItem =
  | { kind: 'trait'; id: TraitId }
  | { kind: 'enzyme'; id: EnzymeId };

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
};

const HEX_CLIP =
  'polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)';

function findDefaultSelectedTrait(gameState: GameState): TraitId {
  for (const pathId of TRAIT_PATH_ORDER) {
    const pathDef = TRAIT_PATHS[pathId];
    for (const traitId of [...pathDef.tier1, ...pathDef.tier2]) {
      const status = getTraitStatusInfo(gameState, 'player', traitId);
      if (status.affordable) return traitId;
    }
  }
  return TRAIT_PATHS[TRAIT_PATH_ORDER[0]].tier1[0];
}

interface HexBadgeProps {
  iconName: string;
  color: string;
  state: 'owned' | 'can_buy' | 'unaffordable' | 'locked';
  selected?: boolean;
  size: 'sm' | 'md' | 'lg';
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
      ? { w: 56, h: 48, icon: 22 }
      : size === 'md'
        ? { w: 46, h: 40, icon: 18 }
        : { w: 40, h: 34, icon: 15 };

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
      {/* Crisp outer selection ring (kept full opacity so selected locked hexes still read clearly) */}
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
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Hexagon fill + uniform-width CSS clip-path outline */}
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

interface MiniEnzymeHexProps {
  color: string;
  owned: boolean;
  affordable: boolean;
  selected: boolean;
}

const MiniEnzymeHex: React.FC<MiniEnzymeHexProps> = ({
  color,
  owned,
  affordable,
  selected,
}) => {
  const opacityClass = owned || affordable ? 'opacity-100' : 'opacity-40';

  return (
    <span className="relative inline-flex h-[24px] w-[26px] items-center justify-center lg:h-[30px] lg:w-[32px]">
      {selected && (
        <svg
          viewBox="0 0 108 94"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <polygon
            points="28,3 80,3 105,47 80,91 28,91 3,47"
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeLinejoin="round"
          />
        </svg>
      )}
      <span
        className={`inline-flex h-[18px] w-[20px] items-center justify-center transition-opacity lg:h-[22px] lg:w-[25px] ${opacityClass}`}
        style={{
          clipPath: HEX_CLIP,
          backgroundColor: color,
        }}
      >
        <span
          className="flex h-[14px] w-[16px] items-center justify-center lg:h-[18px] lg:w-[21px]"
          style={{
            clipPath: HEX_CLIP,
            backgroundColor: owned ? color : '#0d1320',
          }}
        >
          {owned ? (
            <Check
              className="h-2.5 w-2.5 lg:h-3 lg:w-3"
              style={{ color: '#0b0f17' }}
              strokeWidth={3}
            />
          ) : (
            <span
              className="h-1.5 w-1.5 rounded-full lg:h-2 lg:w-2"
              style={{
                backgroundColor: color,
                opacity: affordable ? 0.95 : 0.55,
              }}
            />
          )}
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
  onClose,
}) => {
  const [selectedItem, setSelectedItem] = useState<SelectedItem | null>(null);

  const activeItem: SelectedItem = useMemo(
    () =>
      selectedItem ?? {
        kind: 'trait',
        id: findDefaultSelectedTrait(gameState),
      },
    [selectedItem, gameState]
  );

  // Existing compact live map preview bar when "Show on map" is tapped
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
    if (
      status.lockedReason === 'need_tier1' ||
      status.lockedReason === 'chose_other'
    ) {
      return 'locked';
    }
    if (status.affordable) return 'can_buy';
    return 'unaffordable';
  };

  const renderHexNode = (traitId: TraitId, pathColor: string) => {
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
        {/* Phone/tablet hex (40x34) */}
        <span className="lg:hidden">
          <HexBadge
            iconName={def.icon}
            color={pathColor}
            state={visualState}
            selected={isSelected}
            size="sm"
          />
        </span>
        {/* Desktop hex (56x48) */}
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
          className={`mt-0.5 line-clamp-2 max-w-[92px] text-[10.5px] leading-[1.15] lg:mt-1 lg:max-w-[120px] lg:text-[11px] ${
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

  const renderEnzymesRow = () => {
    return (
      <div className="mt-1.5 flex w-full flex-col items-center rounded-lg border border-slate-800/90 bg-slate-900/55 px-1 py-1.5 lg:mt-2 lg:px-1.5 lg:py-2">
        <div className="flex w-full items-center justify-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400 lg:text-[10px]">
          <span>Enzymes</span>
          <span className="font-mono text-amber-300/90">
            {CONFIG.enzymeCost}S
          </span>
        </div>
        <div className="mt-1 grid grid-cols-2 gap-x-1.5 gap-y-1 sm:grid-cols-4 sm:gap-x-0.5 lg:gap-x-1">
          {ENZYME_ORDER.map((enzymeId) => {
            const def = CONFIG.enzymes[enzymeId];
            const owned = hasColonyEnzyme(gameState, 'player', enzymeId);
            const affordable =
              !owned &&
              !isRivalThinking &&
              canBuyEnzymeForColony(gameState, 'player', enzymeId);
            const isSelected =
              activeItem.kind === 'enzyme' && activeItem.id === enzymeId;

            return (
              <button
                key={enzymeId}
                type="button"
                onClick={() =>
                  setSelectedItem({ kind: 'enzyme', id: enzymeId })
                }
                aria-pressed={isSelected}
                aria-label={`${def.name} (${CONFIG.enzymeCost} Sugar)`}
                title={`${def.name} · ${CONFIG.enzymeCost} Sugar`}
                className="flex flex-col items-center rounded p-0.5 transition-transform focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 active:scale-[0.95]"
              >
                <MiniEnzymeHex
                  color={def.color}
                  owned={owned}
                  affordable={affordable}
                  selected={isSelected}
                />
                <span
                  className={`mt-0.5 font-mono text-[9px] leading-none tabular-nums lg:text-[10px] ${
                    owned
                      ? 'font-bold text-emerald-300'
                      : affordable
                        ? 'font-semibold text-amber-200'
                        : 'text-slate-500'
                  }`}
                >
                  {owned ? '✓' : CONFIG.enzymeCost}
                </span>
              </button>
            );
          })}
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
    const connectorActive = tier2Unlocked || Boolean(chosenTier2);

    return (
      <div key={pathId} className="flex min-w-0 flex-col items-center">
        {/* Path heading */}
        <h3
          className="mb-1.5 w-full truncate text-center text-[11px] font-bold tracking-tight lg:mb-2.5 lg:text-xs"
          style={{ color: pathDef.color }}
        >
          {pathDef.name}
        </h3>

        {/* Tier 1 traits */}
        <div className="flex w-full flex-col items-center gap-1.5 lg:gap-2.5">
          {pathDef.tier1.map((traitId) =>
            renderHexNode(traitId, pathDef.color)
          )}
        </div>

        {/* Enzymes row under Tier 1 in Digestion path */}
        {pathId === 'digestion' && renderEnzymesRow()}

        {/* Short vertical tier connector */}
        <div
          className="my-1.5 h-3.5 w-[2px] rounded-full lg:my-2 lg:h-5"
          style={{
            backgroundColor: connectorActive ? pathDef.color : '#334155',
            opacity: connectorActive ? 0.85 : 0.7,
          }}
          aria-hidden="true"
        />

        {/* Tier 2 traits */}
        <div className="flex w-full flex-col items-center gap-1.5 lg:gap-2.5">
          {pathDef.tier2.map((traitId) =>
            renderHexNode(traitId, pathDef.color)
          )}
        </div>
      </div>
    );
  };

  // Compute detail sheet content based on selected trait vs enzyme
  const isEnzymeSelected = activeItem.kind === 'enzyme';
  const activeAccentColor = isEnzymeSelected
    ? CONFIG.enzymes[activeItem.id].color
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

      let btnLabel = `Release · ${CONFIG.enzymeCost} Sugar`;
      if (owned) {
        btnLabel = 'Owned ✓';
      } else if (limitReached) {
        btnLabel = '1 enzyme per turn (used)';
      } else if (gameState.resources.sugar < CONFIG.enzymeCost) {
        btnLabel = `Need ${CONFIG.enzymeCost} Sugar`;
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
                  Enzyme · {CONFIG.enzymeCost} Sugar
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-bold leading-snug text-white">
                {enzDef.shortText}
              </p>
              <p className="text-[11px] leading-snug text-slate-400">
                Max 1 enzyme per turn · paid in Sugar (not a trait).
              </p>
            </div>

            <p className="text-[11px] italic leading-snug text-slate-400">
              {enzDef.fact}
            </p>
          </div>

          <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-2.5 lg:mt-5 lg:pt-3.5">
            {owned ? (
              <button
                type="button"
                disabled
                className="flex-1 cursor-default whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"
              >
                Owned ✓
              </button>
            ) : (
              <button
                type="button"
                disabled={!canBuy}
                onClick={() => onBuyEnzyme(activeItem.id)}
                className={`min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-xs font-bold transition ${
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

    const activeTrait = activeItem.id;
    const selDef = CONFIG.traits[activeTrait];
    const selPathDef = TRAIT_PATHS[selDef.path];
    const selStatus = getTraitStatusInfo(gameState, 'player', activeTrait);
    const selVisualState = getVisualState(activeTrait);
    const canBuySelected = selStatus.affordable && !isRivalThinking;

    let mainBtnLabel = `Evolve · ${selStatus.currentCost} Spores`;
    if (selStatus.owned) {
      mainBtnLabel = 'Owned ✓';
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
          {/* Row 1: big hex + trait name + shortText in path color */}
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

          {/* Row 2: TraitDiagram left + detailLines & half-price status right */}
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
                      Half price unlocked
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

          {/* Row 3: real biology fact */}
          <p className="text-[11px] italic leading-snug text-slate-400">
            {selDef.fact}
          </p>
        </div>

        {/* Row 4: action buttons */}
        <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-2.5 lg:mt-5 lg:pt-3.5">
          {selStatus.owned ? (
            <button
              type="button"
              disabled
              className="flex-1 cursor-default whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"
            >
              Owned ✓
            </button>
          ) : (
            <button
              type="button"
              disabled={!canBuySelected}
              onClick={() => onBuyTrait(activeTrait)}
              className={`min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-xs font-bold transition ${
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
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-900/90 px-2.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 hover:text-white"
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

          <div className="flex shrink-0 items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-500/10 px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-yellow-200">
              <span>{gameState.resources.sugar}</span>
              <span className="font-sans text-[11px] font-semibold text-yellow-200/80">
                Sugar
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/12 px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-amber-300">
              <span>{gameState.resources.spores}</span>
              <span className="font-sans text-[11px] font-semibold text-amber-200/85">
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

        {/* Body: stacked (tree top, sheet bottom) on phone; side-by-side (tree left, sheet right) on lg+ */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Tree section — never scrolls horizontally; fits phone without scrolling */}
          <div className="flex shrink-0 flex-col justify-between px-2 pt-2.5 pb-2 lg:flex-1 lg:justify-center lg:px-5 lg:py-4">
            <div className="grid grid-cols-4 gap-1 sm:gap-2 lg:gap-4">
              {TRAIT_PATH_ORDER.map((pathId) => renderPathColumn(pathId))}
            </div>

            <p className="mt-2 text-center text-[10.5px] text-slate-400 lg:mt-4 lg:text-xs">
              Filled = yours · Outline = can buy · Faded = locked
            </p>
          </div>

          {/* Detail sheet: bottom on phone, right sidebar on lg+ */}
          <aside
            className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto border-t-2 bg-[#0e1421] px-3.5 py-3 lg:w-[350px] lg:flex-none lg:border-t-0 lg:border-l-2 lg:p-5"
            style={{ borderColor: activeAccentColor }}
          >
            {renderDetailSheet()}
          </aside>
        </div>
      </div>
    </div>
  );
};
