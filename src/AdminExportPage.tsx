import React, { useEffect, useState } from 'react';
import {
  signInWithGoogle,
  signOutFromFirebase,
  subscribeToFirebaseAuth,
} from './firebase';
import {
  AdminExportDocument,
  fetchAllPlaytestGamesForAdmin,
  triggerAdminExportDownload,
  triggerAdminSurveyCsvDownload,
} from './playtest';

interface AdminExportPageProps {
  onExit: () => void;
}

export const AdminExportPage: React.FC<AdminExportPageProps> = ({ onExit }) => {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [busyAuth, setBusyAuth] = useState(false);
  const [busyDownload, setBusyDownload] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastDocs, setLastDocs] = useState<AdminExportDocument[] | null>(null);

  useEffect(() => {
    const unsub = subscribeToFirebaseAuth((user) => {
      setUserEmail(user?.email ?? null);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const handleSignIn = async () => {
    setBusyAuth(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setErrorMessage(`Sign-in failed: ${msg}`);
      }
    } finally {
      setBusyAuth(false);
    }
  };

  const handleSignOut = async () => {
    setBusyAuth(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setLastDocs(null);
    try {
      await signOutFromFirebase();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAuth(false);
    }
  };

  const handleDownloadAll = async () => {
    setBusyDownload(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const docs = await fetchAllPlaytestGamesForAdmin();
      setLastDocs(docs);
      triggerAdminExportDownload(docs);
      setStatusMessage(
        `Downloaded ${docs.length} ${docs.length === 1 ? 'game' : 'games'} from Firestore.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission')) {
        setErrorMessage(
          'Access denied by Firestore rules. Sign in with the owner Google email configured in firestore.rules.'
        );
      } else {
        setErrorMessage(`Export failed: ${msg}`);
      }
    } finally {
      setBusyDownload(false);
    }
  };

  const handleDownloadSurveyCsv = async () => {
    setBusyDownload(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const docs = lastDocs ?? (await fetchAllPlaytestGamesForAdmin());
      setLastDocs(docs);
      const rows = triggerAdminSurveyCsvDownload(docs);
      setStatusMessage(
        `Downloaded survey answers from ${rows} ${rows === 1 ? 'game' : 'games'}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(`Survey export failed: ${msg}`);
    } finally {
      setBusyDownload(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#0b0d12] px-4 py-8 text-slate-100">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-5 rounded-2xl border border-white/14 bg-[#121722] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs font-medium text-emerald-300">
              MoldX · Owner Export
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              Playtest Data Export
            </h1>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[36px] rounded-lg border border-white/14 bg-white/6 px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/12"
          >
            Back to game
          </button>
        </div>

        <p className="text-sm leading-relaxed text-slate-300">
          Reads the entire <span className="font-mono text-white">games</span>{' '}
          collection from Firestore and downloads one JSON file with every
          document&apos;s parsed playtest record. Only the owner Google email can
          read.
        </p>

        <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0d1320] p-4">
          {!authReady ? (
            <div className="text-xs text-slate-400">Checking sign-in…</div>
          ) : !userEmail ? (
            <>
              <div className="text-xs text-slate-300">Not signed in.</div>
              <button
                type="button"
                disabled={busyAuth}
                onClick={() => void handleSignIn()}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-[#19e3c2] px-4 text-sm font-bold text-[#051d1a] transition-all hover:brightness-110 disabled:opacity-50"
              >
                {busyAuth ? 'Signing in…' : 'Sign in with Google'}
              </button>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 text-xs text-slate-300">
                  Signed in as{' '}
                  <span className="font-semibold text-emerald-300">
                    {userEmail}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyAuth}
                  onClick={() => void handleSignOut()}
                  className="rounded-lg border border-white/14 bg-white/6 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/12 disabled:opacity-50"
                >
                  Sign out
                </button>
              </div>

              <button
                type="button"
                disabled={busyDownload}
                onClick={() => void handleDownloadAll()}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-[#19e3c2] px-4 text-sm font-bold text-[#051d1a] shadow-lg transition-all hover:brightness-110 disabled:opacity-50"
              >
                {busyDownload ? 'Downloading…' : 'Download all games'}
              </button>
              <button
                type="button"
                disabled={busyDownload}
                onClick={() => void handleDownloadSurveyCsv()}
                className="flex h-11 w-full items-center justify-center rounded-xl border border-white/16 bg-white/6 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/12 disabled:opacity-50"
              >
                Download survey answers (CSV)
              </button>
            </>
          )}
        </div>

        {statusMessage && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200"
          >
            {errorMessage}
          </div>
        )}

        {lastDocs && lastDocs.length > 0 && (
          <div className="max-h-60 overflow-y-auto rounded-xl border border-white/10 bg-[#0d1320] p-3">
            <div className="mb-2 text-[11px] font-semibold text-slate-400">
              Latest records ({lastDocs.length})
            </div>
            <div className="flex flex-col gap-1.5">
              {lastDocs.slice(0, 25).map((d) => (
                <div
                  key={d.docId}
                  className="flex items-center justify-between gap-2 border-b border-white/6 pb-1.5 text-xs last:border-b-0 last:pb-0"
                >
                  <span className="truncate font-mono text-slate-200">
                    {d.docId}
                  </span>
                  <span
                    className={`shrink-0 text-[11px] font-semibold ${
                      d.finished ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {d.finished ? 'Finished' : 'In progress'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
