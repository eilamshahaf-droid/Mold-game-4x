import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  PlaytestSurveyResponse,
  SurveyClarityTopic,
  SurveyKnewHowToWin,
  SurveyRivalDifficulty,
  SurveyTutorialLength,
} from './playtest';

interface PlaytestSurveyV2ModalProps {
  open: boolean;
  endedBy: 'game_over' | 'end_test';
  /** Answers from a survey the tester did not finish; it reopens where they stopped. */
  draft: PlaytestSurveyResponse | null;
  onProgress: (draft: PlaytestSurveyResponse) => void;
  onComplete: (response: PlaytestSurveyResponse) => void;
}

const TEXT_MAX = 400;

const CLARITY_TOPICS: ReadonlyArray<{ id: SurveyClarityTopic; label: string }> = [
  { id: 'claiming', label: 'Claiming empty hexes' },
  { id: 'conquering', label: 'Conquering enemy hexes' },
  { id: 'buildings', label: 'Buildings' },
  { id: 'evolution', label: 'The evolution tree' },
  { id: 'enzymes', label: 'Enzymes' },
  { id: 'yeast', label: 'Yeast (Leech and Biofilm)' },
];

type Answers = {
  enjoy?: number;
  playAgainLikelihood?: number;
  knewHowToWin?: SurveyKnewHowToWin;
  howToWinText: string;
  clarity: Partial<Record<SurveyClarityTopic, number | 'not_noticed'>>;
  stuckMoment: string;
  discovered: string;
  rivalDifficulty?: SurveyRivalDifficulty;
  rivalFair?: number;
  unfairText: string;
  tutorialLength?: SurveyTutorialLength;
  tutorialNotes: string;
  bestMoment: string;
  worstMoment: string;
  looks?: number;
  anythingElse: string;
};

const EMPTY: Answers = {
  howToWinText: '',
  clarity: {},
  stuckMoment: '',
  discovered: '',
  unfairText: '',
  tutorialNotes: '',
  bestMoment: '',
  worstMoment: '',
  anythingElse: '',
};

const TOTAL_QUESTIONS = 13;

/** The draft uses the same field names as the form; the rest of the record is left behind. */
function answersFromDraft(d: PlaytestSurveyResponse): Answers {
  return {
    enjoy: d.enjoy,
    playAgainLikelihood: d.playAgainLikelihood,
    knewHowToWin: d.knewHowToWin,
    howToWinText: d.howToWinText ?? '',
    clarity: d.clarity ?? {},
    stuckMoment: d.stuckMoment ?? '',
    discovered: d.discovered ?? '',
    rivalDifficulty: d.rivalDifficulty,
    rivalFair: d.rivalFair,
    unfairText: d.unfairText ?? '',
    tutorialLength: d.tutorialLength,
    tutorialNotes: d.tutorialNotes ?? '',
    bestMoment: d.bestMoment ?? '',
    worstMoment: d.worstMoment ?? '',
    looks: d.looks,
    anythingElse: d.anythingElse ?? '',
  };
}

const chipClass = (active: boolean): string =>
  `flex min-h-[46px] items-center justify-center rounded-xl border px-2 text-sm font-semibold transition-colors ${
    active
      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
      : 'border-white/12 bg-white/4 text-slate-300 hover:border-white/25'
  }`;

const Scale: React.FC<{
  max: number;
  value: number | undefined;
  lowLabel: string;
  highLabel: string;
  onChange: (n: number | undefined) => void;
}> = ({ max, value, lowLabel, highLabel, onChange }) => (
  <div>
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${max}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={value === n}
          onClick={() => onChange(value === n ? undefined : n)}
          className={`${chipClass(value === n)} font-mono`}
        >
          {n}
        </button>
      ))}
    </div>
    <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
      <span>{lowLabel}</span>
      <span>{highLabel}</span>
    </div>
  </div>
);

