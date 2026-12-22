import React from 'react';
import type { DistrictType, ResourceYield } from './rules';

/**
 * MoldX icon set. Every icon is drawn by hand for this game and reads by silhouette first:
 * Sugar = pointed crystal, Moisture = drop, Spores = a puffball on a stalk.
 */

export type ResourceId = keyof ResourceYield;

export const RESOURCE_ORDER: readonly ResourceId[] = [
  'sugar',
  'moisture',
  'spores',
];

export const RESOURCE_NAMES: Record<ResourceId, string> = {
  sugar: 'Sugar',
  moisture: 'Moisture',
  spores: 'Spores',
};

export const RESOURCE_COLORS: Record<ResourceId, string> = {
  sugar: '#ffd489',
  moisture: '#86cdff',
  spores: '#d9b8ff',
};

interface IconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

const svgBase = (size: number, className = '', style?: React.CSSProperties) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  className: `inline-block shrink-0 ${className}`,
  style,
  'aria-hidden': true as const,
});

export const SugarIcon: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg {...svgBase(size, className, style)}>
    <path d="M10.2 1.6 17 8.4 13.6 22H7L3.4 8.6Z" fill="#f2b75a" />
    <path d="M10.2 1.6 17 8.4 10.4 10.6Z" fill="#fff1cf" />
    <path d="M10.2 1.6 3.4 8.6l7 2Z" fill="#ffd993" />
    <path d="M10.4 10.6 17 8.4 13.6 22H10Z" fill="#d8913a" />
    <path d="m18.4 12.6 3.2 3.2L20 22h-4.4l1-5.6Z" fill="#ffe2a8" />
    <path d="m18.4 12.6 3.2 3.2L20 22h-1.6Z" fill="#e0a049" />
  </svg>
);

export const MoistureIcon: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg {...svgBase(size, className, style)}>
    <path
      d="M12 1.6c.5 0 7.4 8 7.4 13.2A7.4 7.4 0 0 1 12 22.4a7.4 7.4 0 0 1-7.4-7.6C4.6 9.6 11.5 1.6 12 1.6Z"
      fill="#4fa9ea"
    />
    <path
      d="M12 1.6c.5 0 7.4 8 7.4 13.2A7.4 7.4 0 0 1 12 22.4c4-2.5 4.6-9 0-20.8Z"
      fill="#2f7fc0"
    />
    <path
      d="M8 13.2c-.5 2.7.6 4.7 2.5 5.6"
      fill="none"
      stroke="#e4f5ff"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const SporesIcon: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg {...svgBase(size, className, style)}>
    <path
      d="M12 12c.6 4-.8 6.6-.2 10.8"
      fill="none"
      stroke="#a98bd0"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <circle cx="12" cy="8.8" r="4.2" fill="#b48ee6" />
    <circle cx="12" cy="2.7" r="2.2" fill="#e6d0ff" />
    <circle cx="6.2" cy="5" r="2.2" fill="#d9b8ff" />
    <circle cx="17.8" cy="5" r="2.2" fill="#d9b8ff" />
    <circle cx="4.7" cy="11" r="2.2" fill="#c6a1f2" />
    <circle cx="19.3" cy="11" r="2.2" fill="#c6a1f2" />
    <circle cx="8" cy="15" r="2" fill="#b48ee6" />
    <circle cx="16" cy="15" r="2" fill="#b48ee6" />
    <circle cx="10.8" cy="7.6" r="1.3" fill="#f5ecff" />
  </svg>
);

export const ResourceIcon: React.FC<IconProps & { id: ResourceId }> = ({
  id,
  ...rest
}) =>
  id === 'sugar' ? (
    <SugarIcon {...rest} />
  ) : id === 'moisture' ? (
    <MoistureIcon {...rest} />
  ) : (
    <SporesIcon {...rest} />
  );

