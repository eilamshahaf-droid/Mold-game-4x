import React from 'react';
import type { TraitId } from './rules';

interface TraitDiagramProps {
  traitId: TraitId;
  color: string;
}

const ENEMY_COLOR = '#e0368c';
const FREE_STROKE = '#64748b';
const BACTERIA_COLOR = '#ef4444';
const YEAST_COLOR = '#f472b6';
const DRY_YEAST_COLOR = '#38bdf8';
const CRUMB_FILL = '#d6b482';
const CRUST_FILL = '#5c3a21';
const JAM_FILL = '#9333ea';
const SALT_FILL = '#e2e8f0';
const SW = 1.6;

/** Flat-top regular hexagon polygon points string centered at (cx, cy) with radius r. */
function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

interface HexProps {
  cx: number;
  cy: number;
  r?: number;
  stroke: string;
  fill?: string;
  fillOpacity?: number;
  strokeOpacity?: number;
  strokeWidth?: number;
  strokeDasharray?: string;
}

const MiniHex: React.FC<HexProps> = ({
  cx,
  cy,
  r = 10.5,
  stroke,
  fill = '#0f1624',
  fillOpacity = 1,
  strokeOpacity = 1,
  strokeWidth = SW,
  strokeDasharray,
}) => (
  <polygon
    points={hexPoints(cx, cy, r)}
    fill={fill}
    fillOpacity={fillOpacity}
    stroke={stroke}
    strokeOpacity={strokeOpacity}
    strokeWidth={strokeWidth}
    strokeDasharray={strokeDasharray}
    strokeLinejoin="round"
  />
);

/** Straight arrow from (x1, y1) to (x2, y2) with a clean open V arrowhead. */
const Arrow: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  opacity?: number;
  dashed?: boolean;
  blocked?: boolean;
  strokeWidth?: number;
}> = ({
  x1,
  y1,
  x2,
  y2,
  stroke,
  opacity = 0.85,
  dashed = false,
  blocked = false,
  strokeWidth = SW,
}) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const head = 4.2;

  if (blocked) {
    // Dashed arrow ending in a small perpendicular block bar
    const bx1 = x2 + px * 3.5;
    const by1 = y2 + py * 3.5;
    const bx2 = x2 - px * 3.5;
    const by2 = y2 - py * 3.5;
    return (
      <g
        stroke={stroke}
        strokeOpacity={opacity}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <line
          x1={x1}
          y1={y1}
          x2={x2 - ux * 1.5}
          y2={y2 - uy * 1.5}
          strokeDasharray="2.5 2.5"
        />
        <line x1={bx1} y1={by1} x2={bx2} y2={by2} />
      </g>
    );
  }

  const ax1 = x2 - ux * head + px * (head * 0.65);
  const ay1 = y2 - uy * head + py * (head * 0.65);
  const ax2 = x2 - ux * head - px * (head * 0.65);
  const ay2 = y2 - uy * head - py * (head * 0.65);

  return (
    <g
      stroke={stroke}
      strokeOpacity={opacity}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        strokeDasharray={dashed ? '2.5 2.5' : undefined}
      />
      <polyline points={`${ax1.toFixed(1)},${ay1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}`} />
    </g>
  );
};

/** Small spiky Brush glyph drawn inside a hex. */
const BrushIcon: React.FC<{ cx: number; cy: number; color: string }> = ({
  cx,
  cy,
  color,
}) => (
  <g stroke={color} strokeWidth={SW} strokeLinecap="round">
    <circle cx={cx} cy={cy} r={2.8} fill={color} />
    <line x1={cx} y1={cy - 5.5} x2={cx} y2={cy - 3.2} />
    <line x1={cx - 4.5} y1={cy - 2.6} x2={cx - 2.6} y2={cy - 1.5} />
    <line x1={cx + 4.5} y1={cy - 2.6} x2={cx + 2.6} y2={cy - 1.5} />
    <line x1={cx - 4.2} y1={cy + 3} x2={cx - 2.4} y2={cy + 1.6} />
    <line x1={cx + 4.2} y1={cy + 3} x2={cx + 2.4} y2={cy + 1.6} />
  </g>
);

