import React, { useState } from 'react';
import {
  CONFIG,
  DISTRICT_ORDER,
  DistrictType,
  EnzymeId,
  GameState,
  HexTile,
  MoldDefinition,
  canAttackHex,
  canBuildDistrictOnHex,
  canBuildSpecificDistrictForColony,
  canClaimHex,
  formatYieldParts,
  getBacteriaAttackCostForColony,
  getClaimCostForHex,
  getConquestCostForHex,
  getDistrictCost,
  getDistrictDefinition,
  getHexWornLevel,
  getMoldDefinition,
  getNestAtKey,
  getRequiredEnzymeForTerrain,
  getSwarmAtKey,
  getTerrainDefinition,
  getYeastAtKey,
  isAdjacentToColony,
  isHabitableForColony,
  isHexDamagedBy,
  isHexExemptFromWorn,
  isHexLeechedByEnemy,
  isHexSettlingAgainst,
  isYeastBlocked,
  getEnzymeCost,
  getMaxConquestsPerTurn,
} from './rules';
import {
  Amount,
  BuildingIcon,
  Glyph,
  GlyphId,
  HexPip,
  RESOURCE_NAMES,
  RESOURCE_ORDER,
  ResourceIcon,
  ResourceId,
  RichText,
} from './icons';
import {
  ConquestReadout,
  countsAsLand,
  leechBite,
  readBuildGain,
  readCapitalDanger,
  readConquest,
  readConquestBlock,
} from './readouts';

interface HexCardProps {
  gameState: GameState;
  hex: HexTile;
  isRivalTurn: boolean;
  playerDef: MoldDefinition;
  rivalDef: MoldDefinition;
  claimBtnRef: React.RefObject<HTMLButtonElement | null>;
  buildGridRef: React.RefObject<HTMLDivElement | null>;
  onClaim: () => void;
  onConquer: () => void;
  onAttack: () => void;
  onBuild: (district: DistrictType) => void;
  onUnlock: (enzyme: EnzymeId) => void;
  onClose: () => void;
}

/** The one big button of the card. It is always the bottom-right corner, whatever it does. */
const PrimaryAction: React.FC<{
  label: string;
  cost?: { id: ResourceId; value: number; stock: number };
  tone: 'grow' | 'fight';
  enabled: boolean;
  onPress: () => void;
  btnRef?: React.RefObject<HTMLButtonElement | null>;
  /** Leads somewhere useful but cannot be paid for yet. */
  quiet?: boolean;
}> = ({ label, cost, tone, enabled, onPress, btnRef, quiet = false }) => {
  const short = cost ? Math.max(0, cost.value - cost.stock) : 0;
  return (
    <button
      ref={btnRef}
      type="button"
      data-action="primary"
      onClick={onPress}
      disabled={!enabled}
      className={`press blob-btn flex h-[54px] w-[124px] shrink-0 flex-col items-center justify-center leading-none ${
        enabled && !quiet ? (tone === 'grow' ? 'act-primary' : 'act-fight') : 'act-off'
      }`}
    >
      <span className="text-[14px] font-extrabold tracking-[0.05em]">{label}</span>
      {cost && (
        <span
          className={`mt-1.5 text-[14px] font-extrabold ${
            short > 0 ? 'text-[color:var(--danger-ink)]' : ''
          }`}
        >
          <span
            className={
              enabled && !quiet
                ? 'inline-flex rounded-full bg-black/80 px-2 py-0.5 text-white'
                : 'inline-flex'
            }
          >
            <Amount id={cost.id} value={cost.value} size={14} />
          </span>
        </span>
      )}
    </button>
  );
};

const Chip: React.FC<{ glyph: GlyphId; text: string; tone?: 'warn' | 'danger' | 'calm' }> = ({
  glyph,
  text,
  tone = 'warn',
}) => (
  <span
    className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold"
    style={{
      color:
        tone === 'danger' ? 'var(--danger-ink)' : tone === 'warn' ? 'var(--warn)' : 'var(--ink-soft)',
      backgroundColor:
        tone === 'danger'
          ? 'rgba(255,107,94,0.2)'
          : tone === 'warn'
            ? 'rgba(255,193,99,0.13)'
            : 'rgba(214,236,228,0.08)',
    }}
  >
    <Glyph id={glyph} size={14} />
    {text}
  </span>
);

