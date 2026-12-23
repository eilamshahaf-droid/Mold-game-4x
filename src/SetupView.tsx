import React, { useState } from 'react';
import {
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
import type { RivalChoice } from './StartScreen';
import type { SaveRecord } from './saves';
import { MoldDish } from './MoldDish';
import { Glyph } from './icons';

/**
 * How each mold plays: one plain sentence, one strength, one weakness.
 * Exact numbers live in the rules (`abilityText`) and appear only when asked for.
 */
export const MOLD_PLAY: Record<MoldId, { line: string; good: string; bad: string }> = {
  penicillium: {
    line: 'A hunter. Kills bacteria cheaply and lives off their spores.',
    good: 'Cheap kills',
    bad: 'Costly conquest',
  },
  neurospora: {
    line: 'Never stops. Every turn it keeps conquering, the next one is cheaper.',
    good: 'Eats burnt bread',
    bad: 'Slow without war',
  },
  fusarium: {
    line: 'Picky. Races across one kind of food and struggles to switch.',
    good: 'Fast on same food',
    bad: 'Slow on new food',
  },
  aspergillus: {
    line: 'Holds its ground. Taking land from it hurts.',
    good: 'Strong borders',
    bad: 'Slower to spread',
  },
  rhizopus: {
    line: 'Spreads faster than anyone, over land that is easy to steal.',
    good: 'Cheapest growth',
    bad: 'Weak borders',
  },
  cladosporium: {
    line: 'Armoured. Rivals must strike every hex twice.',
    good: 'Two hits to fall',
    bad: 'Costly conquest',
  },
};

interface SetupViewProps {
  playerMold: MoldId;
  rivalChoice: RivalChoice;
  difficulty: DifficultyId;
  mapType: MapTypeId;
  tutorialEnabled: boolean;
  isFirstGame: boolean;
  reduceEffects: boolean;
  autosave: SaveRecord | null;
  versionLabel: string;
  onSelectPlayerMold: (mold: MoldId) => void;
  onSelectRivalChoice: (choice: RivalChoice) => void;
  onSelectDifficulty: (difficulty: DifficultyId) => void;
  onSelectMapType: (mapType: MapTypeId) => void;
  onToggleTutorial: (enabled: boolean) => void;
  onBack?: () => void;
  onOpenFieldGuide?: () => void;
  onOpenHowToPlay?: () => void;
  onOpenSaves?: () => void;
  onOpenTestPanel?: () => void;
  onVersionTap: () => void;
  onContinue: () => void;
  note?: React.ReactNode;
  onStart: () => void;
}

const Option: React.FC<{
  selected: boolean;
  onPress: () => void;
  dot?: string;
  children: React.ReactNode;
}> = ({ selected, onPress, dot, children }) => (
  <button
    type="button"
    onClick={onPress}
    aria-pressed={selected}
    className="press blob-btn flex min-h-[46px] items-center justify-center gap-1 px-0.5 text-[14px] font-bold leading-tight"
    style={{
      color: selected ? '#fff' : 'var(--ink-soft)',
      backgroundColor: selected ? 'rgba(214,236,228,0.17)' : 'rgba(214,236,228,0.05)',
      boxShadow: `inset 0 0 0 ${selected ? 2 : 1}px ${
        selected ? 'rgba(235,255,247,0.85)' : 'rgba(214,236,228,0.16)'
      }`,
    }}
  >
    {dot && (
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} />
    )}
    <span className={dot ? 'text-[min(13px,3.35vw)] tracking-tight' : ''}>{children}</span>
  </button>
);

const SmallLink: React.FC<{ onPress: () => void; children: React.ReactNode }> = ({
  onPress,
  children,
}) => (
  <button
    type="button"
    onClick={onPress}
    className="press min-h-[44px] rounded-xl px-2.5 text-[13px] font-bold text-[color:var(--ink-soft)]"
  >
    {children}
  </button>
);