export const TraitDiagram: React.FC<TraitDiagramProps> = ({
  traitId,
  color,
}) => {
  const renderScene = () => {
    switch (traitId) {
      case 'apical_growth':
        // Enemy hex in middle, 3 of your hexes 2 steps away with arrows pointing to it
        return (
          <>
            <MiniHex cx={52} cy={46} r={11} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.22} />
            <MiniHex cx={16} cy={22} r={9.5} stroke={color} fill={color} fillOpacity={0.24} />
            <MiniHex cx={16} cy={70} r={9.5} stroke={color} fill={color} fillOpacity={0.24} />
            <MiniHex cx={88} cy={46} r={9.5} stroke={color} fill={color} fillOpacity={0.24} />
            <Arrow x1={26} y1={29} x2={40} y2={38} stroke={color} opacity={0.78} />
            <Arrow x1={26} y1={63} x2={40} y2={54} stroke={color} opacity={0.78} />
            <Arrow x1={77} y1={46} x2={65} y2={46} stroke={color} opacity={0.78} />
          </>
        );

      case 'hyphal_fusion':
        // Row of 3 of your hexes joined by lines, a "+" free hex at the end
        return (
          <>
            <line x1={18} y1={46} x2={62} y2={46} stroke={color} strokeWidth={SW} strokeOpacity={0.75} />
            <MiniHex cx={18} cy={46} r={9.5} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={40} cy={46} r={9.5} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={62} cy={46} r={9.5} stroke={color} fill={color} fillOpacity={0.26} />
            <line x1={72} y1={46} x2={76} y2={46} stroke={color} strokeWidth={SW} strokeDasharray="2 2" strokeOpacity={0.7} />
            <MiniHex cx={86} cy={46} r={9.5} stroke={FREE_STROKE} fill="none" />
            <text
              x={86}
              y={50}
              textAnchor="middle"
              fill={color}
              fontSize="12"
              fontWeight="700"
            >
              +
            </text>
          </>
        );

      case 'invasive_hyphae':
        // Your hex with two arrows going into two enemy hexes
        return (
          <>
            <MiniHex cx={24} cy={46} r={12} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={78} cy={24} r={11} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.22} />
            <MiniHex cx={78} cy={68} r={11} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.22} />
            <Arrow x1={37} y1={40} x2={65} y2={29} stroke={color} opacity={0.85} />
            <Arrow x1={37} y1={52} x2={65} y2={63} stroke={color} opacity={0.85} />
          </>
        );

      case 'fairy_ring':
        // Enemy hex in middle, dotted circle, 4 of your hexes on the circle with arrows to middle
        return (
          <>
            <circle
              cx={52}
              cy={46}
              r={33}
              fill="none"
              stroke={color}
              strokeOpacity={0.45}
              strokeWidth={SW}
              strokeDasharray="2.5 3"
            />
            <MiniHex cx={52} cy={46} r={10} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.22} />
            <MiniHex cx={52} cy={13} r={8} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={85} cy={46} r={8} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={52} cy={79} r={8} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={19} cy={46} r={8} stroke={color} fill={color} fillOpacity={0.26} />
            <Arrow x1={52} y1={22} x2={52} y2={34} stroke={color} opacity={0.78} />
            <Arrow x1={76} y1={46} x2={64} y2={46} stroke={color} opacity={0.78} />
            <Arrow x1={52} y1={70} x2={52} y2={58} stroke={color} opacity={0.78} />
            <Arrow x1={28} y1={46} x2={40} y2={46} stroke={color} opacity={0.78} />
          </>
        );

      case 'antibiotic_halo':
        // Your Brush hex in middle, dotted ring 2 hexes out, bacteria dot on the ring with an X
        return (
          <>
            <circle
              cx={48}
              cy={46}
              r={32}
              fill="none"
              stroke={color}
              strokeOpacity={0.55}
              strokeWidth={SW}
              strokeDasharray="3 3"
            />
            <MiniHex cx={48} cy={46} r={11.5} stroke={color} fill={color} fillOpacity={0.22} />
            <BrushIcon cx={48} cy={46} color={color} />
            <circle cx={77} cy={31} r={4.2} fill={BACTERIA_COLOR} />
            <g stroke="#ffffff" strokeWidth={SW} strokeLinecap="round">
              <line x1={73.5} y1={27.5} x2={80.5} y2={34.5} />
              <line x1={80.5} y1={27.5} x2={73.5} y2={34.5} />
            </g>
          </>
        );

      case 'melanin_wall':
        // Your hex with thick border, 3 enemy hexes around it with blocked (dashed) arrows
        return (
          <>
            <MiniHex
              cx={54}
              cy={46}
              r={12}
              stroke={color}
              fill={color}
              fillOpacity={0.26}
              strokeWidth={3.2}
            />
            <MiniHex cx={18} cy={22} r={9} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.2} />
            <MiniHex cx={18} cy={70} r={9} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.2} />
            <MiniHex cx={88} cy={46} r={9} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.2} />
            <Arrow x1={27} y1={28} x2={40} y2={37} stroke={ENEMY_COLOR} opacity={0.8} blocked />
            <Arrow x1={27} y1={64} x2={40} y2={55} stroke={ENEMY_COLOR} opacity={0.8} blocked />
            <Arrow x1={78} y1={46} x2={69} y2={46} stroke={ENEMY_COLOR} opacity={0.8} blocked />
          </>
        );

      case 'mycotoxin':
        // Your hex, 2 enemy hexes with thin dashed arrows (halved), small "+50%" text
        return (
          <>
            <MiniHex cx={26} cy={48} r={12} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={80} cy={28} r={10} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.2} />
            <MiniHex cx={80} cy={68} r={10} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.2} />
            <Arrow x1={69} y1={33} x2={40} y2={43} stroke={ENEMY_COLOR} opacity={0.65} dashed strokeWidth={1.3} />
            <Arrow x1={69} y1={63} x2={40} y2={53} stroke={ENEMY_COLOR} opacity={0.65} dashed strokeWidth={1.3} />
            <text
              x={52}
              y={17}
              textAnchor="middle"
              fill={color}
              fontSize="10.5"
              fontWeight="700"
            >
              +50%
            </text>
          </>
        );

      case 'antibiotic_surge':
        // Brush hex, bacteria dot, "×2" text by the arrow
        return (
          <>
            <MiniHex cx={24} cy={48} r={12.5} stroke={color} fill={color} fillOpacity={0.24} />
            <BrushIcon cx={24} cy={48} color={color} />
            <Arrow x1={39} y1={48} x2={71} y2={48} stroke={color} opacity={0.88} />
            <circle cx={82} cy={48} r={5.2} fill={BACTERIA_COLOR} />
            <text
              x={55}
              y={38}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="12"
              fontWeight="700"
            >
              ×2
            </text>
          </>
        );

      case 'dimorphic_switch':
        // Your hex with 2 yeast circles and a "+1"
        return (
          <>
            <MiniHex cx={44} cy={48} r={17} stroke={color} fill={color} fillOpacity={0.2} />
            <circle cx={37} cy={48} r={5} fill={YEAST_COLOR} fillOpacity={0.32} stroke={YEAST_COLOR} strokeWidth={SW} />
            <circle cx={51} cy={48} r={5} fill={YEAST_COLOR} fillOpacity={0.32} stroke={YEAST_COLOR} strokeWidth={SW} />
            <text
              x={80}
              y={52}
              textAnchor="middle"
              fill={color}
              fontSize="13"
              fontWeight="700"
            >
              +1
            </text>
          </>
        );

      case 'osmotic_yeast':
        // Enemy hex with a dry yeast circle next to it, a water drop with "−3"
        return (
          <>
            <MiniHex cx={32} cy={48} r={13} stroke={ENEMY_COLOR} fill={ENEMY_COLOR} fillOpacity={0.2} />
            <circle
              cx={56}
              cy={48}
              r={7}
              fill={DRY_YEAST_COLOR}
              fillOpacity={0.22}
              stroke={DRY_YEAST_COLOR}
              strokeWidth={SW}
            />
            {/* Water drop */}
            <path
              d="M80 30 C80 30 72 41 72 46.5 C72 51 75.6 54.5 80 54.5 C84.4 54.5 88 51 88 46.5 C88 41 80 30 80 30 Z"
              fill={DRY_YEAST_COLOR}
              fillOpacity={0.22}
              stroke={DRY_YEAST_COLOR}
              strokeWidth={SW}
              strokeLinejoin="round"
            />
            <text
              x={80}
              y={71}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="11"
              fontWeight="700"
            >
              −3
            </text>
          </>
        );

      case 'killer_yeast':
        // One hex with 4 small yeast circles stacked
        return (
          <>
            <MiniHex cx={52} cy={46} r={22} stroke={color} fill={color} fillOpacity={0.18} />
            <circle cx={44} cy={39} r={4.8} fill={YEAST_COLOR} fillOpacity={0.35} stroke={YEAST_COLOR} strokeWidth={SW} />
            <circle cx={60} cy={39} r={4.8} fill={YEAST_COLOR} fillOpacity={0.35} stroke={YEAST_COLOR} strokeWidth={SW} />
            <circle cx={44} cy={53} r={4.8} fill={YEAST_COLOR} fillOpacity={0.35} stroke={YEAST_COLOR} strokeWidth={SW} />
            <circle cx={60} cy={53} r={4.8} fill={YEAST_COLOR} fillOpacity={0.35} stroke={YEAST_COLOR} strokeWidth={SW} />
          </>
        );

      case 'ferment':
        // Sugar cube shape -> arrow -> spore dots, with "20 → 8"
        return (
          <>
            {/* Isometric-flat sugar cube */}
            <rect
              x={14}
              y={26}
              width={20}
              height={20}
              rx={3}
              fill="#f8fafc"
              fillOpacity={0.14}
              stroke="#e2e8f0"
              strokeWidth={SW}
            />
            <line x1={14} y1={32} x2={34} y2={32} stroke="#e2e8f0" strokeOpacity={0.4} strokeWidth={1.2} />
            <Arrow x1={40} y1={36} x2={61} y2={36} stroke={color} opacity={0.88} />
            {/* Spore dots */}
            <circle cx={75} cy={31} r={3.2} fill="#fbbf24" />
            <circle cx={85} cy={35} r={2.8} fill="#fbbf24" />
            <circle cx={78} cy={42} r={2.6} fill="#fbbf24" />
            <circle cx={87} cy={44} r={2.2} fill="#fbbf24" />
            <text
              x={52}
              y={71}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="11.5"
              fontWeight="700"
            >
              20 → 8
            </text>
          </>
        );

      case 'amylase_burst':
        // Crumb hex with "+1"
        return (
          <>
            <MiniHex
              cx={52}
              cy={46}
              r={21}
              stroke={color}
              fill={CRUMB_FILL}
              fillOpacity={0.28}
            />
            <circle cx={42} cy={39} r={1.6} fill={CRUMB_FILL} fillOpacity={0.7} />
            <circle cx={61} cy={54} r={1.8} fill={CRUMB_FILL} fillOpacity={0.7} />
            <text
              x={52}
              y={51}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="14"
              fontWeight="700"
            >
              +1
            </text>
          </>
        );

      case 'osmotolerance':
        // Purple Jam hex and white Salt hex next to your hex
        return (
          <>
            <MiniHex cx={28} cy={46} r={13} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={68} cy={27} r={12.5} stroke={JAM_FILL} fill={JAM_FILL} fillOpacity={0.34} />
            <MiniHex cx={68} cy={65} r={12.5} stroke={SALT_FILL} fill={SALT_FILL} fillOpacity={0.26} />
            <Arrow x1={42} y1={39} x2={54} y2={33} stroke={color} opacity={0.82} />
            <Arrow x1={42} y1={53} x2={54} y2={59} stroke={color} opacity={0.82} />
          </>
        );

      case 'airborne_conidia':
        // Your hex, a free hex 2 steps away, dotted jump arc between them
        return (
          <>
            <MiniHex cx={22} cy={58} r={11.5} stroke={color} fill={color} fillOpacity={0.26} />
            <MiniHex cx={52} cy={58} r={9.5} stroke={FREE_STROKE} fill="none" strokeOpacity={0.45} />
            <MiniHex cx={82} cy={58} r={11.5} stroke={FREE_STROKE} fill="none" />
            <path
              d="M24 44 Q52 10 80 43"
              fill="none"
              stroke={color}
              strokeOpacity={0.85}
              strokeWidth={SW}
              strokeDasharray="3 3"
              strokeLinecap="round"
            />
            <polyline
              points="75.5,41.5 80.5,43.5 79.5,38"
              fill="none"
              stroke={color}
              strokeOpacity={0.85}
              strokeWidth={SW}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );

      case 'citric_etch':
        // Dark Crust hex turning into a light Crumb hex (arrow between)
        return (
          <>
            <MiniHex cx={24} cy={46} r={13.5} stroke="#92400e" fill={CRUST_FILL} fillOpacity={0.75} />
            <Arrow x1={41} y1={46} x2={61} y2={46} stroke={color} opacity={0.9} />
            <MiniHex cx={79} cy={46} r={13.5} stroke={color} fill={CRUMB_FILL} fillOpacity={0.34} />
          </>
        );

      case 'rhizomorph_cords':
        // 2 small building hexes joined to your Capital by cords, "+1" on each
        return (
          <>
            <path
              d="M34 46 C48 46 54 27 66 27"
              fill="none"
              stroke={color}
              strokeOpacity={0.8}
              strokeWidth={SW}
            />
            <path
              d="M34 46 C48 46 54 65 66 65"
              fill="none"
              stroke={color}
              strokeOpacity={0.8}
              strokeWidth={SW}
            />
            {/* Capital hex */}
            <MiniHex cx={23} cy={46} r={12.5} stroke={color} fill={color} fillOpacity={0.28} />
            <circle cx={23} cy={46} r={3.6} fill={color} />
            {/* 2 building hexes with +1 */}
            <MiniHex cx={78} cy={27} r={11.5} stroke={color} fill={color} fillOpacity={0.2} />
            <text x={78} y={31} textAnchor="middle" fill="#f8fafc" fontSize="10.5" fontWeight="700">
              +1
            </text>
            <MiniHex cx={78} cy={65} r={11.5} stroke={color} fill={color} fillOpacity={0.2} />
            <text x={78} y={69} textAnchor="middle" fill="#f8fafc" fontSize="10.5" fontWeight="700">
              +1
            </text>
          </>
        );
    }
  };

  return (
    <svg
      width={104}
      height={92}
      viewBox="0 0 104 92"
      className="shrink-0 rounded-lg border border-slate-800/90 bg-[#080c14]"
      aria-hidden="true"
    >
      {renderScene()}
    </svg>
  );
};