const HpPips: React.FC<{ hp: number; max: number; color: string }> = ({ hp, max, color }) => (
  <span className="inline-flex items-center gap-1" aria-label={`${hp} of ${max} health`}>
    {Array.from({ length: max }).map((_, i) => (
      <span
        key={i}
        className="h-2.5 w-2.5 rounded-full"
        style={{
          backgroundColor: i < hp ? color : 'transparent',
          boxShadow: `inset 0 0 0 1.5px ${i < hp ? color : 'rgba(214,236,228,0.4)'}`,
        }}
      />
    ))}
  </span>
);

/** Conquest as a row of pips: what the hex holds with, and how much of it you already have. */
const ConquestPips: React.FC<{
  readout: ConquestReadout;
  color: string;
  /** Enough mold around it, but this turn's conquests are used up. */
  nextTurn: boolean;
  /** The Capital is the prize: what it takes is spelled out without a tap. */
  isCapital: boolean;
}> = ({ readout, color, nextTurn, isCapital }) => {
  const readyText = nextTurn ? 'Ready next turn' : 'Ready to take';
  const [open, setOpen] = useState(false);
  const { push, need, missing, reasons, needReasons = [] } = readout;
  const needText = needReasons
    .map((r) => (r.label === 'Enemy hexes' ? `${r.amount} its hexes` : `${r.amount} ${r.label}`))
    .join(' + ');
  const size = need > 9 ? 13 : need > 7 ? 16 : 19;
  return (
    <div>
      <button
        type="button"
        data-conquest="pips"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={
          missing > 0
            ? `${push} of ${need}. ${missing} more needed.`
            : `${push} of ${need}. ${readyText}.`
        }
        className="press -mx-1 flex min-h-[44px] w-[calc(100%+8px)] items-center gap-2 px-1 text-left"
      >
        <span className="flex flex-wrap items-center gap-[3px]">
          {Array.from({ length: need }).map((_, i) => (
            <HexPip key={i} size={size} filled={i < push} color={color} />
          ))}
        </span>
        <span
          className="text-[14px] font-extrabold"
          style={{ color: missing > 0 ? 'var(--ink)' : 'var(--mold-text)' }}
        >
          {missing > 0 ? `${missing} more needed` : readyText}
        </span>
        <Glyph
          id="chevron"
          size={16}
          className={`ml-auto text-[color:var(--ink-dim)] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {(open || isCapital) && needReasons.length > 0 && (
        <p
          data-conquest="need"
          className="mb-2 text-[13px] leading-snug text-[color:var(--ink-soft)]"
        >
          <span className="font-extrabold text-white">Needs {need}</span>: {needText}
        </p>
      )}
      {open && (
        <ul className="mb-2 grid gap-1">
          {reasons.map((r) => (
            <li key={r.label} className="flex items-center gap-2 text-[13px] text-[color:var(--ink-soft)]">
              <span
                className="w-6 text-right font-extrabold tabular-nums"
                style={{ color: r.amount > 0 ? 'var(--mold-text)' : 'var(--warn)' }}
              >
                {r.amount > 0 ? `+${r.amount}` : `−${-r.amount}`}
              </span>
              {r.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const HexCard: React.FC<HexCardProps> = ({
  gameState,
  hex,
  isRivalTurn,
  playerDef,
  rivalDef,
  claimBtnRef,
  buildGridRef,
  onClaim,
  onConquer,
  onAttack,
  onBuild,
  onUnlock,
  onClose,
}) => {
  const terrain = getTerrainDefinition(hex.terrain);
  const sugar = gameState.resources.sugar;
  const mine = hex.owner === 'player';
  const theirs = hex.owner === 'rival';
  const free = hex.owner === null;
  const nest = getNestAtKey(gameState.nests, hex.key) ?? null;
  const swarm = getSwarmAtKey(gameState.swarms, hex.key) ?? null;
  const yeast = getYeastAtKey(gameState.yeastCells, hex.key) ?? null;
  const bacteria = swarm ?? nest;
  const canAct = !isRivalTurn;

  const habitable = isHabitableForColony(
    'player',
    hex.terrain,
    gameState.playerTraits,
    gameState.playerMold,
    gameState.enzymes
  );
  const enzyme = getRequiredEnzymeForTerrain(hex.terrain);
  const lockedFood = free && !habitable && enzyme !== null;
  const canClaim = canClaimHex(gameState, hex.key);
  const claimCost = canClaim ? getClaimCostForHex(gameState, 'player', hex.key) : null;
  const canBuild = canBuildDistrictOnHex(gameState, hex.key);
  const conquest = theirs ? readConquest(gameState, hex.key) : null;
  const block = theirs ? readConquestBlock(gameState, hex.key) : null;
  const enemyYeast = yeast?.owner === 'rival' ? yeast : null;

  /* ---- name + one short state ---- */
  let status = '';
  if (mine) status = hex.isCapital ? 'Your Capital' : hex.district ? terrain.name : 'Yours';
  else if (theirs) status = hex.isCapital ? `${rivalDef.name} Capital` : rivalDef.name;
  else if (bacteria) status = terrain.name;
  else if (lockedFood) status = 'Locked';
  const title =
    hex.district !== null
      ? getDistrictDefinition(hex.district).name
      : swarm && free
        ? 'Swarm'
        : nest && free
          ? nest.awake
            ? 'Nest'
            : 'Sleeping nest'
          : terrain.name;

  const yields = formatYieldParts(
    hex,
    gameState.playerTraits,
    gameState.rival.traits,
    gameState.playerMold,
    gameState.rival.mold,
    gameState.yeastCells,
    gameState.enzymes,
    gameState.rival.enzymes,
    gameState.hexes
  );
  const fights = hex.isCapital || hex.district === 'brush';

  const usedConquests = gameState.playerConquestsThisTurn;
  const maxConquests = getMaxConquestsPerTurn(gameState, 'player');
  // The Capital is saved up for, so its price shows before it can be taken
  const showPrice = conquest !== null && (conquest.missing === 0 || hex.isCapital);
  // With this turn's conquests used up, the price that matters is next turn's, without the repeat markup
  const conquestPrice =
    block === 'limit'
      ? getConquestCostForHex({ ...gameState, playerConquestsThisTurn: 0 }, 'player', hex.key)
      : (conquest?.cost ?? 0);

  /* ---- chips: at most a few words each ---- */
  const chips: React.ReactNode[] = [];
  const leeched =
    hex.owner !== null && isHexLeechedByEnemy(gameState.yeastCells, hex.owner, hex);
  if (leeched && !(yeast && yeast.owner !== hex.owner)) {
    chips.push(
      <Chip key="leech" glyph="leech" text={mine ? 'Leech! A Biofilm beside it stops it' : 'Your Leech feeds'} tone={mine ? 'danger' : 'calm'} />
    );
  }
  if (mine && hex.isCapital) {
    const siege = readCapitalDanger(gameState);
    if (siege) {
      chips.push(
        <Chip
          key="siege"
          glyph="hits"
          text={
            siege.missing === 0
              ? 'The rival has enough to take it'
              : `The rival has ${siege.push} of the ${siege.need} it needs`
          }
          tone={siege.level === 'falling' ? 'danger' : 'warn'}
        />
      );
    }
  }
  if (hex.terrain === 'counter' || hex.etchedFromCrust || (canClaim && !countsAsLand(hex))) {
    chips.push(<Chip key="notland" glyph="land" text="Does not count as land" tone="calm" />);
  }
  if (mine && isHexDamagedBy(gameState, hex, 'rival')) {
    chips.push(<Chip key="cracked" glyph="cracked" text="One more hit and it falls" tone="danger" />);
  }
  if (theirs && hex.isCapital && CONFIG.capitalConquestCostMult > 1 && gameState.hexes.size >= 120) {
    chips.push(<Chip key="prize" glyph="capital" text={`The prize: ×${CONFIG.capitalConquestCostMult} price`} />);
  }
  if (theirs) {
    if (isHexSettlingAgainst(gameState, hex, 'player')) {
      chips.push(<Chip key="settling" glyph="settling" text="Just taken" />);
    }
    if (getMoldDefinition(gameState.rival.mold).id === 'cladosporium' && !hex.isCapital) {
      chips.push(
        isHexDamagedBy(gameState, hex, 'player') ? (
          <Chip key="hit2" glyph="cracked" text="Cracked: one more hit" tone="calm" />
        ) : (
          <Chip key="hit1" glyph="cracked" text="Takes two hits" />
        )
      );
    }
  }
  if (hex.owner && !isHexExemptFromWorn(gameState, hex) && getHexWornLevel(hex, gameState.turn) > 0) {
    chips.push(<Chip key="worn" glyph="worn" text="Worn: costs more" />);
  }
  if (canClaim && !isAdjacentToColony(gameState.hexes, hex, 'player')) {
    chips.push(<Chip key="jump" glyph="jump" text="Spore jump" tone="calm" />);
  }
  if (showPrice && usedConquests > 0 && usedConquests < maxConquests) {
    chips.push(
      <Chip
        key="again"
        glyph="timer"
        text={`Conquest ${usedConquests + 1} of ${maxConquests} this turn: ×${CONFIG.extraConquestCostMultiplier ** usedConquests} price`}
      />
    );
  }
  if (block === 'biofilm') chips.push(<Chip key="bio" glyph="biofilm" text="Biofilm guards it" />);
  if (block === 'touch') chips.push(<Chip key="touch" glyph="land" text="Out of reach" tone="calm" />);

  /* ---- the single main action ---- */
  let action: React.ReactNode = null;
  if (canClaim && claimCost !== null) {
    action = (
      <PrimaryAction
        btnRef={claimBtnRef}
        label="CLAIM"
        tone="grow"
        cost={{ id: 'sugar', value: claimCost, stock: sugar }}
        enabled={canAct && sugar >= claimCost}
        onPress={onClaim}
      />
    );
  } else if (bacteria) {
    const cost = getBacteriaAttackCostForColony(gameState, 'player');
    const reach = canAttackHex(gameState, hex.key);
    action = reach ? (
      <PrimaryAction
        label="ATTACK"
        tone="fight"
        cost={{ id: 'sugar', value: cost, stock: sugar }}
        enabled={canAct && sugar >= cost}
        onPress={onAttack}
      />
    ) : null;
    if (!reach && !mine) {
      chips.push(<Chip key="far" glyph="land" text="Out of reach" tone="calm" />);
    }
  } else if (conquest && block !== 'touch') {
    action = (
      <PrimaryAction
        label="CONQUER"
        tone="fight"
        cost={showPrice ? { id: 'sugar', value: conquestPrice, stock: sugar } : undefined}
        enabled={canAct && conquest.canConquer && sugar >= conquest.cost}
        onPress={onConquer}
      />
    );
  } else if (lockedFood && enzyme) {
    action = (
      <PrimaryAction
        label="UNLOCK"
        tone="grow"
        cost={{
          id: 'spores',
          value: getEnzymeCost(gameState, 'player'),
          stock: gameState.resources.spores,
        }}
        enabled={canAct}
        quiet={gameState.resources.spores < getEnzymeCost(gameState, 'player')}
        onPress={() => onUnlock(enzyme)}
      />
    );
  }

  /* ---- what it gives ---- */
  let gives: React.ReactNode = null;
  if (bacteria && free) {
    const reward = nest && !swarm ? CONFIG.nestDestroyReward : CONFIG.swarmDestroyReward;
    gives = (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <HpPips hp={bacteria.hp} max={bacteria.maxHp} color="#c6f04a" />
        <span className="flex items-center gap-1">
          Kill <Amount id="spores" value={reward} signed size={15} />
        </span>
      </span>
    );
  } else if (lockedFood && enzyme) {
    gives = <RichText text={CONFIG.enzymes[enzyme].shortText.replace(/\.$/, '')} size={15} />;
  } else if (hex.terrain === 'crust' && free) {
    gives = canClaim ? 'Turns into Crumb' : 'Nothing grows on it';
  } else if (hex.terrain === 'burnt_lands' && !habitable) {
    gives = 'Only Neurospora grows here';
  } else if (hex.terrain === 'morsel' && free && !hex.morselEaten) {
    gives = (
      <span className="flex items-center gap-1">
        A find: <Amount id="spores" value={CONFIG.morselSporeReward} signed size={15} />
      </span>
    );
  } else if (yields.length > 0) {
    gives = (
      <span className="flex flex-wrap items-center gap-x-2.5">
        {yields.map((y) => (
          <span key={y} className="whitespace-nowrap">
            <RichText text={y} size={16} />
          </span>
        ))}
        {fights && <span className="text-[13px]">kills bacteria nearby</span>}
      </span>
    );
  } else if (fights) {
    gives = 'Kills bacteria nearby';
  } else if (leeched) {
    gives = 'The Leech takes it all';
  } else {
    gives = hex.terrain === 'counter' ? 'A bridge, no food' : 'No food, just land';
  }

  const buildRow = canBuild ? (
    <BuildRow
      gameState={gameState}
      hex={hex}
      canAct={canAct}
      gridRef={buildGridRef}
      onBuild={onBuild}
    />
  ) : null;

  return (
    <div
      data-hexcard={hex.key}
      className="agar rise-in pointer-events-auto relative px-3.5 pb-2.5 pt-2.5"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="press absolute -top-[26px] right-1 flex h-11 w-11 items-center justify-center"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--rim)] bg-[#141d20] text-[color:var(--ink-soft)]">
          <Glyph id="close" size={14} stroke={2.6} />
        </span>
      </button>

      {conquest && block !== 'touch' && block !== 'biofilm' && (
        <ConquestPips key={hex.key} readout={conquest}
          color={playerDef.color}
          nextTurn={block === 'limit'}
          isCapital={hex.isCapital}
        />
      )}

      {yeast && <YeastLine yeast={yeast} playerDef={playerDef} rivalDef={rivalDef} />}
      {mine && enemyYeast?.strain === 'leech' && (
        <p data-yeast="enemy-leech" className="mb-2 text-[13px] leading-snug text-[color:var(--ink-soft)]">
          {isYeastBlocked(gameState.yeastCells, enemyYeast)
            ? 'Your Biofilm stops it.'
            : `It eats ${leechBite(gameState)} the food around it. Your Biofilm beside it stops it.`}
        </p>
      )}

      {chips.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5">{chips}</div>}
      {action && buildRow && <div className="mb-2">{buildRow}</div>}

      {/* Always the last row when there is something to press, so the thumb never has to search */}
      <div className="flex min-h-[54px] items-center gap-3">
        <svg width="38" height="43" viewBox="0 0 38 43" className="shrink-0" aria-hidden="true">
          <path
            d="M19 2 36 11.5v20L19 41 2 31.5v-20Z"
            fill={terrain.color}
            stroke={mine ? playerDef.color : theirs ? rivalDef.color : 'rgba(255,255,255,0.28)'}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {lockedFood && (
            <g transform="translate(9.5 11.5) scale(0.8)" fill="none" stroke="#0b0d12" strokeWidth="3" strokeLinejoin="round">
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              <path d="M5.5 11h13v9.5h-13Z" fill="#0b0d12" />
            </g>
          )}
        </svg>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 leading-tight">
            <span className="text-[16px] font-extrabold text-white">{title}</span>
            {status && (
              <span
                className="text-[13px] font-bold"
                style={{
                  color: mine
                    ? playerDef.textColor
                    : theirs
                      ? rivalDef.textColor
                      : 'var(--ink-dim)',
                }}
              >
                {status}
              </span>
            )}
          </div>
          <div className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--ink-soft)]">
            {gives}
          </div>
        </div>
        {action}
      </div>

      {!action && buildRow}
    </div>
  );
};

const YeastLine: React.FC<{
  yeast: NonNullable<ReturnType<typeof getYeastAtKey>>;
  playerDef: MoldDefinition;
  rivalDef: MoldDefinition;
}> = ({ yeast, playerDef, rivalDef }) => {
  const own = yeast.owner === 'player';
  const biofilm = yeast.strain === 'biofilm';
  const color = biofilm ? CONFIG.colors.yeastBiofilmRing : CONFIG.colors.yeastFill;
  return (
    <div className="flex min-h-[36px] items-center gap-2 text-[13px] font-bold">
      <span style={{ color }}>
        <Glyph id={biofilm ? 'biofilm' : 'leech'} size={20} />
      </span>
      <span style={{ color: own ? playerDef.textColor : rivalDef.textColor }}>
        {own ? 'Your' : 'Enemy'} {biofilm ? 'Biofilm' : 'Leech'}
      </span>
      <HpPips hp={yeast.hp} max={yeast.maxHp} color={color} />
      <span className="ml-auto inline-flex items-center gap-1 text-[color:var(--ink-soft)]">
        <Glyph id="timer" size={14} />
        leaves in {yeast.turnsLeft}
      </span>
    </div>
  );
};

const BuildRow: React.FC<{
  gameState: GameState;
  hex: HexTile;
  canAct: boolean;
  gridRef: React.RefObject<HTMLDivElement | null>;
  onBuild: (district: DistrictType) => void;
}> = ({ gameState, hex, canAct, gridRef, onBuild }) => (
  <>
  <div ref={gridRef} className="mt-1.5 grid grid-cols-4 gap-1.5" data-build="grid">
    {DISTRICT_ORDER.map((id) => {
      const def = getDistrictDefinition(id);
      const cost = getDistrictCost(id, gameState.districtsBuiltCount);
      const short = gameState.resources.sugar < cost;
      const enabled =
        canAct &&
        !short &&
        canBuildSpecificDistrictForColony(gameState, 'player', hex.key, id);
      const main = RESOURCE_ORDER.find((r) => def.baseYield[r] > 0) ?? null;
      const y = readBuildGain(gameState, hex.key, id);
      const loves = def.bonusTerrain === hex.terrain;
      return (
        <button
          key={id}
          type="button"
          onClick={() => onBuild(id)}
          disabled={!enabled}
          aria-label={`${def.name}: ${
            main ? `+${y[main]} ${RESOURCE_NAMES[main]}` : 'kills bacteria'
          }, costs ${cost} Sugar`}
          className={`press blob-btn relative flex min-h-[82px] flex-col items-center justify-between px-0.5 pb-1.5 pt-2 ${
            enabled ? 'text-white' : 'text-[color:var(--ink-dim)]'
          }`}
          style={{
            background: enabled
              ? `linear-gradient(180deg, color-mix(in srgb, var(--mold) ${loves ? 34 : 15}%, #10171a) 0%, #10171a 100%)`
              : 'rgba(214,236,228,0.04)',
            boxShadow: `inset 0 0 0 1.5px ${
              enabled
                ? `color-mix(in srgb, var(--mold) ${loves ? 95 : 38}%, transparent)`
                : 'rgba(214,236,228,0.12)'
            }`,
          }}
        >
          <span className="flex items-center gap-1">
            <BuildingIcon
              id={id}
              size={22}
              style={{ color: enabled ? 'var(--mold-text)' : undefined }}
            />
            {main && (
              <span className="flex items-center gap-0.5 text-[14px] font-extrabold tabular-nums">
                +{y[main]}
                <ResourceIcon id={main} size={14} />
              </span>
            )}
            {!main && <Glyph id="swarm" size={17} className={enabled ? 'text-[#c6f04a]' : ''} />}
          </span>
          <span className="whitespace-nowrap text-[12px] font-bold leading-none">{def.name}</span>
          <span
            className={`text-[13px] font-extrabold leading-none ${short ? 'text-[color:var(--danger-ink)]' : ''}`}
          >
            <Amount id="sugar" value={cost} size={12} />
          </span>
        </button>
      );
    })}
  </div>
  {isHexLeechedByEnemy(gameState.yeastCells, 'player', hex) && (
    <p className="mt-1.5 text-[12px] font-semibold leading-snug text-[color:var(--warn)]">
      The Leech eats part of this until it leaves.
    </p>
  )}
  </>
);
