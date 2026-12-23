import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cable,
  ChevronsRight,
  CircleDot,
  CupSoda,
  Droplet,
  DropletOff,
  Egg,
  Eye,
  Grid2x2,
  Layers,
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
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  CONFIG,
  ENZYME_ORDER,
  EnzymeId,
  GameState,
  MutationPath,
  TRAIT_PATHS,
  TraitId,
  WIN_PATH_ORDER,
  WinTraitPath,
  canBuyEnzymeForColony,
  canBuyMutationForColony,
  countPathTier1TraitsOwned,
  getColonyScoreBreakdown,
  getEnzymesBoughtThisTurn,
  getHabitableControlSummary,
  getDominationFraction,
  getMapTypeDefinition,
  getMutationCost,
  getMutationLevel,
  getMutationsBoughtThisTurn,
  getTerrainDefinition,
  getTraitStatusInfo,
  hasColonyCoreUnlocked,
  hasColonyEnzyme,
  hexDistance,
  isMutationUnlocked,
  mutationPathToTraitPath,
  traitPathToMutationPath,
  getEnzymeCost,
} from './rules';
import { TraitDiagram } from './TraitDiagram';
import { Amount, Glyph, HexPip, RESOURCE_ORDER, ResourceIcon, RichText } from './icons';
import {
  EvolutionItem,
  readConquest,
  readPlayerNet,
  readPurchaseImpact,
} from './readouts';

interface EvolutionModalProps {
  gameState: GameState;
  isRivalThinking: boolean;
  /** Opens with this node's details showing (used by UNLOCK on a locked hex). */
  initialItem?: EvolutionItem | null;
  previewTrait: TraitId | null;
  previewSummary: string | null;
  onSelectPreviewTrait: (trait: TraitId | null) => void;
  onBuyTrait: (trait: TraitId) => void;
  onBuyEnzyme: (enzyme: EnzymeId) => void;
  onBuyMutation: (path: MutationPath) => void;
  /** Said once: why the other prices went up. */
  note?: string | null;
  onClose: () => void;
}

type NodeState = 'owned' | 'can_buy' | 'unaffordable' | 'locked';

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

/** Traits whose rules text reads like a formula, said plainly. */
const PLAIN_LINES: Partial<Record<TraitId, readonly string[]>> = {
  apical_growth: ['Your hexes just behind the border push harder'],
  fairy_ring: ['Even hexes three steps back push'],
  osmotic_yeast: ['Hexes your Leech touches give almost nothing'],
  dimorphic_switch: ['One more yeast', 'The first is free to keep and bites harder'],
  melanin_wall: ['The rival needs far more hexes around yours to take it'],
};
const PLAIN_LABELS: Partial<Record<TraitId, string>> = {
  apical_growth: 'Push harder',
  osmotic_yeast: 'Leech drains more',
  dimorphic_switch: 'One more yeast',
  fairy_ring: 'Push from afar',
};

const HEX_PATH = 'M30 3 55 17.5v29L30 61 5 46.5v-29Z';

/** A cell of the colony: full = yours, glowing = can be bought, hollow = too expensive, dark = locked. */
const Cell: React.FC<{
  state: NodeState;
  color: string;
  selected: boolean;
  size?: number;
  food?: string;
  children?: React.ReactNode;
}> = ({ state, color, selected, size = 54, food, children }) => {
  const owned = state === 'owned';
  const buy = state === 'can_buy';
  const locked = state === 'locked';
  const fill = food
    ? food
    : owned
      ? color
      : buy
        ? `color-mix(in srgb, ${color} 26%, #0d1316)`
        : '#0d1316';
  return (
    <span
      className="relative inline-flex items-center justify-center"
      style={{
        width: size,
        height: size * 1.07,
        filter: buy ? `drop-shadow(0 0 9px ${color}bb)` : undefined,
      }}
    >
      <svg viewBox="0 0 60 64" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {selected && (
          <path d={HEX_PATH} fill="none" stroke="#fff" strokeWidth="8" strokeLinejoin="round" />
        )}
        <path
          d={HEX_PATH}
          fill={fill}
          fillOpacity={food && !owned ? (locked ? 0.25 : buy ? 0.62 : 0.32) : 1}
          stroke={locked ? '#4d5c58' : color}
          strokeOpacity={owned || buy ? 1 : locked ? 1 : 0.75}
          strokeWidth={owned || buy ? 4 : 2.6}
          strokeDasharray={locked ? '5 5' : undefined}
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="relative flex"
        style={{ color: owned ? '#0a0f11' : locked ? '#8b9b96' : food ? '#fff' : color }}
      >
        {children}
      </span>
      {owned && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#eafff7] text-[#0a3b2e]">
          <Glyph id="check" size={13} stroke={3.4} />
        </span>
      )}
    </span>
  );
};

