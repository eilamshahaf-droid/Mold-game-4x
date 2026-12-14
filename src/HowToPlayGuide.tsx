import React, { useEffect, useRef, useState } from 'react';
import {
  CONFIG,
  DIFFICULTY_ORDER,
  DISTRICT_ORDER,
  ResourceYield,
  TerrainType,
} from './rules';
import {
  recordGuideCompleted,
  recordGuideOpened,
  recordGuidePageTime,
} from './playtest';

interface HowToPlayGuideProps {
  open: boolean;
  isReopen?: boolean;
  onClose: () => void;
}

const TOTAL_PAGES = 12;

// Pointy-top hex polygon points centered at (cx, cy) with radius r
function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

function axialToPixel(q: number, r: number, size: number, ox: number, oy: number) {
  const x = ox + size * Math.sqrt(3) * (q + r / 2);
  const y = oy + size * 1.5 * r;
  return { x, y };
}

type HexKind = 'you' | 'rival' | 'empty' | 'nest';

interface MiniHexSpec {
  q: number;
  r: number;
  kind: HexKind;
  target?: boolean;
  label?: string;
  star?: boolean;
  yeast?: boolean;
  brush?: boolean;
}

const MiniHexDiagram: React.FC<{
  hexes: readonly MiniHexSpec[];
  width?: number;
  height?: number;
  size?: number;
  caption?: string;
}> = ({ hexes, width = 260, height = 140, size = 21, caption }) => {
  const ox = width / 2;
  const oy = height / 2;

  const fillFor = (kind: HexKind) => {
    if (kind === 'you') return '#10b981';
    if (kind === 'rival') return '#ec4899';
    if (kind === 'nest') return '#3f6212';
    return '#334155';
  };
  const strokeFor = (kind: HexKind) => {
    if (kind === 'you') return '#6ee7b7';
    if (kind === 'rival') return '#f9a8d4';
    if (kind === 'nest') return '#a3e635';
    return '#64748b';
  };

  return (
    <div className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-[#0c111b] px-3 py-2.5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full max-w-[280px]"
        role="img"
        aria-label={caption || 'Hex board diagram'}
      >
        {/* Base hexes */}
        {hexes.map((h, idx) => {
          const { x, y } = axialToPixel(h.q, h.r, size, ox, oy);
          return (
            <g key={`${h.q},${h.r},${idx}`}>
              <polygon
                points={hexPoints(x, y, size - 1.5)}
                fill={fillFor(h.kind)}
                fillOpacity={h.kind === 'empty' ? 0.55 : 0.82}
                stroke={strokeFor(h.kind)}
                strokeWidth={1.4}
              />
              {h.yeast && (
                <>
                  <circle
                    cx={x}
                    cy={y}
                    r={size * 0.62}
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth={2}
                    strokeDasharray="3 2"
                  />
                  <circle cx={x} cy={y} r={size * 0.36} fill="#f3e2b3" />
                </>
              )}
              {h.brush && (
                <circle
                  cx={x}
                  cy={y}
                  r={size * 0.36}
                  fill="#052e2b"
                  stroke="#5eead4"
                  strokeWidth={2}
                />
              )}
              {h.star && (
                <text
                  x={x}
                  y={y + 5}
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="700"
                  fill="#ffffff"
                >
                  ★
                </text>
              )}
              {h.label && (
                <text
                  x={x}
                  y={y + 4.5}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#ffffff"
                >
                  {h.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Yellow target outlines drawn on top so they are never clipped */}
        {hexes
          .filter((h) => h.target)
          .map((h, idx) => {
            const { x, y } = axialToPixel(h.q, h.r, size, ox, oy);
            return (
              <polygon
                key={`target-${h.q},${h.r},${idx}`}
                points={hexPoints(x, y, size - 1.5)}
                fill="none"
                stroke="#facc15"
                strokeWidth={2.8}
              />
            );
          })}
      </svg>
      {caption && (
        <p className="text-center font-mono text-[11px] font-semibold text-amber-200">
          {caption}
        </p>
      )}
    </div>
  );
};

function formatYield(y: ResourceYield): string {
  const parts: string[] = [];
  if (y.sugar > 0) parts.push(`+${y.sugar} Sugar`);
  if (y.moisture > 0) parts.push(`+${y.moisture} Moisture`);
  if (y.spores > 0) parts.push(`+${y.spores} Spores`);
  return parts.length > 0 ? parts.join(', ') : 'No base yield';
}

const CLAIMABLE_TERRAINS: readonly TerrainType[] = [
  'crumb',
  'seed_hills',
  'marsh',
  'butter_plains',
  'flour_dunes',
  'morsel',
];

export const HowToPlayGuide: React.FC<HowToPlayGuideProps> = ({
  open,
  isReopen = false,
  onClose,
}) => {
  const [pageIdx, setPageIdx] = useState(0); // 0..11
  const pageEnteredAtRef = useRef<number>(Date.now());
  const currentPageRef = useRef<number>(1);
  const completedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setPageIdx(0);
    currentPageRef.current = 1;
    completedRef.current = false;
    pageEnteredAtRef.current = Date.now();
    recordGuideOpened(isReopen);
  }, [open, isReopen]);

  const flushCurrentPageTime = () => {
    const elapsedSec = (Date.now() - pageEnteredAtRef.current) / 1000;
    recordGuidePageTime(currentPageRef.current, elapsedSec);
    pageEnteredAtRef.current = Date.now();
  };

  const goToPage = (nextIdx: number) => {
    flushCurrentPageTime();
    const clamped = Math.max(0, Math.min(TOTAL_PAGES - 1, nextIdx));
    currentPageRef.current = clamped + 1;
    setPageIdx(clamped);
  };

  const handleFinish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    flushCurrentPageTime();
    recordGuideCompleted('finished', currentPageRef.current);
    onClose();
  };

  const handleSkip = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    flushCurrentPageTime();
    recordGuideCompleted('skipped', currentPageRef.current);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkip();
      } else if (e.key === 'ArrowRight') {
        if (pageIdx < TOTAL_PAGES - 1) goToPage(pageIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        if (pageIdx > 0) goToPage(pageIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pageIdx]);

  if (!open) return null;

  const pageNum = pageIdx + 1;
  const isLast = pageNum === TOTAL_PAGES;
  const pct = (pageNum / TOTAL_PAGES) * 100;
  const breadDomPct = Math.round(CONFIG.maps.bread_slice.dominationFraction * 100);
  const leftoversDomPct = Math.round(CONFIG.maps.leftovers.dominationFraction * 100);
  const cuttingDomPct = Math.round(CONFIG.maps.cutting_board.dominationFraction * 100);

  const renderPageContent = () => {
    switch (pageNum) {
      case 1:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              You are a mold
            </h2>
            <MiniHexDiagram
              hexes={[
                { q: -2, r: 0, kind: 'you', star: true },
                { q: -1, r: 0, kind: 'you' },
                { q: -2, r: 1, kind: 'you' },
                { q: 0, r: 0, kind: 'empty' },
                { q: 0, r: -1, kind: 'empty' },
                { q: 0, r: 1, kind: 'empty' },
                { q: 2, r: 0, kind: 'rival', star: true },
                { q: 1, r: 0, kind: 'rival' },
                { q: 2, r: -1, kind: 'rival' },
              ]}
              caption="Green = You (★ Capital) · Pink = Rival (★ Capital)"
            />
            <p className="text-sm leading-relaxed text-slate-300">
              Spread across the kitchen map and beat the rival colony. There are{' '}
              <strong className="text-white">three ways to win</strong>:
            </p>
            <ul className="space-y-1.5 text-sm text-slate-200">
              <li>
                <strong className="text-emerald-300">1. Capture Capital:</strong>{' '}
                conquer the rival&apos;s ★ Capital hex for an instant win.
              </li>
              <li>
                <strong className="text-emerald-300">2. Domination:</strong>{' '}
                control {breadDomPct}%–{leftoversDomPct}% of habitable hexes
                ({breadDomPct}% Bread Slice, {cuttingDomPct}% Cutting Board,{' '}
                {leftoversDomPct}% Leftovers).
              </li>
              <li>
                <strong className="text-emerald-300">3. Turn limit:</strong>{' '}
                have the highest Score (Spores + {CONFIG.landScorePerHex} × hexes)
                when Turn {CONFIG.turnLimit} ends.
              </li>
            </ul>
          </>
        );

      case 2:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Three resources
            </h2>
            <div className="space-y-2.5 text-sm">
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3">
                <div className="font-semibold text-amber-200">Sugar</div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
                  Your spending currency. Use Sugar to claim hexes, build
                  districts, conquer enemy hexes, spread Yeast, and attack
                  bacteria. You start with {CONFIG.startingResources.sugar}{' '}
                  Sugar.
                </p>
              </div>
              <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
                <div className="font-semibold text-sky-200">Moisture</div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
                  Keeps your colony alive (cap {CONFIG.moistureCap}). Every turn
                  you pay{' '}
                  <strong className="text-white">
                    1 Moisture per {CONFIG.upkeepDivisor} hexes
                  </strong>{' '}
                  you own. If Moisture hits 0 you enter{' '}
                  <strong className="text-rose-300">Drought</strong> (costs
                  double and you can lose outer hexes).
                </p>
              </div>
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3">
                <div className="font-semibold text-emerald-200">Spores</div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
                  Used to buy Evolution traits — and combines with your land
                  (Spores + {CONFIG.landScorePerHex} × hexes) for your final
                  Score at Turn {CONFIG.turnLimit}.
                </p>
              </div>
            </div>
          </>
        );

      case 3:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Claim new hexes
            </h2>
            <MiniHexDiagram
              hexes={[
                { q: 0, r: 0, kind: 'you', star: true },
                { q: -1, r: 0, kind: 'you' },
                { q: 1, r: 0, kind: 'empty', target: true },
                { q: 0, r: 1, kind: 'empty', target: true },
                { q: 1, r: -1, kind: 'empty', target: true },
                { q: 0, r: -1, kind: 'empty', target: true },
                { q: -1, r: 1, kind: 'empty', target: true },
                { q: 2, r: 0, kind: 'empty' },
              ]}
              caption="Yellow outline = claimable neighbours"
            />
            <p className="text-sm leading-relaxed text-slate-300">
              Tap a glowing empty hex next to your colony, then tap{' '}
              <strong className="text-white">CLAIM</strong>.
            </p>
            <p className="text-sm leading-relaxed text-slate-300">
              Claiming starts at{' '}
              <strong className="font-mono text-amber-200">
                {CONFIG.claimBaseCost} Sugar
              </strong>{' '}
              and increases by +1 Sugar for every {CONFIG.claimGrowthDivisor}{' '}
              hexes you own. When you run out of Sugar or moves, tap{' '}
              <strong className="text-white">END TURN</strong>.
            </p>
          </>
        );

      case 4:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Kinds of food
            </h2>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {CLAIMABLE_TERRAINS.map((tid) => {
                const t = CONFIG.terrains[tid];
                const extra =
                  t.claimDiscount > 0 ? ` (${t.claimDiscount} cheaper)` : '';
                return (
                  <div
                    key={tid}
                    className="flex items-start gap-2 rounded-lg border border-white/10 bg-[#0d1320] px-2.5 py-2"
                  >
                    <span
                      className="mt-0.5 h-3 w-3 shrink-0 rounded-sm border border-white/25"
                      style={{ backgroundColor: t.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-white">{t.name}</div>
                      <div className="text-[11px] text-slate-300">
                        {formatYield(t.yield)}
                        {extra}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              <strong className="text-white">Locked food &amp; obstacles:</strong>{' '}
              Butter Plains, Jam Sea, and Salt Field unlock with{' '}
              <strong className="text-amber-200">Enzymes</strong> ({CONFIG.enzymeCost}{' '}
              Spores in Core). Crust blocks movement and Counter needs a +
              {CONFIG.bridgeExtra} Sugar bridge. Open the{' '}
              <strong className="text-emerald-300">Field Guide</strong> anytime
              for the full list.
            </p>
          </>
        );

      case 5:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Districts
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              Tap one of your own empty hexes to build a district (each copy of
              the same type costs +{CONFIG.districtCostStep} more Sugar):
            </p>
            <div className="space-y-1.5 text-xs">
              {DISTRICT_ORDER.map((did) => {
                const d = CONFIG.districts[did];
                const bonusText =
                  d.bonusTerrain && d.bonusYield
                    ? ` · On ${CONFIG.terrains[d.bonusTerrain].name}: ${formatYield(d.bonusYield)}`
                    : '';
                return (
                  <div
                    key={did}
                    className="rounded-lg border border-white/10 bg-[#0d1320] px-3 py-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-white">{d.name}</span>
                      <span className="font-mono text-[11px] text-amber-200">
                        {d.baseCost} Sugar
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-300">
                      {d.fightsBacteria
                        ? `Damages bacteria within ${CONFIG.baseBrushRange} hex (${CONFIG.brushDamage} dmg/turn)`
                        : `${formatYield(d.baseYield)}${bonusText}`}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        );

      case 6:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Evolution
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Tap <strong className="text-white">EVOLVE</strong> to unlock{' '}
              <strong className="text-amber-200">Core</strong> first (Amylase or
              any {CONFIG.enzymeCost}-Spore Enzyme), then follow the three win
              paths:
            </p>
            <div className="space-y-2 rounded-xl border border-white/10 bg-[#0d1320] p-3 text-xs leading-relaxed text-slate-200">
              <ul className="space-y-1">
                <li>
                  <strong className="text-emerald-300">Spread:</strong> grow
                  fast to win by territory.
                </li>
                <li>
                  <strong className="text-rose-300">Invade:</strong> push
                  borders to win by taking the Capital.
                </li>
                <li>
                  <strong className="text-purple-300">Endure:</strong> defend
                  and farm Spores to win on points at Turn {CONFIG.turnLimit}.
                </li>
              </ul>
              <p>
                <strong className="text-emerald-300">Half price:</strong> every
                trait costs{' '}
                <strong className="text-white">
                  1/{CONFIG.traitHalfPriceDivisor} Spores
                </strong>{' '}
                once you already live that way. Tier 2 opens after{' '}
                {CONFIG.tier2UnlockPerPath} Tier 1 traits in that path (pick one
                in Invade or Endure).
              </p>
              <p>
                <strong className="text-amber-200">Tier 3 Mutations:</strong>{' '}
                repeatable upgrades (up to level {CONFIG.mutationMaxLevel},{' '}
                {CONFIG.mutationBaseCost} /{' '}
                {CONFIG.mutationBaseCost + CONFIG.mutationStepCost} /{' '}
                {CONFIG.mutationBaseCost + CONFIG.mutationStepCost * 2} Spores,
                1 per turn) that open alongside Tier 2.
              </p>
            </div>
          </>
        );

      case 7:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Conquer enemy hexes
            </h2>
            <MiniHexDiagram
              hexes={[
                { q: 0, r: 0, kind: 'rival', target: true },
                { q: -1, r: 0, kind: 'you', label: '1' },
                { q: -1, r: 1, kind: 'you', label: '2' },
                { q: 0, r: -1, kind: 'you', label: '3' },
                { q: 1, r: 0, kind: 'rival', label: '1' },
                { q: 0, r: 1, kind: 'rival', label: '2' },
                { q: 1, r: -1, kind: 'empty' },
              ]}
              caption="Badge shows support/needed · Green = ready to conquer"
            />
            <p className="text-sm leading-relaxed text-slate-300">
              Each enemy hex touching your colony shows a{' '}
              <strong className="font-mono text-emerald-300">support/needed</strong>{' '}
              badge (costs {CONFIG.conquestCostMultiplier}× normal claim cost,{' '}
              {CONFIG.maxConquestsPerTurn} conquest/turn). Support counts your
              neighbours minus theirs, plus{' '}
              <strong className="text-amber-200">Attacker Pressure</strong> from
              your hexes 2 steps away (+1/3 each, or +2/3 with a district; never
              on a Capital), plus Leech Yeast.
            </p>
            <p className="text-xs leading-relaxed text-amber-200/90">
              A hex you just lost is Settling for one turn – you need +{CONFIG.settlingExtraSupport} support to take it back. Build pressure or flank it first.
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              Worn hexes: a hex fought over repeatedly costs +50% more to conquer per recent flip (resets after {CONFIG.wornHexWindow} quiet turns).
            </p>
            <p className="text-xs leading-relaxed text-slate-400">
              Tap any enemy hex to see the exact reason if you can&apos;t conquer it yet.
            </p>
          </>
        );

      case 8:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Spread Yeast
            </h2>
            <MiniHexDiagram
              hexes={[
                { q: -1, r: 0, kind: 'you' },
                { q: 0, r: 0, kind: 'you' },
                { q: 0, r: -1, kind: 'you' },
                { q: 1, r: 0, kind: 'rival', yeast: true, target: true },
                { q: 1, r: -1, kind: 'rival', target: true },
                { q: 0, r: 1, kind: 'rival', target: true },
                { q: 2, r: 0, kind: 'rival' },
              ]}
              caption="Leech attacks enemy hexes (4 turns) · Biofilm shields your hex (3 turns)"
            />
            <p className="text-sm leading-relaxed text-slate-300">
              Tap <strong className="text-[#f3e2b3]">YEAST</strong> and choose{' '}
              <strong className="text-rose-300">Leech (attack)</strong> or{' '}
              <strong className="text-teal-300">Biofilm (defend)</strong>.
            </p>
            <ul className="space-y-1 text-xs leading-relaxed text-slate-200">
              <li>
                • <strong className="text-amber-200">Free to place</strong> (0
                Sugar), costs{' '}
                <strong className="font-mono text-amber-200">
                  {CONFIG.yeastUpkeepCost} Sugar/turn
                </strong>{' '}
                upkeep (oldest starves if unpaid; max {CONFIG.yeastMaxAlive}{' '}
                alive, 1 new/turn).
              </li>
              <li>
                • <strong className="text-rose-300">Leech (attack):</strong>{' '}
                placed on an enemy border hex; lives {CONFIG.yeastLeechLifespan}{' '}
                turns, halves adjacent enemy yields (¼ with Osmotic Yeast), and
                gives −2/−3/−4 conquest margin. Removed if you take its hex.
              </li>
              <li>
                • <strong className="text-teal-300">Biofilm (defend):</strong>{' '}
                placed on your own non-Capital border hex; blocks conquest for{' '}
                {CONFIG.yeastBiofilmLifespan} turns and dies at the end of your
                turn so the enemy always gets an open turn.
              </li>
              <li>
                • <strong className="text-slate-100">Blocking:</strong> a Leech
                touching an enemy yeast has no effect and loses 1 extra turn of
                life each turn. Biofilm is not weakened by touching.
              </li>
              <li>
                • Every Yeast has {CONFIG.yeastMaxHp} HP: attack an enemy Yeast
                for{' '}
                <strong className="font-mono text-white">
                  {CONFIG.yeastKillCost} Sugar
                </strong>{' '}
                (1 damage), or wear it down with a Brush ({CONFIG.brushDamage}{' '}
                dmg/turn).
              </li>
            </ul>
            <p className="text-[11px] italic text-teal-200/85">
              Yeasts build a sticky biofilm that shields them, then break it up and spread.
            </p>
          </>
        );

      case 9:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Overextension
            </h2>
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5">
              <div className="text-xs font-semibold text-amber-200">
                Top-bar warning badge
              </div>
              <div className="mt-1.5 inline-block rounded-md border border-amber-400/40 bg-[#1a1510] px-2.5 py-1 text-xs font-semibold text-amber-200">
                Overextended: borders 1 easier to take
              </div>
            </div>
            <p className="text-sm leading-relaxed text-slate-300">
              If either colony grows at least{' '}
              <strong className="font-mono text-white">
                {CONFIG.overextendGap} hexes larger
              </strong>{' '}
              than the other, it becomes{' '}
              <strong className="text-amber-200">Overextended</strong>.
            </p>
            <p className="text-sm leading-relaxed text-slate-300">
              Every border hex of an overextended colony is{' '}
              <strong className="text-white">1 easier to conquer</strong> — and
              this stacks with Spread Yeast! Keep an eye on the badge in the top
              bar.
            </p>
          </>
        );

      case 10:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Bacteria
            </h2>
            <MiniHexDiagram
              hexes={[
                { q: -2, r: 0, kind: 'you' },
                { q: -1, r: 0, kind: 'you', brush: true },
                { q: 0, r: 0, kind: 'empty', target: true, label: '!' },
                { q: 1, r: 0, kind: 'nest', label: 'N' },
                { q: 0, r: 1, kind: 'empty' },
                { q: 1, r: -1, kind: 'empty' },
              ]}
              caption="Brush (teal ring) damages nearby swarms & nests each turn"
            />
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-200">
              <li>
                • Green bacteria nests sleep until either mold comes within{' '}
                <strong className="font-mono text-white">
                  {CONFIG.nestWakeRange} hexes
                </strong>
                .
              </li>
              <li>
                • Awake nests spawn mobile swarms (every{' '}
                {CONFIG.nestSpawnInterval} turns) that crawl onto mold and{' '}
                <strong className="text-rose-300">eat 1 hex per turn</strong>.
              </li>
              <li>
                • Fight back by attacking ({CONFIG.attackCost} Sugar for{' '}
                {CONFIG.attackDamage} dmg) or building a{' '}
                <strong className="text-emerald-300">Brush</strong>.
              </li>
              <li>
                • Rewards: +{CONFIG.swarmDestroyReward} Spores per swarm,{' '}
                <strong className="font-mono text-emerald-300">
                  +{CONFIG.nestDestroyReward} Spores
                </strong>{' '}
                for destroying a nest.
              </li>
            </ul>
          </>
        );

      case 11:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Rival &amp; difficulty
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Pick a difficulty before each match. Higher difficulties think
              further ahead, defend better, and adjust the rival&apos;s Sugar
              income:
            </p>
            <div className="space-y-2 text-xs">
              {DIFFICULTY_ORDER.map((did) => {
                const d = CONFIG.difficulties[did];
                const multText =
                  did === 'easy'
                    ? 'Rival gets 15% less Sugar while it is ahead'
                    : did === 'hard'
                      ? 'Rival gets 15% more Sugar while it is behind'
                      : 'Standard Sugar';
                return (
                  <div
                    key={did}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0d1320] px-3 py-2.5"
                  >
                    <span className="font-semibold text-white">{d.label}</span>
                    <span className="text-right text-[11px] text-slate-300">
                      {multText}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        );

      case 12:
      default:
        return (
          <>
            <h2 className="text-xl font-bold tracking-tight text-white">
              How to help the test
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Start your first match on{' '}
              <strong className="text-white">Easy</strong> with the in-game tips
              turned on. Once you feel comfortable, try other difficulties,
              molds, maps, and playstyles:
            </p>
            <ul className="space-y-1 text-xs leading-relaxed text-slate-200">
              <li>• Grow fast for Domination</li>
              <li>• Build lots of districts &amp; farm Spores</li>
              <li>• Attack early with conquests &amp; Yeast</li>
              <li>• Play defensive &amp; clear bacteria nests</li>
            </ul>
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-100">
              After each game there are 4 quick optional questions. Your games
              are saved automatically.
            </div>
          </>
        );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to play guide"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/90 p-3 backdrop-blur-md sm:p-5"
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#111622] shadow-2xl">
        {/* Top bar: progress bar, page counter, Skip */}
        <div className="border-b border-white/10 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold tabular-nums text-emerald-300">
              How to play · {pageNum} / {TOTAL_PAGES}
            </span>
            <button
              type="button"
              onClick={handleSkip}
              className="min-h-[32px] rounded-md px-2 text-xs font-semibold text-slate-400 transition-colors hover:bg-white/8 hover:text-white"
            >
              Skip
            </button>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#19e3c2] transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Card content */}
        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-5">
          {renderPageContent()}
        </div>

        {/* Footer navigation */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0d121d] px-4 py-3">
          <button
            type="button"
            disabled={pageIdx === 0}
            onClick={() => goToPage(pageIdx - 1)}
            className="min-h-[44px] rounded-xl border border-white/14 px-4 text-xs font-semibold text-slate-200 transition-colors hover:border-white/30 hover:text-white disabled:invisible"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => {
              if (isLast) handleFinish();
              else goToPage(pageIdx + 1);
            }}
            className="min-h-[44px] min-w-[124px] rounded-xl bg-[#19e3c2] px-5 text-sm font-bold text-[#051d1a] shadow-lg transition-all hover:brightness-110 active:scale-[0.98]"
          >
            {isLast ? 'Start playing' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};
