import { CONFIG } from './rules';
import React, { useState } from 'react';

interface TesterConsentModalProps {
  open: boolean;
  onAccept: () => void;
}

export const TesterConsentModal: React.FC<TesterConsentModalProps> = ({
  open,
  onAccept,
}) => {
  const [checked, setChecked] = useState(false);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tester-consent-title"
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#0b0d12] text-slate-100"
    >
      <div className="mx-auto flex min-h-full w-full max-w-lg flex-col justify-between px-5 py-7 sm:px-7 sm:py-10">
        <div className="flex flex-col gap-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-emerald-300/90">
              MoldX · Public Playtest
            </p>
            <h1
              id="tester-consent-title"
              className="mt-1.5 text-3xl font-bold tracking-tight text-white"
            >
              Welcome, tester
            </h1>
          </div>

          {CONFIG.playtestMinimal ? (
            <ul className="flex flex-col gap-3 border-t border-white/10 pt-5 text-sm leading-relaxed text-slate-300">
              <li>
                We record your moves, the board, timings and your answers to
                the questions at the end.
              </li>
              <li>
                It&apos;s anonymous: no name, email or device ID. You get a
                random tester code.
              </li>
              <li>
                Data is sent automatically to the developer&apos;s private test
                database. To remove your games, send your tester code to whoever
                gave you the game.
              </li>
            </ul>
          ) : (
            <div className="flex flex-col gap-5 border-t border-white/10 pt-5">
              <section>
                <h2 className="text-sm font-semibold text-white">What this is</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  MoldX is an early test of a turn-based strategy game. You
                  grow a mold colony on a kitchen map, compete with a computer
                  rival and survive bacteria. A game takes about 20–40 minutes and
                  you can stop any time.
                </p>
              </section>

              <section className="border-t border-white/8 pt-4">
                <h2 className="text-sm font-semibold text-white">
                  What we collect
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  Only game data: the moves you make, the board, timings, which
                  tutorial pages you read, and your answers to the optional
                  questions after a game. No name, email, contacts, location,
                  photos or device identifiers. You get a random anonymous tester
                  code (e.g. <span className="font-mono text-emerald-300">T-7KQ3A</span>).
                  This data is sent automatically to the developer&apos;s private
                  test database at the end of each game and every few turns, so
                  you don&apos;t need to send anything. To have your games removed,
                  send your tester code to whoever shared the game with you.
                </p>
              </section>

              <section className="border-t border-white/8 pt-4">
                <h2 className="text-sm font-semibold text-white">What we ask</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  Read the short guide and play a few games on different
                  difficulties.
                </p>
              </section>
            </div>
          )}
        </div>

        <div className="mt-7 flex flex-col gap-4 border-t border-white/10 pt-5">
          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-white/14 bg-[#121722] px-3.5 py-3 transition-colors hover:border-white/25">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-400"
            />
            <span className="text-sm font-medium leading-snug text-slate-100">
              I agree to share game data from this app for the test
            </span>
          </label>

          <button
            type="button"
            disabled={!checked}
            onClick={() => {
              if (!checked) return;
              onAccept();
            }}
            className={`flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold tracking-wide transition-all ${
              checked
                ? 'bg-[#19e3c2] text-[#051d1a] shadow-lg shadow-emerald-500/20 hover:brightness-110 active:scale-[0.99]'
                : 'cursor-not-allowed bg-white/10 text-slate-500'
            }`}
          >
            Start
          </button>
        </div>
      </div>
    </div>
  );
};