function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T | undefined;
  onChange: (v: T | undefined) => void;
}): React.ReactElement {
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={value === opt.id}
          onClick={() => onChange(value === opt.id ? undefined : opt.id)}
          className={chipClass(value === opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

const TextBox: React.FC<{
  id: string;
  label?: string;
  value: string;
  onChange: (v: string) => void;
}> = ({ id, label, value, onChange }) => (
  <div>
    {label && (
      <label htmlFor={id} className="text-xs font-semibold text-slate-300">
        {label}
      </label>
    )}
    <textarea
      id={id}
      rows={3}
      maxLength={TEXT_MAX}
      value={value}
      onChange={(e) => onChange(e.target.value.slice(0, TEXT_MAX))}
      aria-label={label ?? 'Your answer'}
      className={`${label ? 'mt-1.5 ' : ''}w-full resize-none rounded-xl border border-white/14 bg-[#0b101b] px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none`}
    />
  </div>
);

function countAnswered(a: Answers): number {
  const has = (s: string): boolean => s.trim().length > 0;
  const flags = [
    a.enjoy !== undefined,
    a.playAgainLikelihood !== undefined,
    a.knewHowToWin !== undefined || has(a.howToWinText),
    Object.keys(a.clarity).length > 0,
    has(a.stuckMoment),
    has(a.discovered),
    a.rivalDifficulty !== undefined,
    a.rivalFair !== undefined || has(a.unfairText),
    a.tutorialLength !== undefined || has(a.tutorialNotes),
    has(a.bestMoment),
    has(a.worstMoment),
    a.looks !== undefined,
    has(a.anythingElse),
  ];
  return flags.filter(Boolean).length;
}

export const PlaytestSurveyV2Modal: React.FC<PlaytestSurveyV2ModalProps> = ({
  open,
  endedBy,
  draft,
  onProgress,
  onComplete,
}) => {
  const [step, setStep] = useState<number>(0);
  const [a, setA] = useState<Answers>(EMPTY);

  useEffect(() => {
    if (!open) return;
    setStep(Math.min(TOTAL_QUESTIONS, draft?.unfinishedAt ?? 1) - 1);
    setA(draft ? answersFromDraft(draft) : EMPTY);
  }, [open]);

  // The phone may drop a tab that went to the background: keep what is typed so far
  const saveDraftRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!open) return;
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') saveDraftRef.current();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [open]);

  const set = <K extends keyof Answers>(key: K, value: Answers[K]): void =>
    setA((prev) => ({ ...prev, [key]: value }));

  const answered = useMemo(() => countAnswered(a), [a]);

  if (!open) return null;

  const buildResponse = (): PlaytestSurveyResponse => {
    const t = (s: string): string | undefined => {
      const v = s.trim().slice(0, TEXT_MAX);
      return v ? v : undefined;
    };
    const response: PlaytestSurveyResponse = {
      version: 2,
      endedBy,
      answeredCount: answered,
      skipped: answered === 0,
      submittedAt: new Date().toISOString(),
    };
    if (a.enjoy !== undefined) response.enjoy = a.enjoy;
    if (a.playAgainLikelihood !== undefined) {
      response.playAgainLikelihood = a.playAgainLikelihood;
    }
    if (a.knewHowToWin !== undefined) response.knewHowToWin = a.knewHowToWin;
    if (Object.keys(a.clarity).length > 0) response.clarity = a.clarity;
    if (a.rivalDifficulty !== undefined) {
      response.rivalDifficulty = a.rivalDifficulty;
    }
    if (a.rivalFair !== undefined) response.rivalFair = a.rivalFair;
    if (a.tutorialLength !== undefined) {
      response.tutorialLength = a.tutorialLength;
    }
    if (a.looks !== undefined) response.looks = a.looks;
    const texts: Array<[keyof PlaytestSurveyResponse, string]> = [
      ['howToWinText', a.howToWinText],
      ['stuckMoment', a.stuckMoment],
      ['discovered', a.discovered],
      ['unfairText', a.unfairText],
      ['tutorialNotes', a.tutorialNotes],
      ['bestMoment', a.bestMoment],
      ['worstMoment', a.worstMoment],
      ['anythingElse', a.anythingElse],
    ];
    for (const [key, raw] of texts) {
      const v = t(raw);
      if (v) (response as unknown as Record<string, unknown>)[key] = v;
    }
    return response;
  };
  const finish = (): void => onComplete(buildResponse());
  const saveDraft = (onStep: number): void =>
    onProgress({ ...buildResponse(), unfinishedAt: onStep + 1 });
  saveDraftRef.current = () => saveDraft(step);

  const isLast = step === TOTAL_QUESTIONS - 1;
  const next = (): void => {
    if (isLast) {
      finish();
      return;
    }
    saveDraft(step + 1);
    setStep(step + 1);
  };

  let title = '';
  let body: React.ReactNode = null;

  switch (step) {
    case 0:
      title = 'How much did you enjoy MoldX?';
      body = (
        <Scale
          max={7}
          value={a.enjoy}
          lowLabel="Not at all"
          highLabel="Very much"
          onChange={(n) => set('enjoy', n)}
        />
      );
      break;
    case 1:
      title =
        "If this weren't a test, how likely would you be to play another game right now?";
      body = (
        <Scale
          max={7}
          value={a.playAgainLikelihood}
          lowLabel="Very unlikely"
          highLabel="Very likely"
          onChange={(n) => set('playAgainLikelihood', n)}
        />
      );
      break;
    case 2:
      title = 'Did you know how to win?';
      body = (
        <div className="flex flex-col gap-4">
          <Choice<SurveyKnewHowToWin>
            options={[
              { id: 'yes', label: 'Yes' },
              { id: 'partly', label: 'Partly' },
              { id: 'no', label: 'No' },
            ]}
            value={a.knewHowToWin}
            onChange={(v) => set('knewHowToWin', v)}
          />
          <TextBox
            id="survey-win"
            label="How did you think you could win?"
            value={a.howToWinText}
            onChange={(v) => set('howToWinText', v)}
          />
        </div>
      );
      break;
    case 3:
      title = 'How clear was each of these?';
      body = (
        <div className="flex flex-col gap-3">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>1 = confusing</span>
            <span>5 = clear</span>
          </div>
          {CLARITY_TOPICS.map((topic) => {
            const current = a.clarity[topic.id];
            const setTopic = (v: number | 'not_noticed'): void =>
              setA((prev) => {
                const clarity = { ...prev.clarity };
                if (clarity[topic.id] === v) delete clarity[topic.id];
                else clarity[topic.id] = v;
                return { ...prev, clarity };
              });
            return (
              <div key={topic.id}>
                <div className="text-xs font-semibold text-slate-200">
                  {topic.label}
                </div>
                <div className="mt-1.5 grid grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,2.4fr)] gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={current === n}
                      aria-label={`${topic.label}: ${n} of 5`}
                      onClick={() => setTopic(n)}
                      className={`flex h-10 items-center justify-center rounded-lg border font-mono text-sm font-semibold transition-colors ${
                        current === n
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                          : 'border-white/12 bg-white/4 text-slate-300'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={current === 'not_noticed'}
                    onClick={() => setTopic('not_noticed')}
                    className={`flex h-10 items-center justify-center rounded-lg border px-1 text-[11px] font-semibold leading-tight transition-colors ${
                      current === 'not_noticed'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-white/12 bg-white/4 text-slate-400'
                    }`}
                  >
                    Didn&apos;t notice it
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      );
      break;
    case 4:
      title =
        'Was there a moment you felt stuck or confused? What were you trying to do?';
      body = (
        <TextBox
          id="survey-stuck"
          value={a.stuckMoment}
          onChange={(v) => set('stuckMoment', v)}
        />
      );
      break;
    case 5:
      title = 'Something you figured out on your own that surprised you?';
      body = (
        <TextBox
          id="survey-discovered"
          value={a.discovered}
          onChange={(v) => set('discovered', v)}
        />
      );
      break;
    case 6:
      title = 'The difficulty was…';
      body = (
        <Choice<SurveyRivalDifficulty>
          options={[
            { id: 'too_easy', label: 'Too easy' },
            { id: 'about_right', label: 'About right' },
            { id: 'too_hard', label: 'Too hard' },
          ]}
          value={a.rivalDifficulty}
          onChange={(v) => set('rivalDifficulty', v)}
        />
      );
      break;
    case 7:
      title = 'Did the rival feel fair?';
      body = (
        <div className="flex flex-col gap-4">
          <Scale
            max={5}
            value={a.rivalFair}
            lowLabel="Unfair"
            highLabel="Fair"
            onChange={(n) => set('rivalFair', n)}
          />
          {a.rivalFair !== undefined && a.rivalFair <= 2 && (
            <TextBox
              id="survey-unfair"
              label="What felt unfair?"
              value={a.unfairText}
              onChange={(v) => set('unfairText', v)}
            />
          )}
        </div>
      );
      break;
    case 8:
      title = 'The tutorial was…';
      body = (
        <div className="flex flex-col gap-4">
          <Choice<SurveyTutorialLength>
            options={[
              { id: 'too_long', label: 'Too long' },
              { id: 'about_right', label: 'About right' },
              { id: 'too_short', label: 'Too short' },
            ]}
            value={a.tutorialLength}
            onChange={(v) => set('tutorialLength', v)}
          />
          <TextBox
            id="survey-tutorial"
            label="Anything in it you'd cut, or wish it had explained?"
            value={a.tutorialNotes}
            onChange={(v) => set('tutorialNotes', v)}
          />
        </div>
      );
      break;
    case 9:
      title = 'Best moment?';
      body = (
        <TextBox
          id="survey-best"
          value={a.bestMoment}
          onChange={(v) => set('bestMoment', v)}
        />
      );
      break;
    case 10:
      title = 'Most frustrating moment?';
      body = (
        <TextBox
          id="survey-worst"
          value={a.worstMoment}
          onChange={(v) => set('worstMoment', v)}
        />
      );
      break;
    case 11:
      title = 'How appealing is the look of the game?';
      body = (
        <Scale
          max={5}
          value={a.looks}
          lowLabel="Not appealing"
          highLabel="Very appealing"
          onChange={(n) => set('looks', n)}
        />
      );
      break;
    default:
      title = 'Anything else?';
      body = (
        <TextBox
          id="survey-else"
          value={a.anythingElse}
          onChange={(v) => set('anythingElse', v)}
        />
      );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="survey-v2-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/90 p-3 backdrop-blur-md"
    >
      <div className="flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#121722] shadow-2xl">
        <div className="px-5 pt-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
            <span>
              Question {step + 1} of {TOTAL_QUESTIONS}
            </span>
            <button
              type="button"
              onClick={finish}
              className="-my-2 -mr-2 flex min-h-[44px] items-center px-2 underline underline-offset-2 hover:text-white"
            >
              Skip the rest
            </button>
          </div>
          <div
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={TOTAL_QUESTIONS}
            aria-valuenow={step + 1}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
          >
            <div
              className="h-full rounded-full bg-[#19e3c2] transition-all"
              style={{ width: `${((step + 1) / TOTAL_QUESTIONS) * 100}%` }}
            />
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-5">
          <h2
            id="survey-v2-title"
            className="text-lg font-bold leading-snug tracking-tight text-white"
          >
            {title}
          </h2>
          {body}
        </div>

        <div className="flex items-center gap-2 border-t border-white/10 bg-[#0d121d] px-5 py-3.5">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="min-h-[46px] rounded-xl border border-white/14 px-4 text-xs font-semibold text-slate-300 transition-colors hover:border-white/30 hover:text-white disabled:opacity-30"
          >
            Back
          </button>
          <button
            type="button"
            onClick={next}
            className="min-h-[46px] rounded-xl border border-white/14 px-4 text-xs font-semibold text-slate-300 transition-colors hover:border-white/30 hover:text-white"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={next}
            className="min-h-[46px] flex-1 rounded-xl bg-[#19e3c2] px-5 text-sm font-bold text-[#051d1a] shadow-lg transition-all hover:brightness-110 active:scale-[0.98]"
          >
            {isLast ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};