/** A signed or unsigned amount followed by its resource icon. Screen readers get the word. */
export const Amount: React.FC<{
  id: ResourceId;
  value: number;
  signed?: boolean;
  size?: number;
  className?: string;
}> = ({ id, value, signed = false, size = 14, className = '' }) => (
  <span className={`inline-flex items-center gap-[3px] whitespace-nowrap tabular-nums ${className}`}>
    <span>
      {signed ? (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0') : value}
    </span>
    <ResourceIcon id={id} size={size} />
    <span className="sr-only"> {RESOURCE_NAMES[id]}</span>
  </span>
);

const WORD_TO_RESOURCE: Record<string, ResourceId> = {
  Sugar: 'sugar',
  Moisture: 'moisture',
  Spores: 'spores',
  Spore: 'spores',
};

/** Renders a rules string, swapping the three resource words for their icons. */
export const RichText: React.FC<{ text: string; size?: number }> = ({
  text,
  size = 13,
}) => (
  <>
    {text.split(/\b(Sugar|Moisture|Spores?)\b/).map((part, i) => {
      const id = i % 2 === 1 ? WORD_TO_RESOURCE[part] : undefined;
      return id ? (
        <span key={i} className="inline-flex align-[-0.15em]">
          <ResourceIcon id={id} size={size} />
          <span className="sr-only">{part}</span>
        </span>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      );
    })}
  </>
);

export const BuildingIcon: React.FC<IconProps & { id: DistrictType }> = ({
  id,
  size = 24,
  className,
  style,
}) => {
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (id === 'pin_forest') {
    return (
      <svg {...svgBase(size, className, style)}>
        <path d="M12 21.5V8.5M6 21.5c.3-3-.4-5 .2-8M18 21.5c-.3-3 .4-5-.2-8" {...stroke} />
        <circle cx="12" cy="5.6" r="3.1" fill="currentColor" />
        <circle cx="6.1" cy="11" r="2.4" fill="currentColor" />
        <circle cx="17.9" cy="11" r="2.4" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'dew_tap') {
    return (
      <svg {...svgBase(size, className, style)}>
        <path d="M4 21.5V9a6 6 0 0 1 12 0" {...stroke} />
        <path
          d="M16 11.5c.3 0 3.6 3.7 3.6 6.1a3.6 3.6 0 0 1-7.2 0c0-2.4 3.3-6.1 3.6-6.1Z"
          fill="currentColor"
        />
        <path d="M1.8 21.5h5" {...stroke} />
      </svg>
    );
  }
  if (id === 'spore_head') {
    return (
      <svg {...svgBase(size, className, style)}>
        <path d="M12 21.8V13" {...stroke} />
        <circle cx="12" cy="8.7" r="3.7" fill="currentColor" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <circle
            key={a}
            cx={12 + Math.cos((a * Math.PI) / 180) * 6.7}
            cy={8.7 + Math.sin((a * Math.PI) / 180) * 6.7}
            r="1.3"
            fill="currentColor"
          />
        ))}
      </svg>
    );
  }
  return (
    <svg {...svgBase(size, className, style)}>
      <path
        d="M12 22v-7M12 15 7.5 11M12 15l4.5-4M12 15V9.5M7.5 11 4.5 6.5M7.5 11l.3-5.5M16.5 11l3-4.5M16.5 11l-.3-5.5M12 9.5V4"
        {...stroke}
      />
      <circle cx="4" cy="4.6" r="1.5" fill="currentColor" />
      <circle cx="7.9" cy="3.3" r="1.5" fill="currentColor" />
      <circle cx="12" cy="2.2" r="1.5" fill="currentColor" />
      <circle cx="16.1" cy="3.3" r="1.5" fill="currentColor" />
      <circle cx="20" cy="4.6" r="1.5" fill="currentColor" />
    </svg>
  );
};

export type GlyphId =
  | 'menu'
  | 'leech'
  | 'biofilm'
  | 'worn'
  | 'settling'
  | 'cracked'
  | 'stretched'
  | 'loss'
  | 'swarm'
  | 'lock'
  | 'check'
  | 'close'
  | 'chevron'
  | 'capital'
  | 'timer'
  | 'jump'
  | 'land'
  | 'info'
  | 'flask'
  | 'hits';

