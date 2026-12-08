import React, { useEffect, useState } from 'react';
import type {
  PlaytestSurveyResponse,
  SurveyRivalDifficulty,
} from './playtest';

interface PostGameSurveyModalProps {
  open: boolean;
  onComplete: (response: PlaytestSurveyResponse) => void;
}

export const PostGameSurveyModal: React.FC<PostGameSurveyModalProps> = ({
  open,
  onComplete,
}) => {
  const [fun, setFun] = useState<number | undefined>(undefined);
  const [rivalDifficulty, setRivalDifficulty] = useState<
    SurveyRivalDifficulty | undefined
  >(undefined);
  const [confusing, setConfusing] = useState('');
  const [wouldChange, setWouldChange] = useState('');
  const [playAgain, setPlayAgain] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    setFun(undefined);
    setRivalDifficulty(undefined);
    setConfusing('');
    setWouldChange('');
    setPlayAgain(undefined);
  }, [open]);

  if (!open) return null;

  const submit = (skipped: boolean) => {
    const trimmedConfusing = confusing.trim().slice(0, 300);
    const trimmedChange = wouldChange.trim().slice(0, 300);
    onComplete({
      ...(fun !== undefined ? { fun } : {}),
      ...(rivalDifficulty !== undefined ? { rivalDifficulty } : {}),
      ...(trimmedConfusing ? { confusing: trimmedConfusing } : {}),
      ...(trimmedChange ? { wouldChange: trimmedChange } : {}),
      ...(playAgain !== undefined ? { playAgain } : {}),
      skipped,
      submittedAt: new Date().toISOString(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="survey-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/86 p-3 backdrop-blur-md"
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#121722] shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
          <div>
            <h2
              id="survey-modal-title"
              className="text-base font-bold tracking-tight text-white"
            >
              Quick feedback (optional)
            </h2>
            <p className="text-xs text-slate-400">
              All questions are optional — skip anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={() => submit(true)}
            className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-slate-400 transition-colors hover:bg-white/8 hover:text-white"
          >
            Skip
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          {/* 1. Fun 1-5 */}
          <div>
            <div className="text-xs font-semibold text-slate-200">
              How fun was this game? (1–5)
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setFun((prev) => (prev === n ? undefined : n))}
                  className={`flex h-11 items-center justify-center rounded-lg border font-mono text-sm font-bold transition-colors ${
                    fun === n
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                      : 'border-white/12 bg-white/4 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Rival difficulty */}
          <div>
            <div className="text-xs font-semibold text-slate-200">
              The rival was:
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'too_easy', label: 'Too easy' },
                  { id: 'about_right', label: 'About right' },
                  { id: 'too_hard', label: 'Too hard' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setRivalDifficulty((prev) =>
                      prev === opt.id ? undefined : opt.id
                    )
                  }
                  className={`flex min-h-[42px] items-center justify-center rounded-lg border px-2 text-xs font-semibold transition-colors ${
                    rivalDifficulty === opt.id
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                      : 'border-white/12 bg-white/4 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. What was confusing? */}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="survey-confusing"
                className="text-xs font-semibold text-slate-200"
              >
                What was confusing?
              </label>
              <span className="font-mono text-[10px] text-slate-500">
                {confusing.length}/300
              </span>
            </div>
            <textarea
              id="survey-confusing"
              rows={2}
              maxLength={300}
              value={confusing}
              onChange={(e) => setConfusing(e.target.value.slice(0, 300))}
              placeholder="Optional…"
              className="mt-1.5 w-full resize-none rounded-lg border border-white/14 bg-[#0b101b] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none"
            />
          </div>

          {/* 4. What would you change? */}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="survey-change"
                className="text-xs font-semibold text-slate-200"
              >
                What would you change?
              </label>
              <span className="font-mono text-[10px] text-slate-500">
                {wouldChange.length}/300
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Please don&apos;t write personal details.
            </p>
            <textarea
              id="survey-change"
              rows={2}
              maxLength={300}
              value={wouldChange}
              onChange={(e) => setWouldChange(e.target.value.slice(0, 300))}
              placeholder="Optional…"
              className="mt-1.5 w-full resize-none rounded-lg border border-white/14 bg-[#0b101b] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none"
            />
          </div>

          {/* 5. Would you play again? */}
          <div>
            <div className="text-xs font-semibold text-slate-200">
              Would you play again?
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  { val: true, label: 'Yes' },
                  { val: false, label: 'No' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() =>
                    setPlayAgain((prev) =>
                      prev === opt.val ? undefined : opt.val
                    )
                  }
                  className={`flex h-11 items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                    playAgain === opt.val
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                      : 'border-white/12 bg-white/4 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0d121d] px-5 py-3.5">
          <button
            type="button"
            onClick={() => submit(true)}
            className="min-h-[44px] rounded-xl border border-white/14 px-4 text-xs font-semibold text-slate-300 transition-colors hover:border-white/30 hover:text-white"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => submit(false)}
            className="min-h-[44px] flex-1 rounded-xl bg-[#19e3c2] px-5 text-sm font-bold text-[#051d1a] shadow-lg transition-all hover:brightness-110 active:scale-[0.98]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
