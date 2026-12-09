import React from 'react';
import { CONFIG, MapTypeId, getMapTypeDefinition } from './rules';

interface OnboardingCardsModalProps {
  open: boolean;
  accentColor: string;
  accentContrastText: string;
  mapType?: MapTypeId;
  onStart: () => void;
}

const MoldSpreadIcon: React.FC<{ accentColor: string }> = ({ accentColor }) => (
  <svg
    viewBox="0 0 88 64"
    className="h-14 w-20 shrink-0"
    aria-hidden="true"
  >
    {/* Bread slice backdrop */}
    <rect
      x="6"
      y="8"
      width="76"
      height="48"
      rx="12"
      fill="#2a2118"
      stroke="#785b3a"
      strokeWidth="2.5"
    />
    {/* Spreading mold hex cluster */}
    <polygon
      points="34,20 43,25 43,35 34,40 25,35 25,25"
      fill={accentColor}
      fillOpacity="0.92"
      stroke="#0b0d12"
      strokeWidth="1.5"
    />
    <polygon
      points="52,20 61,25 61,35 52,40 43,35 43,25"
      fill={accentColor}
      fillOpacity="0.65"
      stroke="#0b0d12"
      strokeWidth="1.5"
    />
    <polygon
      points="43,35 52,40 52,50 43,55 34,50 34,40"
      fill={accentColor}
      fillOpacity="0.45"
      stroke={accentColor}
      strokeWidth="1.5"
      strokeDasharray="3 2"
    />
    {/* Capital star */}
    <circle cx="34" cy="30" r="4" fill="#fef08a" />
  </svg>
);

const SugarGrowthIcon: React.FC<{ accentColor: string }> = ({ accentColor }) => (
  <svg
    viewBox="0 0 88 64"
    className="h-14 w-20 shrink-0"
    aria-hidden="true"
  >
    {/* Sugar crystal cube */}
    <polygon
      points="24,18 37,25 37,40 24,47 11,40 11,25"
      fill="#fbbf24"
      fillOpacity="0.22"
      stroke="#fde68a"
      strokeWidth="2"
    />
    <polygon
      points="24,18 37,25 24,32 11,25"
      fill="#fde68a"
      fillOpacity="0.42"
    />
    {/* Arrow to glowing claimed hex */}
    <path
      d="M41 32 H53 M49 27 L55 32 L49 37"
      fill="none"
      stroke="#fde68a"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <polygon
      points="68,18 79,25 79,39 68,46 57,39 57,25"
      fill={accentColor}
      fillOpacity="0.88"
      stroke="#fef08a"
      strokeWidth="2"
    />
    <path
      d="M68 26 V38 M62 32 H74"
      stroke="#081512"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg>
);

const ThreeWinsIcon: React.FC<{ accentColor: string }> = ({ accentColor }) => (
  <svg
    viewBox="0 0 88 64"
    className="h-14 w-20 shrink-0"
    aria-hidden="true"
  >
    {/* 1. Rival Capital target */}
    <circle
      cx="20"
      cy="32"
      r="11"
      fill="#f43f5e"
      fillOpacity="0.24"
      stroke="#fb7185"
      strokeWidth="2"
    />
    <path
      d="M20 25 L22 30 L27 30 L23 33 L24.5 38 L20 35 L15.5 38 L17 33 L13 30 L18 30 Z"
      fill="#fda4af"
    />
    {/* 2. Bread domination meter */}
    <rect
      x="36"
      y="20"
      width="16"
      height="24"
      rx="4"
      fill="#1b2334"
      stroke="#64748b"
      strokeWidth="1.8"
    />
    <rect
      x="38"
      y="30"
      width="12"
      height="12"
      rx="2"
      fill={accentColor}
    />
    <line x1="35" y1="29" x2="53" y2="29" stroke="#ffffff" strokeWidth="1.8" />
    {/* 3. Spores crown */}
    <circle cx="68" cy="24" r="5" fill={accentColor} />
    <circle cx="61" cy="36" r="4" fill={accentColor} fillOpacity="0.8" />
    <circle cx="75" cy="36" r="4" fill={accentColor} fillOpacity="0.8" />
    <circle cx="68" cy="42" r="3" fill="#fde68a" />
  </svg>
);

export const OnboardingCardsModal: React.FC<OnboardingCardsModalProps> = ({
  open,
  accentColor,
  accentContrastText,
  mapType = CONFIG.defaultMapType,
  onStart,
}) => {
  if (!open) return null;

  const dominationPercent = Math.round(
    getMapTypeDefinition(mapType).dominationFraction * 100
  );

  const cards = [
    {
      headline: 'You are a mold.',
      line: 'Spread across the bread. The biggest colony wins.',
      icon: <MoldSpreadIcon accentColor={accentColor} />,
    },
    {
      headline: 'Sugar = growth.',
      line: 'Spend Sugar to claim hexes. Buildings help you grow faster, but land is what wins.',
      icon: <SugarGrowthIcon accentColor={accentColor} />,
    },
    {
      headline: '3 ways to win',
      line: `Take the rival's Capital, own ${dominationPercent}% of the bread, or have the highest Score (Spores + ${CONFIG.landScorePerHex} × hexes) at turn ${CONFIG.turnLimit}.`,
      icon: <ThreeWinsIcon accentColor={accentColor} />,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-cards-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/94 p-4 backdrop-blur-md"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#111622] shadow-2xl">
        <div className="border-b border-white/10 px-5 py-4 text-center">
          <h2
            id="onboarding-cards-title"
            className="text-xl font-bold tracking-tight text-white sm:text-2xl"
          >
            Spread to win
          </h2>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-3 sm:gap-3.5 sm:p-5">
          {cards.map((card, idx) => (
            <div
              key={card.headline}
              className="flex flex-row items-center gap-3.5 rounded-xl border border-white/10 bg-[#161d2c] p-4 sm:flex-col sm:items-center sm:text-center"
            >
              <div className="flex shrink-0 items-center justify-center">
                {card.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-400">
                  {idx + 1} of 3
                </div>
                <h3 className="mt-0.5 text-base font-bold tracking-tight text-white">
                  {card.headline}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
                  {card.line}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-white/10 bg-[#0e131e] p-4 sm:px-5">
          <button
            type="button"
            onClick={onStart}
            className="flex h-12 w-full items-center justify-center rounded-xl text-sm font-extrabold tracking-wide shadow-lg transition-all hover:brightness-110 active:scale-[0.985]"
            style={{
              backgroundColor: accentColor,
              color: accentContrastText,
              boxShadow: `0 10px 26px -8px ${accentColor}88`,
            }}
          >
            Let&apos;s grow
          </button>
        </div>
      </div>
    </div>
  );
};
