import React, { useEffect, useRef, useState } from 'react';
import {
  GameState,
  getDifficultyDefinition,
  getMoldDefinition,
} from './rules';
import {
  MANUAL_SLOT_IDS,
  MANUAL_SLOT_LABELS,
  ManualSlotId,
  SaveRecord,
  SaveStoreMap,
  SavedSlotId,
  deleteSaveSlot,
  deserializeGameState,
  exportRecordToJson,
  exportSaveToJson,
  formatSavedTimestamp,
  loadSaveStore,
  parseImportedSaveJson,
  saveToSlot,
} from './saves';
import {
  getCloudAutoUpload,
  getUploadQueueCount,
  retryQueuedGameUploads,
  setCloudAutoUpload,
  testCloudSave,
} from './gameLog';
import { signInWithGoogle, signOutFromFirebase } from './firebase';
import { CONFIG } from './rules';
import { GameMenu } from './GameMenu';

export interface CloudUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
}

interface SaveModalProps {
  open: boolean;
  mode: 'ingame' | 'start';
  currentState: GameState | null;
  accentColor: string;
  accentTextColor: string;
  accentContrastText: string;
  cloudUser?: CloudUserInfo | null;
  onLoadState: (state: GameState, label: string) => void;
  onSavesChanged: () => void;
  onReturnToMenu?: () => void;
  onOpenFeedback?: () => void;
  onOpenFieldGuide?: () => void;
  onOpenHowToPlay?: () => void;
  onEndTest?: () => void;
  onOpenGameLog?: () => void;
  reduceEffects?: boolean;
  onToggleReduceEffects?: (enabled: boolean) => void;
  soundOn?: boolean;
  onToggleSound?: (enabled: boolean) => void;
  musicOn?: boolean;
  onToggleMusic?: (enabled: boolean) => void;
  onOpenTestPanel?: () => void;
  onClose: () => void;
}