const GLYPHS: Record<GlyphId, React.ReactNode> = {
  menu: (
    <path d="M4 6.5c4-1.5 5 1 8 0s5 .5 8 0M4 12.3c3 1 5-1 8 0s5-.5 8 0M4 18c4-1.3 5 .8 8 0s4 .7 8 0" />
  ),
  leech: (
    <>
      <path d="M7 4c-3 5 1 7 3 9s2 6-2 7" />
      <path d="M17 4c3 5-1 7-3 9s-2 6 2 7" />
      <path d="M7 4h3M17 4h-3M8 20h2.5M16 20h-2.5" />
    </>
  ),
  biofilm: (
    <>
      <path d="M12 3 4.5 6v6c0 4.5 3.5 7.5 7.5 9 4-1.5 7.5-4.5 7.5-9V6Z" />
      <circle cx="10" cy="10.5" r="1.3" />
      <circle cx="14.2" cy="13.3" r="1.3" />
    </>
  ),
  worn: <path d="M4 9c3-3 5 3 8 0s5 3 8 0M6 15l3 3 2-4 3 4 3-3" />,
  settling: (
    <>
      <path d="M12 4v9M8.5 9.8 12 13.3l3.5-3.5" />
      <path d="M4 17.5c3 2 5-.5 8 .5s5 1 8-.5" />
    </>
  ),
  cracked: <path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7ZM13 6l-3 5 4 2.5-3 5" />,
  stretched: <path d="M2.5 12h19M6 8l-3.5 4L6 16M18 8l3.5 4L18 16M12 9.5v5" />,
  loss: (
    <>
      <path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7Z" />
      <path d="m8.8 8.8 6.4 6.4M15.2 8.8l-6.4 6.4" />
    </>
  ),
  swarm: (
    <>
      <circle cx="9" cy="9" r="3.4" />
      <circle cx="16" cy="8" r="2.3" />
      <circle cx="14.5" cy="15" r="3" />
      <circle cx="7.5" cy="16.5" r="2" />
    </>
  ),
  lock: (
    <>
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      <path d="M5.5 11h13v9.5h-13Z" />
    </>
  ),
  check: <path d="m4.5 12.5 5 5 10-11" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  capital: (
    <>
      <path d="M4 18c0-7 3-11.5 8-11.5S20 11 20 18Z" />
      <path d="M12 6.5V3M8 9 6 6.5M16 9l2-2.5" />
    </>
  ),
  timer: <path d="M7 3h10M7 21h10M8 3c0 5 8 7 8 18M16 3c0 5-8 7-8 18" />,
  jump: <path d="M5 12h13M12.5 6l6 6-6 6" />,
  land: <path d="M12 3.5 19.5 8v8L12 20.5 4.5 16V8Z" />,
  info: <path d="M12 11v6M12 7.2v.1" />,
  flask: <path d="M9.5 3h5M10.5 3v6L5 18.5A1.7 1.7 0 0 0 6.5 21h11a1.7 1.7 0 0 0 1.5-2.5L13.5 9V3M7.5 15h9" />,
  hits: <path d="M4 20 20 4M4 4l16 16M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />,
};

export const Glyph: React.FC<IconProps & { id: GlyphId; stroke?: number }> = ({
  id,
  size = 16,
  className,
  style,
  stroke = 2,
}) => (
  <svg
    {...svgBase(size, className, style)}
    fill="none"
    stroke="currentColor"
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {GLYPHS[id]}
  </svg>
);

/** Small pointy-top hex used for push pips and terrain swatches. */
export const HexPip: React.FC<{
  size?: number;
  filled: boolean;
  color: string;
  className?: string;
}> = ({ size = 16, filled, color, className = '' }) => (
  <svg
    width={size}
    height={size * 1.12}
    viewBox="0 0 20 22.4"
    className={`inline-block shrink-0 ${className}`}
    aria-hidden="true"
  >
    <path
      d="M10 1.6 18.2 6.3v9.8L10 20.8 1.8 16.1V6.3Z"
      fill={filled ? color : 'rgba(255,255,255,0.04)'}
      stroke={filled ? color : 'rgba(214,236,228,0.5)'}
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeDasharray={filled ? undefined : '3 2.4'}
    />
    {filled && (
      <path
        d="M10 4.5 15.5 7.7"
        stroke="rgba(255,255,255,0.6)"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
    )}
  </svg>
);
