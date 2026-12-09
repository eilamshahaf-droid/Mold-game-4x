import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Mold City render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-dvh w-screen flex-col items-center justify-center bg-[#0b0d12] px-6 text-center font-sans text-slate-100">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#121826] p-6 shadow-2xl">
            <h1 className="text-lg font-bold text-white">Mold City paused</h1>
            <p className="mt-2 text-sm text-slate-300">
              Something went wrong while rendering the map. Reload to continue.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full rounded-xl bg-teal-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-teal-300"
              >
                Reload game
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.removeItem('mold-city-saves-v1');
                  } catch {
                    // Ignore storage errors
                  }
                  window.location.reload();
                }}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10"
              >
                Reset saved match & reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