function triggerJsonDownload(jsonContent: string, filename: string): void {
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeExportFilename(turn: number, seed: number): string {
  return `moldx-turn-${turn}-seed-${seed}.json`;
}

export const SaveModal: React.FC<SaveModalProps> = ({
  open,
  mode,
  currentState,
  accentColor,
  accentTextColor,
  accentContrastText,
  cloudUser = null,
  onLoadState,
  onSavesChanged,
  onReturnToMenu,
  onOpenFeedback,
  onOpenFieldGuide,
  onOpenHowToPlay,
  onEndTest,
  onOpenGameLog,
  reduceEffects = false,
  onToggleReduceEffects,
  soundOn = true,
  onToggleSound,
  musicOn = true,
  onToggleMusic,
  onOpenTestPanel,
  onClose,
}) => {
  // Paid playtest build: the in-game menu keeps only settings, the autosave and End test
  const minimal = CONFIG.playtestMinimal && mode === 'ingame';
  const [store, setStore] = useState<SaveStoreMap>(() => loadSaveStore());
  const [saveNameDraft, setSaveNameDraft] = useState<string>('');
  const [confirmOverwriteSlot, setConfirmOverwriteSlot] =
    useState<ManualSlotId | null>(null);
  const [confirmDeleteSlot, setConfirmDeleteSlot] =
    useState<SavedSlotId | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [cloudAutoUpload, setCloudAutoUploadState] = useState<boolean>(() =>
    getCloudAutoUpload()
  );
  const [queuedUploads, setQueuedUploads] = useState<number>(() =>
    getUploadQueueCount()
  );
  const [cloudStatus, setCloudStatus] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState<boolean>(false);
  const [isTestingCloud, setIsTestingCloud] = useState<boolean>(false);
  const [isSyncingQueue, setIsSyncingQueue] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setStore(loadSaveStore());
    setSaveNameDraft('');
    setConfirmOverwriteSlot(null);
    setConfirmDeleteSlot(null);
    setFeedback(null);
    setCloudAutoUploadState(getCloudAutoUpload());
    setQueuedUploads(getUploadQueueCount());
    setCloudStatus(null);
    setIsAuthBusy(false);
    setIsTestingCloud(false);
    setIsSyncingQueue(false);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleToggleCloudAuto = () => {
    const nextAuto = !cloudAutoUpload;
    setCloudAutoUpload(nextAuto);
    setCloudAutoUploadState(nextAuto);
    setCloudStatus(null);
  };

  const handleSignIn = async () => {
    if (isAuthBusy) return;
    setIsAuthBusy(true);
    setCloudStatus(null);
    try {
      await signInWithGoogle();
      setCloudStatus({ kind: 'ok', text: 'Signed in to Firebase ✓' });
      const { uploadedCount } = await retryQueuedGameUploads();
      setQueuedUploads(getUploadQueueCount());
      if (uploadedCount > 0) {
        setCloudStatus({
          kind: 'ok',
          text: `Signed in and synced ${uploadedCount} queued ${uploadedCount === 1 ? 'game' : 'games'} ✓`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      setCloudStatus({ kind: 'error', text: msg });
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (isAuthBusy) return;
    setIsAuthBusy(true);
    setCloudStatus(null);
    try {
      await signOutFromFirebase();
      setCloudStatus({ kind: 'ok', text: 'Signed out.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-out failed';
      setCloudStatus({ kind: 'error', text: msg });
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleTestCloudSave = async () => {
    if (isTestingCloud) return;
    setIsTestingCloud(true);
    setCloudStatus(null);
    const result = await testCloudSave();
    setIsTestingCloud(false);
    setCloudStatus({
      kind: result.ok ? 'ok' : 'error',
      text: result.message,
    });
  };

  const handleSyncQueued = async () => {
    if (isSyncingQueue) return;
    setIsSyncingQueue(true);
    setCloudStatus(null);
    const { uploadedCount, failedCount } = await retryQueuedGameUploads();
    setQueuedUploads(getUploadQueueCount());
    setIsSyncingQueue(false);
    if (failedCount > 0) {
      setCloudStatus({
        kind: 'error',
        text: `Synced ${uploadedCount}, ${failedCount} failed — will retry.`,
      });
    } else if (uploadedCount > 0) {
      setCloudStatus({
        kind: 'ok',
        text: `Synced ${uploadedCount} queued ${uploadedCount === 1 ? 'game' : 'games'} ✓`,
      });
    } else {
      setCloudStatus({ kind: 'ok', text: 'All games are up to date.' });
    }
  };

  const refreshStore = () => {
    setStore(loadSaveStore());
    onSavesChanged();
  };

  const handleSaveToSlot = (slotId: ManualSlotId, isOccupied: boolean) => {
    if (!currentState) return;
    if (isOccupied && confirmOverwriteSlot !== slotId) {
      setConfirmOverwriteSlot(slotId);
      setConfirmDeleteSlot(null);
      return;
    }

    const saved = saveToSlot(slotId, currentState, saveNameDraft);
    setConfirmOverwriteSlot(null);
    setConfirmDeleteSlot(null);
    if (saved) {
      setSaveNameDraft('');
      refreshStore();
      setFeedback({
        kind: 'ok',
        text: `Saved to ${MANUAL_SLOT_LABELS[slotId]}`,
      });
    } else {
      setFeedback({
        kind: 'error',
        text: 'Could not save to browser storage. Try exporting a save file instead.',
      });
    }
  };

  const handleLoadRecord = (record: SaveRecord) => {
    const restored = deserializeGameState(record.state);
    if (!restored) {
      setFeedback({
        kind: 'error',
        text: 'This save slot appears damaged and could not be loaded.',
      });
      return;
    }
    onLoadState(restored, record.meta.name);
    onClose();
  };

  const handleDeleteSlot = (slotId: SavedSlotId) => {
    if (confirmDeleteSlot !== slotId) {
      setConfirmDeleteSlot(slotId);
      setConfirmOverwriteSlot(null);
      return;
    }
    deleteSaveSlot(slotId);
    setConfirmDeleteSlot(null);
    refreshStore();
    setFeedback({
      kind: 'ok',
      text:
        slotId === 'autosave'
          ? 'Cleared autosave'
          : `Cleared ${MANUAL_SLOT_LABELS[slotId]}`,
    });
  };

  const handleExportCurrent = () => {
    if (!currentState) return;
    const json = exportSaveToJson(currentState, saveNameDraft);
    triggerJsonDownload(
      json,
      makeExportFilename(currentState.turn, currentState.seed)
    );
    setFeedback({ kind: 'ok', text: 'Downloaded current match save file' });
  };

  const handleExportRecord = (record: SaveRecord) => {
    const json = exportRecordToJson(record);
    triggerJsonDownload(
      json,
      makeExportFilename(record.meta.turn, record.meta.seed)
    );
    setFeedback({
      kind: 'ok',
      text: `Downloaded ${record.meta.name}`,
    });
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseImportedSaveJson(text);
      if ('error' in parsed) {
        setFeedback({ kind: 'error', text: parsed.error });
        return;
      }
      onLoadState(parsed.state, parsed.meta.name);
      onClose();
    };
    reader.onerror = () => {
      setFeedback({ kind: 'error', text: 'Failed to read the selected file.' });
    };
    reader.readAsText(file);
  };

  if (minimal) {
    return (
      <GameMenu
        soundOn={soundOn}
        onToggleSound={onToggleSound}
        musicOn={musicOn}
        onToggleMusic={onToggleMusic}
        reduceEffects={reduceEffects}
        onToggleReduceEffects={onToggleReduceEffects}
        onOpenTestPanel={onOpenTestPanel}
        onReturnToMenu={onReturnToMenu}
        onEndTest={onEndTest}
        onClose={onClose}
      />
    );
  }

  const renderSlotMeta = (record: SaveRecord) => {
    const pDef = getMoldDefinition(record.meta.playerMold);
    const rDef = getMoldDefinition(record.meta.rivalMold);
    const diffDef = getDifficultyDefinition(record.meta.difficulty);
    return (
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-xs font-bold leading-snug text-white sm:text-sm">
            {record.meta.name}
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {formatSavedTimestamp(record.meta.savedAt)}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-snug text-slate-300">
          <span>
            <span className="font-semibold" style={{ color: pDef.textColor }}>
              {pDef.name}
            </span>{' '}
            <span className="text-slate-500">vs</span>{' '}
            <span className="font-semibold" style={{ color: rDef.textColor }}>
              {rDef.name}
            </span>
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-slate-200">
            Turn {record.meta.turn}/{record.meta.turnLimit}
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span>{diffDef.label}</span>
          {record.meta.isGameOver && (
            <>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span
                className="font-semibold"
                style={{
                  color:
                    record.meta.winner === 'player'
                      ? pDef.textColor
                      : rDef.textColor,
                }}
              >
                {record.meta.winner === 'player' ? 'Victory' : 'Defeat'}
              </span>
            </>
          )}
        </div>
        <div className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400">
          Hexes {record.meta.playerHexes}–{record.meta.rivalHexes} · Spores{' '}
          {record.meta.playerSpores}–{record.meta.rivalSpores} · Seed{' '}
          {record.meta.seed}
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="saves-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0d12]/82 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#121722] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div>
            <h2
              id="saves-modal-title"
              className="text-base font-bold tracking-tight text-white sm:text-lg"
            >
              {mode === 'ingame' ? 'Game Menu' : 'Saved Games'}
            </h2>
            <p className="text-[11px] text-slate-400">
              {minimal
                ? ''
                : mode === 'ingame'
                  ? 'Save or load a match, open the Field Guide, or send feedback.'
                  : 'Resume a saved match or import a save file.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save options"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex flex-col gap-3 overflow-y-auto p-3.5 sm:p-4">
          {feedback && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                feedback.kind === 'error'
                  ? 'border-rose-400/35 bg-rose-500/12 text-rose-200'
                  : 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Settings: Reduce effects + GitHub auto-upload */}
          <section className="flex flex-col gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Settings
            </h3>

            {mode === 'ingame' && onToggleSound && (
              <button
                type="button"
                role="switch"
                aria-checked={soundOn}
                onClick={() => onToggleSound(!soundOn)}
                className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151b28] px-3 text-xs font-semibold text-slate-100"
              >
                Sound
                <span style={{ color: accentTextColor }}>{soundOn ? 'On' : 'Off'}</span>
              </button>
            )}

            {mode === 'ingame' && soundOn && onToggleMusic && (
              <button
                type="button"
                role="switch"
                aria-checked={musicOn}
                onClick={() => onToggleMusic(!musicOn)}
                className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151b28] px-3 text-xs font-semibold text-slate-100"
              >
                Music
                <span style={{ color: accentTextColor }}>{musicOn ? 'On' : 'Off'}</span>
              </button>
            )}

            {mode === 'ingame' && onToggleReduceEffects && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151b28] px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100">
                    Reduce effects
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Turns off ambient spores, breathing, and water shimmer to save battery.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reduceEffects}
                  onClick={() => onToggleReduceEffects(!reduceEffects)}
                  className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors"
                  style={{
                    backgroundColor: reduceEffects
                      ? accentColor
                      : 'rgba(255, 255, 255, 0.12)',
                    borderColor: reduceEffects
                      ? accentColor
                      : 'rgba(255, 255, 255, 0.2)',
                  }}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      reduceEffects ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            )}

            {!minimal && (
              <div className="flex flex-col gap-2.5 rounded-xl border border-white/10 bg-[#151b28] px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">
                      Cloud game log (Firebase)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Saves completed and abandoned games automatically — no token needed.
                      {queuedUploads > 0
                        ? ` ${queuedUploads} queued to sync.`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Save games to cloud automatically"
                    aria-checked={cloudAutoUpload}
                    onClick={handleToggleCloudAuto}
                    className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors"
                    style={{
                      backgroundColor: cloudAutoUpload
                        ? accentColor
                        : 'rgba(255, 255, 255, 0.12)',
                      borderColor: cloudAutoUpload
                        ? accentColor
                        : 'rgba(255, 255, 255, 0.2)',
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        cloudAutoUpload ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {cloudUser ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0d111a] px-2.5 py-1.5">
                      <div className="min-w-0 truncate text-[11px] text-emerald-300">
                        Signed in as{' '}
                        <span className="font-semibold text-slate-100">
                          {cloudUser.email || cloudUser.displayName || 'Google user'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        disabled={isAuthBusy}
                        className="shrink-0 rounded border border-white/12 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50"
                      >
                        Sign out
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleTestCloudSave()}
                        disabled={isTestingCloud}
                        className="rounded-lg border border-white/16 bg-white/8 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isTestingCloud ? 'Testing…' : 'Test cloud save'}
                      </button>
                      {queuedUploads > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleSyncQueued()}
                          disabled={isSyncingQueue}
                          className="rounded-lg border border-white/16 bg-white/6 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isSyncingQueue
                            ? 'Syncing…'
                            : `Sync queued (${queuedUploads})`}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void handleSignIn()}
                      disabled={isAuthBusy}
                      className="rounded-lg px-3.5 py-1.5 text-xs font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                      style={{
                        backgroundColor: accentColor,
                        color: accentContrastText,
                      }}
                    >
                      {isAuthBusy ? 'Signing in…' : 'Sign in with Google'}
                    </button>
                  </div>
                )}

                {cloudStatus && (
                  <div
                    role="status"
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      cloudStatus.kind === 'error'
                        ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                        : 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
                    }`}
                  >
                    {cloudStatus.text}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Autosave Slot */}
          <section className="flex flex-col gap-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Autosave
            </h3>
            {store.autosave ? (
              <div className="flex flex-col gap-2.5 rounded-xl border border-white/12 bg-[#161d2c] p-3">
                {renderSlotMeta(store.autosave)}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleLoadRecord(store.autosave!)}
                    className="rounded-lg px-3 py-1.5 text-xs font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.98]"
                    style={{
                      backgroundColor: accentColor,
                      color: accentContrastText,
                    }}
                  >
                    {mode === 'start' ? 'Continue' : 'Load'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportRecord(store.autosave!)}
                    className="rounded-lg border border-white/14 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/12"
                  >
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSlot('autosave')}
                    className={`ml-auto rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      confirmDeleteSlot === 'autosave'
                        ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
                        : 'border-white/10 bg-transparent text-slate-400 hover:border-rose-400/35 hover:text-rose-200'
                    }`}
                  >
                    {confirmDeleteSlot === 'autosave' ? 'Confirm delete?' : 'Delete'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/10 bg-[#141a26]/60 px-3 py-2.5 text-xs text-slate-400">
                No autosave yet. Playing a match automatically saves your progress here.
              </div>
            )}
          </section>

          {/* Manual Save Slots */}
          {!minimal && (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Save Slots
                </h3>
              </div>

              {mode === 'ingame' && currentState && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={48}
                    value={saveNameDraft}
                    onChange={(e) => setSaveNameDraft(e.target.value)}
                    placeholder="Optional save label (e.g. Before attack)"
                    aria-label="Optional save label"
                    className="w-full rounded-lg border border-white/14 bg-[#0d111a] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-white/40 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex flex-col gap-2">
                {MANUAL_SLOT_IDS.map((slotId) => {
                  const record = store[slotId];
                  const isConfirmOverwrite = confirmOverwriteSlot === slotId;
                  const isConfirmDelete = confirmDeleteSlot === slotId;

                  return (
                    <div
                      key={slotId}
                      className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#151b28] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="shrink-0 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: record ? accentTextColor : '#94a3b8' }}
                        >
                          {MANUAL_SLOT_LABELS[slotId]}
                        </span>
                        {record ? (
                          renderSlotMeta(record)
                        ) : (
                          <div className="flex-1 text-xs text-slate-400">
                            Empty slot
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {mode === 'ingame' && currentState && (
                          <button
                            type="button"
                            onClick={() => handleSaveToSlot(slotId, record !== null)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold tracking-wide transition-all active:scale-[0.98] ${
                              isConfirmOverwrite
                                ? 'border border-amber-400/70 bg-amber-500/25 text-amber-100'
                                : record
                                  ? 'border border-white/16 bg-white/8 text-slate-100 hover:bg-white/14'
                                  : 'hover:brightness-110'
                            }`}
                            style={
                              !record && !isConfirmOverwrite
                                ? {
                                    backgroundColor: accentColor,
                                    color: accentContrastText,
                                  }
                                : undefined
                            }
                          >
                            {isConfirmOverwrite
                              ? 'Confirm overwrite?'
                              : record
                                ? 'Overwrite'
                                : 'Save here'}
                          </button>
                        )}

                        {record && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleLoadRecord(record)}
                              className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all hover:brightness-115 active:scale-[0.98]"
                              style={{
                                borderColor: `${accentColor}66`,
                                backgroundColor: `${accentColor}20`,
                                color: accentTextColor,
                              }}
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportRecord(record)}
                              className="rounded-lg border border-white/14 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/12"
                            >
                              Export
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slotId)}
                              className={`ml-auto rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                isConfirmDelete
                                  ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
                                  : 'border-white/10 bg-transparent text-slate-400 hover:border-rose-400/35 hover:text-rose-200'
                              }`}
                            >
                              {isConfirmDelete ? 'Confirm delete?' : 'Delete'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* File Export / Import */}
          {!minimal && (
            <section className="flex flex-col gap-2 border-t border-white/10 pt-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Save File (.json)
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {mode === 'ingame' && currentState && (
                  <button
                    type="button"
                    onClick={handleExportCurrent}
                    className="flex min-h-[40px] items-center justify-center rounded-lg border border-white/14 bg-white/6 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-white/28 hover:bg-white/12 active:scale-[0.98]"
                  >
                    Export current match
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex min-h-[40px] items-center justify-center rounded-lg border border-white/14 bg-white/6 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-white/28 hover:bg-white/12 active:scale-[0.98] ${
                    mode === 'start' ? 'sm:col-span-2' : ''
                  }`}
                >
                  Import save file
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        {(mode === 'ingame' || onOpenGameLog) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0e131e] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'ingame' && onOpenFeedback && !minimal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFeedback();
                  }}
                  className="rounded-lg border px-3 py-1.5 text-xs font-bold transition-all hover:brightness-115 active:scale-[0.98]"
                  style={{
                    borderColor: `${accentColor}66`,
                    backgroundColor: `${accentColor}22`,
                    color: accentTextColor,
                  }}
                >
                  Feedback
                </button>
              )}
              {mode === 'ingame' && onOpenFieldGuide && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFieldGuide();
                  }}
                  className="rounded-lg border border-white/14 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/28 hover:bg-white/12"
                >
                  Field Guide
                </button>
              )}
              {mode === 'ingame' && onOpenHowToPlay && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenHowToPlay();
                  }}
                  className="rounded-lg border border-white/14 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/28 hover:bg-white/12"
                >
                  How to Play
                </button>
              )}
              {mode === 'ingame' && onEndTest && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEndTest();
                  }}
                  className="rounded-lg border border-amber-400/40 bg-amber-500/12 px-3 py-1.5 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500/22"
                >
                  End test
                </button>
              )}
              {onOpenGameLog && !minimal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGameLog();
                  }}
                  className="rounded-lg border border-white/14 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/28 hover:bg-white/12"
                >
                  Game log
                </button>
              )}
              {mode === 'ingame' && onReturnToMenu && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReturnToMenu();
                  }}
                  className="rounded-lg border border-white/14 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/28 hover:bg-white/12"
                >
                  Start screen
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-bold text-slate-300 transition-colors hover:text-white"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