const NodeButton: React.FC<{
  label: string;
  state: NodeState;
  color: string;
  cost: number | null;
  selected: boolean;
  food?: string;
  size?: number;
  icon: React.ReactNode;
  extra?: React.ReactNode;
  onPress: () => void;
}> = ({ label, state, color, cost, selected, food, size, icon, extra, onPress }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onPress();
    }}
    aria-pressed={selected}
    data-node-state={state}
    className="press flex w-full min-w-0 flex-col items-center px-0.5 py-1 text-center"
  >
    <Cell state={state} color={color} selected={selected} food={food} size={size}>
      {icon}
    </Cell>
    <span
      className={`mt-1 text-[12px] font-bold leading-[1.18] ${
        selected || state === 'can_buy' || state === 'owned'
          ? 'text-white'
          : state === 'locked'
            ? 'text-[#90a09a]'
            : 'text-[color:var(--ink-soft)]'
      }`}
    >
      <RichText text={label} size={12} />
    </span>
    {extra}
    {cost !== null && state !== 'owned' && (
      <span
        className={`mt-0.5 text-[13px] font-extrabold ${
          state === 'can_buy' ? 'text-white' : 'text-[#93a49d]'
        }`}
      >
        {state === 'locked' ? (
          <span className="inline-flex items-center gap-1">
            <Glyph id="lock" size={12} stroke={2.4} />
            <Amount id="spores" value={cost} size={12} />
          </span>
        ) : (
          <Amount id="spores" value={cost} size={12} />
        )}
      </span>
    )}
  </button>
);