export const SetupView: React.FC<SetupViewProps> = (p) => {
  const [showNumbers, setShowNumbers] = useState(false);
  const [showMatch, setShowMatch] = useState(false);
  // A new match overwrites the one behind Continue, so with a match under way START asks first
  const lostTurn =
    p.autosave && !p.tutorialEnabled && p.autosave.meta.turn > 1 ? p.autosave.meta.turn : null;
  const [startAskedAt, setStartAskedAt] = useState<number | null>(null);
  const def = getMoldDefinition(p.playerMold);
  const play = MOLD_PLAY[p.playerMold];
  const rivalName =
    p.rivalChoice === 'random' ? 'Random rival' : getMoldDefinition(p.rivalChoice).name;

  return (
    <main
      className="relative z-10 mx-auto flex h-full w-full max-w-lg flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]"
      style={
        {
          '--mold': def.color,
          '--mold-ink': def.contrastText,
          '--mold-text': def.textColor,
        } as React.CSSProperties
      }
    >
      <header className="flex min-h-[44px] items-center gap-1">
        {p.onBack && <SmallLink onPress={p.onBack}>← Molds</SmallLink>}
        <h1 className="px-1 text-[20px] font-extrabold tracking-tight text-white">MoldX</h1>
        <div className="ml-auto flex items-center">
          {p.onOpenHowToPlay && <SmallLink onPress={p.onOpenHowToPlay}>How to Play</SmallLink>}
          {p.onOpenFieldGuide && <SmallLink onPress={p.onOpenFieldGuide}>Guide</SmallLink>}
          {p.onOpenSaves && <SmallLink onPress={p.onOpenSaves}>Saves</SmallLink>}
          {p.onOpenTestPanel && (
            <button
              type="button"
              onClick={p.onOpenTestPanel}
              aria-label="Test data"
              className="press flex h-11 w-11 items-center justify-center text-[color:var(--ink-dim)]"
            >
              <Glyph id="flask" size={20} />
            </button>
          )}
        </div>
      </header>

      {/* The chosen mold, alive under glass */}
      <section
        aria-labelledby="choose-mold-heading"
        className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto"
      >
        <h2
          id="choose-mold-heading"
          className="text-[13px] font-bold uppercase tracking-[0.12em] text-[color:var(--ink-soft)]"
        >
          Choose your mold
        </h2>

        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-evenly py-1">
          <MoldDish
            key={p.playerMold}
            mold={p.playerMold}
            live
            reduceEffects={p.reduceEffects}
            className="rise-in my-2 shrink-0"
            style={{
              width: 'clamp(92px, calc(100dvh - 496px), 300px)',
              height: 'clamp(92px, calc(100dvh - 496px), 300px)',
              boxShadow: `0 0 70px -12px ${def.color}99, 0 26px 40px -22px #000`,
            }}
          />

          <div className="w-full text-center">
            <div className="flex items-center justify-center gap-0.5 pl-11">
              <h3
                className="text-[29px] font-extrabold leading-none tracking-tight"
                style={{ color: def.textColor }}
              >
                {def.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowNumbers((v) => !v)}
                aria-expanded={showNumbers}
                aria-label="Exact numbers"
                className="press flex h-11 w-11 items-center justify-center text-[color:var(--ink-soft)]"
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                    showNumbers ? 'border-white text-white' : 'border-[color:var(--rim-strong)]'
                  }`}
                >
                  <Glyph id="info" size={15} stroke={2.6} />
                </span>
              </button>
            </div>
            <p className="mx-auto mt-0.5 min-h-[44px] max-w-[330px] text-[16px] font-semibold leading-[1.35] text-white">
              {showNumbers ? def.abilityText : play.line}
            </p>
            <div className="mt-2.5 flex items-center justify-center gap-2 text-[14px] font-bold">
              <span
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5"
                style={{
                  color: 'var(--mold-text)',
                  backgroundColor: `color-mix(in srgb, ${def.color} 17%, #0c1113)`,
                }}
              >
                <span className="text-[16px] leading-none">+</span>
                {play.good}
              </span>
              <span className="flex items-center gap-1.5 rounded-full bg-[#251d14] px-3 py-1.5 text-[color:var(--warn)]">
                <span className="text-[16px] leading-none">−</span>
                {play.bad}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Six cultures on the shelf */}
      <div className="grid shrink-0 grid-cols-6 gap-1 pb-3 pt-2">
        {MOLD_ORDER.map((id) => {
          const d = getMoldDefinition(id);
          const selected = id === p.playerMold;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setShowNumbers(false);
                p.onSelectPlayerMold(id);
              }}
              aria-pressed={selected}
              aria-label={d.name}
              className="press flex min-h-[60px] items-center justify-center"
            >
              <MoldDish
                mold={id}
                live={false}
                className={`transition-transform duration-200 ${selected ? 'scale-110' : 'opacity-75'}`}
                style={{
                  width: 'min(50px, 14vw)',
                  height: 'min(50px, 14vw)',
                  boxShadow: selected
                    ? `0 0 0 2.5px #0b0d12, 0 0 0 5px ${d.color}, 0 0 22px -2px ${d.color}`
                    : undefined,
                }}
              />
            </button>
          );
        })}
      </div>

      <div className="relative flex shrink-0 flex-col gap-2">
        {showMatch && (
          <div
            className="fixed inset-0 z-10 bg-[#07090c]/75"
            onClick={() => setShowMatch(false)}
            aria-hidden="true"
          />
        )}
        {showMatch && (
          <div className="agar rise-in absolute bottom-full left-0 right-0 z-20 mb-2 flex max-h-[calc(100dvh-180px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col gap-3 overflow-y-auto p-3">
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-bold text-[color:var(--ink-soft)]">Rival</legend>
              <div className="grid grid-cols-3 gap-1.5">
                <Option
                  selected={p.rivalChoice === 'random'}
                  onPress={() => p.onSelectRivalChoice('random')}
                >
                  Random
                </Option>
                {MOLD_ORDER.filter((m) => m !== p.playerMold).map((m) => (
                  <Option
                    key={m}
                    selected={p.rivalChoice === m}
                    onPress={() => p.onSelectRivalChoice(m)}
                    dot={getMoldDefinition(m).color}
                  >
                    {getMoldDefinition(m).name}
                  </Option>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-bold text-[color:var(--ink-soft)]">Map</legend>
              <div className="grid grid-cols-3 gap-1.5">
                {MAP_TYPE_ORDER.map((m) => (
                  <Option key={m} selected={p.mapType === m} onPress={() => p.onSelectMapType(m)}>
                    {getMapTypeDefinition(m).label}
                  </Option>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-bold text-[color:var(--ink-soft)]">Difficulty</legend>
              <div className="grid grid-cols-3 gap-1.5">
                {DIFFICULTY_ORDER.map((d) => (
                  <Option key={d} selected={p.difficulty === d} onPress={() => p.onSelectDifficulty(d)}>
                    {getDifficultyDefinition(d).label}
                  </Option>
                ))}
              </div>
            </fieldset>
            {!p.isFirstGame && (
              <button
                type="button"
                role="switch"
                aria-checked={p.tutorialEnabled}
                onClick={() => p.onToggleTutorial(!p.tutorialEnabled)}
                className="press flex min-h-[44px] items-center justify-between px-1 text-[14px] font-bold text-white"
              >
                Tutorial
                <span className="text-[color:var(--mold-text)]">{p.tutorialEnabled ? 'On' : 'Off'}</span>
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowMatch((v) => !v)}
          aria-expanded={showMatch}
          aria-label={`Match: ${rivalName}, ${getMapTypeDefinition(p.mapType).label}, ${getDifficultyDefinition(p.difficulty).label}. Tap to change.`}
          className="press relative z-20 flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[color:var(--rim)] bg-[#0c1113] px-3 text-[14px] font-bold text-white"
        >
          <span>{rivalName}</span>
          <span className="text-[color:var(--ink-dim)]">·</span>
          <span>{getMapTypeDefinition(p.mapType).label}</span>
          <span className="text-[color:var(--ink-dim)]">·</span>
          <span>{getDifficultyDefinition(p.difficulty).label}</span>
          <Glyph
            id="chevron"
            size={17}
            className={`text-[color:var(--ink-soft)] transition-transform ${showMatch ? '' : 'rotate-180'}`}
          />
        </button>

        <div className="flex gap-2">
          {p.autosave && (
            <button
              type="button"
              onClick={p.onContinue}
              className="press blob-btn end-quiet flex h-[60px] w-[38%] flex-col items-center justify-center gap-1 leading-none"
              style={
                {
                  '--mold': getMoldDefinition(p.autosave.meta.playerMold).color,
                  '--mold-text': getMoldDefinition(p.autosave.meta.playerMold).textColor,
                } as React.CSSProperties
              }
            >
              <span className="text-[15px] font-extrabold">Continue</span>
              <span className="text-[12px] font-semibold text-[color:var(--ink-soft)]">
                turn {p.autosave.meta.turn}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              if (lostTurn === null) p.onStart();
              else if (startAskedAt === null) setStartAskedAt(e.timeStamp);
              else if (e.timeStamp - startAskedAt > 500) p.onStart();
            }}
            className="press blob-btn act-primary flex h-[60px] flex-1 flex-col items-center justify-center gap-1 text-[18px] font-extrabold leading-none tracking-[0.12em]"
          >
            {lostTurn !== null && startAskedAt !== null ? (
              <>
                <span className="text-[15px] tracking-normal">Start over?</span>
                <span className="text-[12px] font-bold tracking-normal">turn {lostTurn} is lost</span>
              </>
            ) : (
              'START'
            )}
          </button>
        </div>
        {p.note}
        <button
          type="button"
          onClick={p.onVersionTap}
          className="mx-auto -mb-1 px-3 py-1 text-[12px] text-[color:var(--ink-dim)] opacity-80"
        >
          {p.versionLabel}
        </button>
      </div>
    </main>
  );
};
