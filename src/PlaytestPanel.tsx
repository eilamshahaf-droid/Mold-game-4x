import React, { useEffect, useState } from 'react';
import {
  deleteLocalPlaytestData,
  downloadTesterBackupJson,
  getLastPlaytestSyncError,
  getPlaytestConsent,
  getPlaytestSaveStatus,
  retryPendingPlaytestSaves,
} from './playtest';
import { copyTextToClipboard } from './testerTools';

interface PlaytestPanelProps {
  visible: boolean;
  isPlaying: boolean;
  statusVersion: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The floating pill. Off in the minimal build, where the game menu opens the panel. */
  showTrigger: boolean;
  onOpenGuide?: () => void;
  onDataDeleted: () => void;
  onSyncComplete?: () => void;
}

export const PlaytestPanel: React.FC<PlaytestPanelProps> = ({
  visible,
  isPlaying,
  statusVersion,
  open,
  onOpenChange: setOpen,
  showTrigger,
  onOpenGuide,
  onDataDeleted,
  onSyncComplete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState(() => getPlaytestSaveStatus());
  const [syncError, setSyncError] = useState<string | null>(() =>
    getLastPlaytestSyncError()
  );

  useEffect(() => {
    setStatus(getPlaytestSaveStatus());
    setSyncError(getLastPlaytestSyncError());
  }, [open, statusVersion]);

  useEffect(() => {
    if (!open) {
      setConfirmDelete(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  if (!visible) return null;

  const consent = getPlaytestConsent();

  const handleCopyCode = async () => {
    if (!consent.testerCode) return;
    const ok = await copyTextToClipboard(consent.testerCode);
    if (ok) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    }
  };

  const handleRetrySync = async () => {
    setSyncing(true);
    try {
      await retryPendingPlaytestSaves();
      setStatus(getPlaytestSaveStatus());
      setSyncError(getLastPlaytestSyncError());
      onSyncComplete?.();
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmDelete = () => {
    deleteLocalPlaytestData();
    setConfirmDelete(false);
    setOpen(false);
    onDataDeleted();
  };

  return (
    <>
      {showTrigger && (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open playtest panel"
        className={`fixed left-3 z-20 flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/18 bg-[#121722]/92 px-3 py-1.5 text-xs font-semibold text-slate-100 shadow-lg backdrop-blur-md transition-colors hover:border-emerald-400/50 hover:bg-[#192233] active:scale-[0.97] ${
          isPlaying
            ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+82px)]'
            : 'bottom-[calc(env(safe-area-inset-bottom,0px)+14px)]'
        }`}
      >
        <span>Test</span>
      </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="playtest-panel-title"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/82 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="agar w-full max-w-sm overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h2
                id="playtest-panel-title"
                className="text-base font-bold tracking-tight text-white"
              >
                Test data
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close playtest panel"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-sm text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3.5 p-4">
              {/* Tester code */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0d1320] px-3.5 py-2.5">
                <div>
                  <div className="text-[12px] text-slate-400">
                    Your anonymous tester code
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold tracking-wider text-emerald-300">
                    {consent.testerCode || '—'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="min-h-[44px] rounded-lg border border-white/14 bg-white/6 px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/12"
                >
                  {copiedCode ? 'Copied' : 'Copy'}
                </button>
              </div>

              {/* Auto-save counter */}
              <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-[#0d1320] px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-emerald-200">
                    {status.pendingCount === 0 && '✓ '}
                    {status.savedCount} of {status.totalCount}{' '}
                    {status.totalCount === 1 ? 'game' : 'games'} saved
                    automatically
                  </div>
                  {status.pendingCount > 0 && (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => void handleRetrySync()}
                      className="shrink-0 rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[12px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-50"
                    >
                      {syncing ? 'Syncing…' : 'Retry'}
                    </button>
                  )}
                </div>
                {status.pendingCount > 0 && syncError && (
                  <div className="break-words text-[12px] leading-snug text-amber-300/90">
                    Sync note: {syncError}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-2">
                {onOpenGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenGuide();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/20"
                  >
                    How to play (guide)
                  </button>
                )}

                <button
                  type="button"
                  onClick={downloadTesterBackupJson}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/16 bg-white/6 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/12"
                >
                  Download my data (backup)
                </button>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/18"
                  >
                    Delete my test data
                  </button>
                ) : (
                  <div className="rounded-xl border border-rose-400/45 bg-rose-500/15 p-3">
                    <p className="text-xs leading-relaxed text-rose-100">
                      This clears your local test games, tester code, and
                      consent on this device. To also remove already-uploaded
                      games from the developer&apos;s database, send your code (
                      <span className="font-mono font-bold">
                        {consent.testerCode}
                      </span>
                      ) to whoever shared the game.
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-[44px] flex-1 rounded-lg border border-white/16 bg-white/8 text-xs font-semibold text-slate-200 hover:bg-white/14"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDelete}
                        className="min-h-[44px] flex-1 rounded-lg bg-rose-500 text-xs font-bold text-white hover:bg-rose-400"
                      >
                        Confirm delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
