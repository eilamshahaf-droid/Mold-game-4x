import React, { useEffect, useState } from 'react';
import { GameState } from './rules';
import {
  BUILD_VERSION_LABEL,
  buildFeedbackReport,
  copyTextToClipboard,
} from './testerTools';

interface FeedbackModalProps {
  open: boolean;
  gameState: GameState;
  logLines: string[];
  accentColor: string;
  accentContrastText: string;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  gameState,
  logLines,
  accentColor,
  accentContrastText,
  onClose,
}) => {
  const [note, setNote] = useState('');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (!open) return;
    setCopyStatus('idle');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    const report = buildFeedbackReport({
      note,
      gameState,
      logLines,
    });
    const ok = await copyTextToClipboard(report);
    setCopyStatus(ok ? 'copied' : 'failed');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0b0d12]/80 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#111622] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h2
              id="feedback-modal-title"
              className="text-base font-bold tracking-tight text-white"
            >
              Feedback
            </h2>
            <p className="font-mono text-[10px] text-slate-400">
              {BUILD_VERSION_LABEL} · Seed {gameState.seed} · Turn {gameState.turn}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-sm font-bold text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-3 p-4">
          <label
            htmlFor="feedback-note"
            className="text-xs font-semibold text-slate-200"
          >
            What happened? What felt good or bad?
          </label>
          <textarea
            id="feedback-note"
            rows={5}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (copyStatus !== 'idle') setCopyStatus('idle');
            }}
            placeholder="What happened? What felt good or bad?"
            className="w-full resize-none rounded-xl border border-white/14 bg-[#0b0f17] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-white/40 focus:outline-none"
          />

          <p className="text-[11px] leading-snug text-slate-400">
            Includes build version, seed, map, molds, difficulty, turn, hex counts,
            resources, and the last 10 log lines. Nothing is sent over the network.
          </p>

          <button
            type="button"
            onClick={handleCopy}
            className="flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold tracking-wide shadow-lg transition-all hover:brightness-110 active:scale-[0.985]"
            style={{
              backgroundColor: accentColor,
              color: accentContrastText,
            }}
          >
            {copyStatus === 'copied'
              ? 'Copied report!'
              : copyStatus === 'failed'
                ? 'Could not copy — try again'
                : 'Copy report'}
          </button>

          <p className="text-center text-xs font-medium text-slate-300">
            Paste this in a message to Eilam.
          </p>
        </div>
      </div>
    </div>
  );
};
