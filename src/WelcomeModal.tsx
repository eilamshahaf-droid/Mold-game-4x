import React, { useEffect, useState } from 'react';

interface WelcomeModalProps {
  open: boolean;
  accentColor: string;
  accentTextColor: string;
  accentContrastText: string;
  onFinish: () => void;
}

interface WelcomePage {
  title: string;
  body: string;
}

const WELCOME_PAGES: readonly WelcomePage[] = [
  {
    title: 'Welcome to Mold City',
    body: 'You are a mold colony on a slice of bread. Grow, feed, evolve and push out a rival mold before the bread is gone. One game takes about 20 minutes.',
  },
  {
    title: 'How to play',
    body: "Tap a hex next to your colony to claim it. Tap your own hex to build. Tap END TURN when you're done. Everything is turn by turn, so take your time.",
  },
  {
    title: 'This is a test build',
    body: "Things may break or feel unbalanced. That's why you're here. Use the Feedback button in the menu to tell us what happened.",
  },
];

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  open,
  accentColor,
  accentTextColor,
  accentContrastText,
  onFinish,
}) => {
  const [pageIndex, setPageIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setPageIndex(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onFinish]);

  if (!open) return null;

  const page = WELCOME_PAGES[pageIndex];
  const isLast = pageIndex === WELCOME_PAGES.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/88 p-4 backdrop-blur-md"
    >
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#111622] shadow-2xl">
        {/* Progress header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2" aria-label={`Page ${pageIndex + 1} of ${WELCOME_PAGES.length}`}>
            {WELCOME_PAGES.map((_, idx) => (
              <span
                key={idx}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: idx === pageIndex ? 22 : 8,
                  backgroundColor:
                    idx === pageIndex
                      ? accentColor
                      : 'rgba(255, 255, 255, 0.2)',
                }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={onFinish}
            className="text-xs font-semibold text-slate-400 transition-colors hover:text-white"
          >
            Skip
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-[210px] flex-col justify-center gap-3 px-6 py-7">
          <div
            className="font-mono text-[11px] font-semibold uppercase tracking-widest"
            style={{ color: accentTextColor }}
          >
            {pageIndex + 1} / {WELCOME_PAGES.length}
          </div>
          <h2
            id="welcome-modal-title"
            className="text-2xl font-bold tracking-tight text-white"
          >
            {page.title}
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            {page.body}
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0d121d] px-5 py-3.5">
          <button
            type="button"
            onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
            disabled={pageIndex === 0}
            className="rounded-lg border border-white/12 px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/25 hover:text-white disabled:invisible"
          >
            Back
          </button>

          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onFinish();
              } else {
                setPageIndex((i) => i + 1);
              }
            }}
            className="min-w-[116px] rounded-xl px-5 py-2.5 text-sm font-bold tracking-wide shadow-lg transition-all hover:brightness-110 active:scale-[0.98]"
            style={{
              backgroundColor: accentColor,
              color: accentContrastText,
            }}
          >
            {isLast ? 'Start' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};