/** How far each way of winning has come, so a path always reads as a goal. */
function readRoutes(state: GameState): Record<WinTraitPath, { fill: number; text: string }> {
  const control = getHabitableControlSummary(state.hexes, state.mapType);
  const goal = Math.ceil(
    control.totalHabitable * getDominationFraction(state.mapType, control.totalHabitable)
  );
  let away = Infinity;
  for (const h of state.hexes.values()) {
    if (h.owner === 'player') away = Math.min(away, hexDistance(h, state.rival.capitalCoord));
  }
  const span = Math.max(2, hexDistance(state.playerCapitalCoord, state.rival.capitalCoord));
  const siege = readConquest(state, state.rival.capitalKey);
  const you = getColonyScoreBreakdown(state, 'player').total;
  const rival = getColonyScoreBreakdown(state, 'rival').total;
  return {
    mycelium: {
      fill: control.playerHabitable / Math.max(1, goal),
      text: `${control.playerHabitable} of ${goal} hexes`,
    },
    fermentation: {
      fill: away <= 1 && siege ? 0.7 + 0.3 * Math.min(1, siege.push / siege.need) : 0.7 * (1 - away / span),
      text: away <= 1 ? 'at its Capital' : `Capital ${away} away`,
    },
    chemistry: {
      fill: you / Math.max(1, you + rival),
      text: `${you} v ${rival} points`,
    },
  };
}

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  gameState,
  isRivalThinking,
  initialItem = null,
  previewTrait,
  previewSummary,
  onSelectPreviewTrait,
  onBuyTrait,
  onBuyEnzyme,
  onBuyMutation,
  note = null,
  onClose,
}) => {
  const [item, setItem] = useState<EvolutionItem | null>(initialItem);
  const treeRef = useRef<HTMLDivElement | null>(null);
  const coreUnlocked = hasColonyCoreUnlocked(gameState, 'player');
  const routes = useMemo(() => readRoutes(gameState), [gameState]);
  const net = useMemo(() => readPlayerNet(gameState), [gameState]);

  // Keep the tapped cell in view when its details take the lower part of the screen
  useEffect(() => {
    if (!item) return;
    const id = requestAnimationFrame(() => {
      treeRef.current
        ?.querySelector('[aria-pressed="true"]')
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(id);
  }, [item]);

  const traitState = (id: TraitId): NodeState => {
    const s = getTraitStatusInfo(gameState, 'player', id);
    return s.owned ? 'owned' : s.locked ? 'locked' : s.affordable ? 'can_buy' : 'unaffordable';
  };
  const isItem = (kind: EvolutionItem['kind'], id: string) =>
    item !== null && item.kind === kind && item.id === id;
  const pick = (next: EvolutionItem) =>
    setItem((cur) => (cur && cur.kind === next.kind && cur.id === next.id ? null : next));

  if (previewTrait) {
    const def = CONFIG.traits[previewTrait];
    const path = TRAIT_PATHS[def.path];
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="agar rise-in pointer-events-auto flex w-full max-w-md items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-[16px] font-extrabold" style={{ color: path.color }}>
              {def.name}
            </h3>
            {previewSummary && (
              <p className="mt-0.5 text-[13px] font-semibold leading-snug text-white">
                <RichText text={previewSummary} />
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setItem({ kind: 'trait', id: previewTrait });
              onSelectPreviewTrait(null);
            }}
            className="press blob-btn act-off h-12 shrink-0 px-5 text-[14px] font-extrabold text-white"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  const renderTrait = (id: TraitId, color: string, label?: string) => {
    const def = CONFIG.traits[id];
    const Icon = TRAIT_ICONS[def.icon] ?? Zap;
    return (
      <NodeButton
        key={id}
        label={label ?? PLAIN_LABELS[id] ?? def.shortText}
        state={traitState(id)}
        color={color}
        cost={getTraitStatusInfo(gameState, 'player', id).currentCost}
        selected={isItem('trait', id)}
        icon={<Icon size={23} strokeWidth={2.3} />}
        onPress={() => pick({ kind: 'trait', id })}
      />
    );
  };

  const enzymeState = (id: EnzymeId): NodeState =>
    hasColonyEnzyme(gameState, 'player', id)
      ? 'owned'
      : !isRivalThinking && canBuyEnzymeForColony(gameState, 'player', id)
        ? 'can_buy'
        : 'unaffordable';

  const renderMutation = (id: MutationPath, color: string) => {
    const def = CONFIG.mutations[id];
    const Icon = TRAIT_ICONS[def.icon] ?? Zap;
    const level = getMutationLevel(gameState, 'player', id);
    const maxed = level >= CONFIG.mutationMaxLevel;
    const state: NodeState = maxed
      ? 'owned'
      : !isMutationUnlocked(gameState, 'player', id)
        ? 'locked'
        : canBuyMutationForColony(gameState, 'player', id)
          ? 'can_buy'
          : 'unaffordable';
    return (
      <NodeButton
        label={def.shortText.replace(' per level', '')}
        state={state}
        color={color}
        cost={maxed ? null : getMutationCost(level)}
        selected={isItem('mutation', id)}
        icon={<Icon size={23} strokeWidth={2.3} />}
        extra={
          <span className="mt-1 flex gap-1" aria-label={`Level ${level} of ${CONFIG.mutationMaxLevel}`}>
            {Array.from({ length: CONFIG.mutationMaxLevel }).map((_, i) => (
              <HexPip key={i} size={10} filled={i < level} color={color} />
            ))}
          </span>
        }
        onPress={() => pick({ kind: 'mutation', id })}
      />
    );
  };

  /** The gate between two tiers: two cells to fill before the next tier opens. */
  const renderGate = (pathId: WinTraitPath) => {
    const color = TRAIT_PATHS[pathId].color;
    const have = Math.min(
      CONFIG.tier2UnlockPerPath,
      countPathTier1TraitsOwned(gameState, 'player', pathId)
    );
    return (
      <div
        className="flex items-center justify-center gap-1.5 py-1"
        aria-label={`${have} of ${CONFIG.tier2UnlockPerPath} owned to open the next step`}
      >
        <span className="h-px w-5" style={{ backgroundColor: `${color}66` }} />
        {Array.from({ length: CONFIG.tier2UnlockPerPath }).map((_, i) => (
          <HexPip key={i} size={12} filled={i < have} color={color} />
        ))}
        <span className="h-px w-5" style={{ backgroundColor: `${color}66` }} />
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="evolve-title"
      className="dish-bg fixed inset-0 z-50 flex flex-col text-[color:var(--ink)]"
    >
      <div className="mx-auto flex w-full max-w-2xl shrink-0 items-center gap-3 pl-4 pr-1.5 pt-[max(4px,env(safe-area-inset-top))]">
        <h2 id="evolve-title" className="text-[22px] font-extrabold tracking-tight text-white">
          Evolve
        </h2>
        <span className="ml-auto flex items-baseline gap-1.5 text-[18px] font-extrabold tabular-nums text-white">
          <Amount id="spores" value={gameState.resources.spores} size={19} />
          <span className="text-[13px] font-bold text-[#d9b8ff]">
            {net.spores >= 0 ? '+' : '−'}
            {Math.abs(net.spores)} a turn
          </span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Evolution"
          className="press flex h-12 w-12 items-center justify-center text-white"
        >
          <Glyph id="close" size={22} stroke={2.4} />
        </button>
      </div>

      <div
        ref={treeRef}
        onClick={() => setItem(null)}
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-6"
      >
        <div className="mx-auto max-w-2xl">
          <section
            className="rounded-[26px] border px-1 pb-1.5 pt-2.5"
            style={{
              borderColor: coreUnlocked ? 'rgba(203,238,224,0.12)' : 'rgba(251,191,36,0.6)',
              backgroundColor: 'rgba(251,191,36,0.05)',
            }}
          >
            <h3 className="flex items-baseline gap-2 px-2.5 text-[15px] font-extrabold text-[#fbbf24]">
              {TRAIT_PATHS.digestion.name}
              {!coreUnlocked && (
                <span className="text-[13px] font-semibold text-[color:var(--ink-soft)]">
                  any one opens the paths below
                </span>
              )}
            </h3>
            <div className="mt-1 grid grid-cols-5">
              {TRAIT_PATHS.digestion.tier1.map((id) =>
                renderTrait(id, TRAIT_PATHS.digestion.color, 'Crumb')
              )}
              {ENZYME_ORDER.map((id) => {
                const def = CONFIG.enzymes[id];
                return (
                  <NodeButton
                    key={id}
                    label={ENZYME_SHORT_LABELS[id]}
                    state={enzymeState(id)}
                    color={def.color}
                    food={getTerrainDefinition(def.terrain).color}
                    cost={getEnzymeCost(gameState, 'player')}
                    selected={isItem('enzyme', id)}
                    icon={<Glyph id="flask" size={22} stroke={2.2} />}
                    onPress={() => pick({ kind: 'enzyme', id })}
                  />
                );
              })}
            </div>
          </section>

          <div className="mt-3 grid grid-cols-3 gap-x-1.5">
            {WIN_PATH_ORDER.map((pathId) => {
              const path = TRAIT_PATHS[pathId];
              const route = routes[pathId];
              const mutation = traitPathToMutationPath(pathId);
              return (
                <section
                  key={pathId}
                  aria-label={`${path.name}: ${path.subtitle}`}
                  className="flex min-w-0 flex-col items-center rounded-[22px] px-0.5 pb-3 pt-2.5"
                  style={{
                    background: `linear-gradient(180deg, ${path.color}1f 0%, ${path.color}08 40%, transparent 100%)`,
                  }}
                >
                  <h3 className="text-[16px] font-extrabold leading-none" style={{ color: path.color }}>
                    {path.name}
                  </h3>
                  <span className="mt-2 h-[7px] w-[84%] overflow-hidden rounded-full bg-black/60">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${Math.max(3, Math.min(1, route.fill) * 100)}%`,
                        backgroundColor: path.color,
                      }}
                    />
                  </span>
                  <span className="mb-1.5 mt-1.5 whitespace-nowrap text-[12px] font-bold tabular-nums text-[color:var(--ink-soft)]">
                    {route.text}
                  </span>
                  {path.tier1.map((id) => renderTrait(id, path.color))}
                  <div className="mt-auto w-full">
                    {renderGate(pathId)}
                    {path.tier2.map((id) => renderTrait(id, path.color))}
                    {mutation && renderMutation(mutation, path.color)}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>

      {note && (
        <p
          role="status"
          data-evolve-note=""
          className="rise-in mx-auto w-full max-w-2xl shrink-0 px-5 py-2 text-center text-[13px] font-semibold leading-snug text-[color:var(--ink)]"
        >
          <RichText text={note} size={13} />
        </p>
      )}
      {item && (
        <DetailSheet
          key={`${item.kind}:${item.id}`}
          item={item}
          gameState={gameState}
          isRivalThinking={isRivalThinking}
          coreUnlocked={coreUnlocked}
          onBuy={() => {
            if (item.kind === 'trait') onBuyTrait(item.id);
            else if (item.kind === 'enzyme') onBuyEnzyme(item.id);
            else onBuyMutation(item.id);
          }}
          onShowOnMap={
            item.kind === 'trait' ? () => onSelectPreviewTrait(item.id) : undefined
          }
          onClose={() => setItem(null)}
        />
      )}
    </div>
  );
};

const DetailSheet: React.FC<{
  item: EvolutionItem;
  gameState: GameState;
  isRivalThinking: boolean;
  coreUnlocked: boolean;
  onBuy: () => void;
  onShowOnMap?: () => void;
  onClose: () => void;
}> = ({ item, gameState, isRivalThinking, coreUnlocked, onBuy, onShowOnMap, onClose }) => {
  const spores = gameState.resources.spores;
  let name = '';
  let color = '#fff';
  let lines: readonly string[] = [];
  let owned = false;
  let cost = 0;
  let canBuy = false;
  let blocked: string | null = null;
  let half: { label: string; progress: number; target: number; active: boolean } | null = null;

  if (item.kind === 'trait') {
    const def = CONFIG.traits[item.id];
    const s = getTraitStatusInfo(gameState, 'player', item.id);
    name = def.name;
    color = TRAIT_PATHS[def.path].color;
    lines = PLAIN_LINES[item.id] ?? def.detailLines;
    owned = s.owned;
    cost = s.currentCost;
    canBuy = s.affordable;
    if (s.lockedReason === 'need_core') blocked = 'Core first';
    else if (s.lockedReason === 'need_tier1')
      blocked = `Needs ${s.unlockTarget} above it (${s.tier1OwnedCount} now)`;
    else if (s.lockedReason === 'chose_other' && s.lockedByTrait)
      blocked = `You chose ${CONFIG.traits[s.lockedByTrait].name}`;
    if (!s.owned && s.lockedReason !== 'chose_other') {
      half = {
        label: def.adaptConditionLabel,
        progress: Math.min(s.progress, s.target),
        target: s.target,
        active: s.isHalfPrice,
      };
    }
  } else if (item.kind === 'enzyme') {
    const def = CONFIG.enzymes[item.id];
    name = def.name;
    color = def.color;
    lines = [def.shortText.replace(/\.$/, '')];
    owned = hasColonyEnzyme(gameState, 'player', item.id);
    cost = getEnzymeCost(gameState, 'player');
    canBuy = canBuyEnzymeForColony(gameState, 'player', item.id);
    if (!owned && getEnzymesBoughtThisTurn(gameState, 'player') >= CONFIG.enzymesPerTurn) {
      blocked = 'One food a turn';
    }
  } else {
    const def = CONFIG.mutations[item.id];
    const level = getMutationLevel(gameState, 'player', item.id);
    name = level > 0 ? `${def.name} ${level}` : def.name;
    color = TRAIT_PATHS[mutationPathToTraitPath(item.id)].color;
    lines = [def.effectPerLevel];
    owned = level >= CONFIG.mutationMaxLevel;
    cost = getMutationCost(level);
    canBuy = canBuyMutationForColony(gameState, 'player', item.id);
    if (!coreUnlocked) blocked = 'Core first';
    else if (!isMutationUnlocked(gameState, 'player', item.id))
      blocked = `Needs ${CONFIG.tier2UnlockPerPath} above it`;
    else if (!owned && getMutationsBoughtThisTurn(gameState, 'player') >= CONFIG.mutationsPerTurn)
      blocked = 'One a turn';
  }
  canBuy = canBuy && !isRivalThinking;

  const impact = useMemo(
    () => (owned ? null : readPurchaseImpact(gameState, item)),
    [owned, gameState, item]
  );
  const incomeParts = impact ? RESOURCE_ORDER.filter((r) => impact.income[r] !== 0) : [];
  const nowParts: React.ReactNode[] = [];
  if (impact) {
    for (const r of incomeParts) {
      nowParts.push(
        <span key={r} className="inline-flex items-center gap-1 whitespace-nowrap">
          <Amount id={r} value={impact.income[r]} signed size={16} /> a turn
        </span>
      );
    }
    if (impact.newClaims > 0)
      nowParts.push(
        <span key="claims">
          +{impact.newClaims} {impact.newClaims === 1 ? 'hex' : 'hexes'} to claim
        </span>
      );
    if (impact.newConquests > 0)
      nowParts.push(
        <span key="conq">
          +{impact.newConquests} rival {impact.newConquests === 1 ? 'hex' : 'hexes'} to take
        </span>
      );
    if (impact.claimSaving > 0)
      nowParts.push(
        <span key="save" className="inline-flex items-center gap-1">
          Claims cost <Amount id="sugar" value={impact.claimSaving} size={15} /> less
        </span>
      );
    if (nowParts.length === 0 && item.kind === 'enzyme')
      nowParts.push(<span key="none">none in reach yet</span>);
  }

  return (
    <div
      role="region"
      aria-label={name}
      data-evolve-detail=""
      className="agar rise-in mx-auto max-h-[52dvh] w-[calc(100%-12px)] max-w-2xl shrink-0 overflow-y-auto px-4 pb-3.5 pt-3"
      style={{
        marginBottom: 'max(6px, env(safe-area-inset-bottom))',
        borderColor: `color-mix(in srgb, ${color} 60%, transparent)`,
      }}
    >
      <div className="flex items-start gap-2">
        <h3 className="flex-1 text-[19px] font-extrabold leading-tight" style={{ color }}>
          {name}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="press -mr-3 -mt-2 flex h-11 w-11 items-center justify-center text-[color:var(--ink-soft)]"
        >
          <Glyph id="close" size={18} />
        </button>
      </div>

      <div className="flex items-start gap-3">
        {item.kind === 'trait' && <TraitDiagram traitId={item.id} color={color} />}
        <div className="min-w-0 flex-1 space-y-1">
          {lines.map((l) => (
            <p key={l} className="text-[15px] font-semibold leading-snug text-white">
              <RichText text={l} size={15} />
            </p>
          ))}
          {nowParts.length > 0 && (
            <p
              data-impact=""
              className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-1 text-[15px] font-extrabold text-[color:var(--mold-text)]"
            >
              <span className="text-[13px] font-bold text-[color:var(--ink-dim)]">Now</span>
              {nowParts}
            </p>
          )}
        </div>
      </div>

      {half && (
        <div className="mt-2.5 flex items-center gap-2 text-[13px] font-semibold leading-snug text-[color:var(--ink-soft)]">
          {half.active ? (
            <span className="flex items-center gap-1.5 font-extrabold text-[#8df0c2]">
              Half price <Glyph id="check" size={15} stroke={3} />
            </span>
          ) : (
            <>
              <span className="min-w-0 flex-1">
                Half price: <RichText text={half.label} />
              </span>
              <span className="h-[6px] w-14 shrink-0 overflow-hidden rounded-full bg-black/60">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${(half.progress / half.target) * 100}%`, backgroundColor: color }}
                />
              </span>
              <span className="shrink-0 font-extrabold tabular-nums text-white">
                {half.progress}/{half.target}
              </span>
            </>
          )}
        </div>
      )}

      <div className="mt-3 flex items-stretch gap-2">
        {onShowOnMap && (
          <button
            type="button"
            onClick={onShowOnMap}
            aria-label="Show on map"
            className="press blob-btn act-off flex h-[52px] w-[60px] items-center justify-center text-white"
          >
            <Eye size={22} />
          </button>
        )}
        <button
          type="button"
          data-action="evolve"
          onClick={onBuy}
          disabled={!canBuy}
          className={`press blob-btn flex h-[52px] flex-1 items-center justify-center gap-2.5 text-[16px] font-extrabold ${
            canBuy ? '' : 'act-off'
          }`}
          style={
            canBuy
              ? {
                  color: '#0a0f11',
                  background: `radial-gradient(90% 90% at 26% 8%, rgba(255,255,255,0.42) 0%, transparent 55%), ${color}`,
                  boxShadow: `inset 0 -8px 14px -8px rgba(0,0,0,0.38), 0 8px 22px -10px ${color}`,
                }
              : undefined
          }
        >
          {owned ? (
            <>
              <Glyph id="check" size={18} stroke={3} /> Yours
            </>
          ) : blocked ? (
            <>
              <Glyph id="lock" size={16} /> {blocked}
            </>
          ) : canBuy ? (
            <>
              Evolve
              <span className="inline-flex rounded-full bg-black/80 px-2.5 py-1 text-[15px] text-white">
                <Amount id="spores" value={cost} size={15} />
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-1 tabular-nums">
                {spores}/{cost}
                <ResourceIcon id="spores" size={15} />
              </span>
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
