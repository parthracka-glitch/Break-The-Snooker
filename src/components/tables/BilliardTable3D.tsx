import React, { useId } from 'react';
import { TableType } from '../../types/table.types';

export type TableVisualStatus = 'available' | 'occupied' | 'paused' | 'reserved' | 'maintenance';

interface BilliardTable3DProps {
  type: TableType;
  status: TableVisualStatus;
  shortCode: string;
  size?: 'compact' | 'large';
  className?: string;
}

interface BallSpec {
  cx: number;
  cy: number;
  r: number;
  color: string;
  stripe?: boolean;
}

const Ball3D: React.FC<{ ball: BallSpec; highlightId: string }> = ({ ball, highlightId }) => (
  <g>
    <ellipse
      cx={ball.cx + 1.0}
      cy={ball.cy + 1.7}
      rx={ball.r * 0.94}
      ry={ball.r * 0.58}
      fill="rgba(0,0,0,0.5)"
    />
    <circle cx={ball.cx} cy={ball.cy} r={ball.r} fill={ball.stripe ? '#F5F4ED' : ball.color} />
    {ball.stripe && (
      <rect
        x={ball.cx - ball.r}
        y={ball.cy - ball.r * 0.42}
        width={ball.r * 2}
        height={ball.r * 0.84}
        rx={ball.r * 0.34}
        fill={ball.color}
      />
    )}
    <circle cx={ball.cx} cy={ball.cy} r={ball.r} fill={`url(#${highlightId})`} />
  </g>
);

export const BilliardTable3D: React.FC<BilliardTable3DProps> = ({
  type,
  status,
  shortCode,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const isSnooker = type === 'snooker';
  const isOccupied = status === 'occupied' || status === 'paused';
  const isReserved = status === 'reserved';
  const isMaintenance = status === 'maintenance';

  const stageClass = isMaintenance
    ? 'brk-table-stage-maintenance'
    : isOccupied
    ? 'brk-table-stage-occupied'
    : isReserved
    ? 'brk-table-stage-reserved'
    : 'brk-table-stage';

  // Generous 380x208 viewBox so legs, shadow, pockets, and rails are never clipped.
  // Clearly distinct geometry:
  //   Pool (8ft): shorter, wider, stocky modern American/English pool silhouette.
  //   Snooker (12ft): visibly longer, sleeker full-size championship silhouette.
  const outer = isSnooker
    ? { tl: [34, 42], tr: [346, 42], br: [364, 152], bl: [16, 152] }
    : { tl: [60, 26], tr: [320, 26], br: [346, 154], bl: [34, 154] };

  const apron = isSnooker
    ? { bl: [16, 152], br: [364, 152], bbr: [358, 173], bbl: [22, 173] }
    : { bl: [34, 154], br: [346, 154], bbr: [340, 176], bbl: [40, 176] };

  const felt = isSnooker
    ? { tl: [50, 54], tr: [330, 54], br: [343, 140], bl: [37, 140] }
    : { tl: [78, 40], tr: [302, 40], br: [322, 139], bl: [58, 139] };

  const pts = (coords: number[][]) => coords.map((p) => p.join(',')).join(' ');

  // Pool table: larger vivid 15-ball solid & stripe rack
  const poolRack: BallSpec[] = [
    { cx: 120, cy: 90, r: 4.9, color: '#F5F5F0' }, // cue ball
    { cx: 232, cy: 90, r: 4.7, color: '#EAB308' },
    { cx: 241.5, cy: 84.5, r: 4.7, color: '#2563EB' },
    { cx: 241.5, cy: 95.5, r: 4.7, color: '#DC2626' },
    { cx: 251, cy: 79, r: 4.7, color: '#7C3AED', stripe: true },
    { cx: 251, cy: 90, r: 4.7, color: '#111413' }, // 8-ball
    { cx: 251, cy: 101, r: 4.7, color: '#EA580C', stripe: true },
    { cx: 260.5, cy: 73.5, r: 4.7, color: '#16A34A' },
    { cx: 260.5, cy: 84.5, r: 4.7, color: '#991B1B', stripe: true },
    { cx: 260.5, cy: 95.5, r: 4.7, color: '#EAB308', stripe: true },
    { cx: 260.5, cy: 106.5, r: 4.7, color: '#2563EB', stripe: true },
    { cx: 270, cy: 68, r: 4.7, color: '#EA580C' },
    { cx: 270, cy: 79, r: 4.7, color: '#991B1B' },
    { cx: 270, cy: 90, r: 4.7, color: '#16A34A', stripe: true },
    { cx: 270, cy: 101, r: 4.7, color: '#DC2626', stripe: true },
    { cx: 270, cy: 112, r: 4.7, color: '#7C3AED' },
  ];

  const poolActive: BallSpec[] = [
    { cx: 152, cy: 96, r: 4.9, color: '#F5F5F0' },
    { cx: 194, cy: 66, r: 4.7, color: '#EAB308' },
    { cx: 214, cy: 114, r: 4.7, color: '#DC2626' },
    { cx: 248, cy: 60, r: 4.7, color: '#2563EB' },
    { cx: 264, cy: 98, r: 4.7, color: '#111413' },
    { cx: 288, cy: 78, r: 4.7, color: '#EA580C', stripe: true },
    { cx: 118, cy: 116, r: 4.7, color: '#16A34A' },
    { cx: 229, cy: 84, r: 4.7, color: '#991B1B', stripe: true },
    { cx: 162, cy: 62, r: 4.7, color: '#7C3AED', stripe: true },
    { cx: 294, cy: 116, r: 4.7, color: '#2563EB', stripe: true },
  ];

  // Snooker table: smaller 22-ball championship setup (15 reds + 6 colors + cue)
  const snookerRack: BallSpec[] = [
    // Baulk colors on D-line
    { cx: 106, cy: 80, r: 3.1, color: '#15803D' }, // green
    { cx: 106, cy: 97, r: 3.1, color: '#78350F' }, // brown
    { cx: 106, cy: 114, r: 3.1, color: '#EAB308' }, // yellow
    { cx: 95, cy: 104, r: 3.2, color: '#F5F5F0' }, // cue in D
    // Blue (center), pink (pyramid spot), black (foot spot)
    { cx: 190, cy: 97, r: 3.2, color: '#2563EB' },
    { cx: 256, cy: 97, r: 3.2, color: '#EC4899' },
    { cx: 314, cy: 97, r: 3.2, color: '#111413' },
    // Tight 15 crimson reds pyramid
    { cx: 266, cy: 97, r: 2.95, color: '#C81E1E' },
    { cx: 272.2, cy: 93.4, r: 2.95, color: '#C81E1E' },
    { cx: 272.2, cy: 100.6, r: 2.95, color: '#C81E1E' },
    { cx: 278.4, cy: 89.8, r: 2.95, color: '#C81E1E' },
    { cx: 278.4, cy: 97, r: 2.95, color: '#C81E1E' },
    { cx: 278.4, cy: 104.2, r: 2.95, color: '#C81E1E' },
    { cx: 284.6, cy: 86.2, r: 2.95, color: '#C81E1E' },
    { cx: 284.6, cy: 93.4, r: 2.95, color: '#C81E1E' },
    { cx: 284.6, cy: 100.6, r: 2.95, color: '#C81E1E' },
    { cx: 284.6, cy: 107.8, r: 2.95, color: '#C81E1E' },
    { cx: 290.8, cy: 82.6, r: 2.95, color: '#C81E1E' },
    { cx: 290.8, cy: 89.8, r: 2.95, color: '#C81E1E' },
    { cx: 290.8, cy: 97, r: 2.95, color: '#C81E1E' },
    { cx: 290.8, cy: 104.2, r: 2.95, color: '#C81E1E' },
    { cx: 290.8, cy: 111.4, r: 2.95, color: '#C81E1E' },
  ];

  const snookerActive: BallSpec[] = [
    { cx: 106, cy: 80, r: 3.1, color: '#15803D' },
    { cx: 106, cy: 97, r: 3.1, color: '#78350F' },
    { cx: 106, cy: 114, r: 3.1, color: '#EAB308' },
    { cx: 204, cy: 88, r: 3.2, color: '#F5F5F0' },
    { cx: 190, cy: 97, r: 3.2, color: '#2563EB' },
    { cx: 256, cy: 97, r: 3.2, color: '#EC4899' },
    { cx: 314, cy: 97, r: 3.2, color: '#111413' },
    { cx: 224, cy: 76, r: 2.95, color: '#C81E1E' },
    { cx: 238, cy: 118, r: 2.95, color: '#C81E1E' },
    { cx: 266, cy: 85, r: 2.95, color: '#C81E1E' },
    { cx: 274, cy: 102, r: 2.95, color: '#C81E1E' },
    { cx: 286, cy: 90, r: 2.95, color: '#C81E1E' },
    { cx: 296, cy: 114, r: 2.95, color: '#C81E1E' },
    { cx: 270, cy: 70, r: 2.95, color: '#C81E1E' },
    { cx: 252, cy: 112, r: 2.95, color: '#C81E1E' },
    { cx: 158, cy: 116, r: 2.95, color: '#C81E1E' },
  ];

  const balls = isSnooker ? (isOccupied ? snookerActive : snookerRack) : isOccupied ? poolActive : poolRack;

  // Distinct pocket sizing: wide drop pockets for Pool, tighter rounded brass plates for Snooker
  const pockets = isSnooker
    ? [
        { cx: 49, cy: 53, r: 6.4 },
        { cx: 190, cy: 50.5, r: 5.5 },
        { cx: 331, cy: 53, r: 6.4 },
        { cx: 35, cy: 141, r: 7.4 },
        { cx: 190, cy: 143.5, r: 6.2 },
        { cx: 345, cy: 141, r: 7.4 },
      ]
    : [
        { cx: 77, cy: 39, r: 8.6 },
        { cx: 190, cy: 36.5, r: 7.4 },
        { cx: 303, cy: 39, r: 8.6 },
        { cx: 56, cy: 140, r: 9.8 },
        { cx: 190, cy: 142.5, r: 8.2 },
        { cx: 324, cy: 140, r: 9.8 },
      ];

  // Pool has ivory diamond sights; full-size snooker tables traditionally do not
  const poolDiamondTop = [128, 158, 222, 252];
  const poolDiamondBottom = [118, 152, 228, 262];

  const rimGlowColor = isMaintenance
    ? 'rgba(107, 114, 128, 0.25)'
    : status === 'occupied'
    ? 'rgba(239, 68, 68, 0.42)'
    : status === 'paused'
    ? 'rgba(245, 158, 11, 0.40)'
    : isReserved
    ? 'rgba(59, 130, 246, 0.44)'
    : 'rgba(34, 197, 94, 0.32)';

  const beamGradient =
    status === 'occupied'
      ? 'linear-gradient(90deg, transparent, #F87171, transparent)'
      : status === 'paused'
      ? 'linear-gradient(90deg, transparent, #FBBF24, transparent)'
      : isReserved
      ? 'linear-gradient(90deg, transparent, #60A5FA, transparent)'
      : 'linear-gradient(90deg, transparent, #4ADE80, transparent)';

  return (
    <div
      className={`relative w-full h-full ${stageClass} overflow-hidden select-none flex items-center justify-center px-2 py-2 ${className}`}
    >
      {/* Crisp Table ID badge */}
      <span className="absolute top-2 left-2.5 z-10 px-1.5 py-0.5 rounded-[5px] bg-[#0E1110]/90 border border-[#2C3732] text-[#F1F5F3] text-[10px] font-bold tracking-wide">
        {shortCode}
      </span>

      {/* Subtle table type label bottom-left so Pool vs Snooker reads instantly */}
      <span className="absolute bottom-1.5 left-2.5 z-10 px-1.5 py-0.5 rounded-[4px] bg-[#0E1110]/75 text-[#9AA8A1] text-[9px] font-semibold uppercase tracking-wider">
        {isSnooker ? '12ft Snooker' : '8ft Pool'}
      </span>

      {/* Subtle overhead pendant lamp beam */}
      {!isMaintenance && (
        <div
          aria-hidden="true"
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[52%] h-[2px] opacity-80 rounded-b-full"
          style={{ background: beamGradient }}
        />
      )}

      <svg
        viewBox="0 0 380 202"
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
        role="img"
        aria-label={`${isSnooker ? '12ft Championship Snooker' : '8ft English Pool'} table ${shortCode} (${status})`}
      >
        <defs>
          {/* Strachan tournament green baize with subtle differentiation */}
          <radialGradient id={`felt-${uid}`} cx="50%" cy="42%" r="65%">
            <stop offset="0%" stopColor={isMaintenance ? '#3B4240' : isSnooker ? '#1E8258' : '#166F4D'} />
            <stop offset="62%" stopColor={isMaintenance ? '#2B3130' : isSnooker ? '#105A3E' : '#0E4E36'} />
            <stop offset="100%" stopColor={isMaintenance ? '#1F2423' : '#083323'} />
          </radialGradient>

          {/* Subtle baize directional nap pattern */}
          <pattern id={`nap-${uid}`} width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M 0 3 L 6 3" stroke="rgba(255,255,255,0.025)" strokeWidth="0.7" />
          </pattern>

          {/* Warm club lamp pool of light */}
          <radialGradient id={`lamp-${uid}`} cx="50%" cy="46%" r="54%">
            <stop offset="0%" stopColor={isReserved ? 'rgba(96,165,250,0.18)' : isOccupied ? 'rgba(255,222,175,0.2)' : 'rgba(200,255,225,0.08)'} />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>

          {/* Pool: dark walnut rails; Snooker: richer traditional English mahogany */}
          <linearGradient id={`railTop-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isSnooker ? '#7B4227' : '#5F412D'} />
            <stop offset="40%" stopColor={isSnooker ? '#532917' : '#3E291C'} />
            <stop offset="100%" stopColor={isSnooker ? '#30160B' : '#241710'} />
          </linearGradient>

          <linearGradient id={`apron-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isSnooker ? '#2C150C' : '#22160F'} />
            <stop offset="100%" stopColor="#100A07" />
          </linearGradient>

          <linearGradient id={`brass-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isSnooker ? '#ECC981' : '#D5DCE0'} />
            <stop offset="45%" stopColor={isSnooker ? '#BA8838' : '#8C979E'} />
            <stop offset="100%" stopColor={isSnooker ? '#6F4D1C' : '#4E565B'} />
          </linearGradient>

          <radialGradient id={`ballSpec-${uid}`} cx="32%" cy="28%" r="64%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.78)" />
            <stop offset="28%" stopColor="rgba(255,255,255,0.12)" />
            <stop offset="72%" stopColor="rgba(0,0,0,0.06)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.5)" />
          </radialGradient>

          <linearGradient id={`cue-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1E130B" />
            <stop offset="36%" stopColor="#5C3B23" />
            <stop offset="80%" stopColor="#E1BD8E" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>

          <clipPath id={`feltClip-${uid}`}>
            <polygon points={pts([felt.tl, felt.tr, felt.br, felt.bl])} />
          </clipPath>
        </defs>

        {/* Contact shadow */}
        <ellipse cx="190" cy="181" rx={isSnooker ? 168 : 152} ry="14" fill="rgba(0,0,0,0.7)" />

        {/* Turned legs underneath cabinet (6 legs for full-size 12ft Snooker, 4 for 8ft Pool) */}
        {isSnooker ? (
          <>
            <polygon points={pts([[38, 170], [52, 170], [50, 187], [40, 187]])} fill="#180D08" />
            <polygon points={pts([[110, 171], [122, 171], [120, 186], [112, 186]])} fill="#140B07" />
            <polygon points={pts([[184, 171], [196, 171], [195, 186], [185, 186]])} fill="#120906" />
            <polygon points={pts([[258, 171], [270, 171], [268, 186], [260, 186]])} fill="#140B07" />
            <polygon points={pts([[328, 170], [342, 170], [340, 187], [330, 187]])} fill="#180D08" />
          </>
        ) : (
          <>
            <polygon points={pts([[60, 172], [78, 172], [74, 189], [62, 189]])} fill="#140D09" />
            <polygon points={pts([[302, 172], [320, 172], [318, 189], [306, 189]])} fill="#140D09" />
          </>
        )}

        {/* Cabinet 3D apron */}
        <polygon points={pts([apron.bl, apron.br, apron.bbr, apron.bbl])} fill={`url(#apron-${uid})`} />
        <rect x="170" y={isSnooker ? 159 : 161} width="40" height="6.5" rx="1.5" fill={`url(#brass-${uid})`} opacity="0.86" />
        <line x1={apron.bl[0]} y1={apron.bl[1]} x2={apron.br[0]} y2={apron.br[1]} stroke={rimGlowColor} strokeWidth="1.4" />

        {/* Top beveled wooden rail */}
        <polygon
          points={pts([outer.tl, outer.tr, outer.br, outer.bl])}
          fill={`url(#railTop-${uid})`}
          stroke={isSnooker ? '#9E5D38' : '#7C624D'}
          strokeOpacity="0.4"
          strokeWidth="1"
        />
        <line
          x1={outer.tl[0] + 6}
          y1={outer.tl[1] + 0.9}
          x2={outer.tr[0] - 6}
          y2={outer.tr[1] + 0.9}
          stroke="rgba(255,228,196,0.28)"
          strokeWidth="1"
        />

        {/* Ivory diamond sights ONLY on Pool tables */}
        {!isSnooker && (
          <>
            {poolDiamondTop.map((x) => (
              <circle key={`dt-${x}`} cx={x} cy="33" r="1.5" fill="#EDE5CE" opacity="0.88" />
            ))}
            {poolDiamondBottom.map((x) => (
              <circle key={`db-${x}`} cx={x} cy="146.5" r="1.7" fill="#EDE5CE" opacity="0.88" />
            ))}
          </>
        )}

        {/* Deep cushion bevel */}
        <polygon
          points={pts([
            [felt.tl[0] - 3, felt.tl[1] - 3],
            [felt.tr[0] + 3, felt.tr[1] - 3],
            [felt.br[0] + 3, felt.br[1] + 3],
            [felt.bl[0] - 3, felt.bl[1] + 3],
          ])}
          fill="#06261B"
        />

        {/* Green Baize + subtle felt nap */}
        <polygon points={pts([felt.tl, felt.tr, felt.br, felt.bl])} fill={`url(#felt-${uid})`} />
        <g clipPath={`url(#feltClip-${uid})`}>
          <polygon points={pts([felt.tl, felt.tr, felt.br, felt.bl])} fill={`url(#nap-${uid})`} />
          <ellipse cx="190" cy="92" rx="135" ry="50" fill={`url(#lamp-${uid})`} />

          {/* Cushion inner drop shadows */}
          <polygon
            points={pts([felt.tl, felt.tr, [felt.tr[0] - 6, felt.tr[1] + 7], [felt.tl[0] + 6, felt.tl[1] + 7]])}
            fill="rgba(0,0,0,0.3)"
          />
          <polygon
            points={pts([felt.tl, [felt.tl[0] + 8, felt.tl[1] + 4], [felt.bl[0] + 8, felt.bl[1] - 4], felt.bl])}
            fill="rgba(0,0,0,0.24)"
          />
          <polygon
            points={pts([felt.tr, [felt.tr[0] - 8, felt.tr[1] + 4], [felt.br[0] - 8, felt.br[1] - 4], felt.br])}
            fill="rgba(0,0,0,0.24)"
          />

          {/* Markings */}
          {!isMaintenance && (
            <>
              <line
                x1={isSnooker ? 110 : 118}
                y1={felt.tl[1]}
                x2={isSnooker ? 100 : 108}
                y2={felt.bl[1]}
                stroke="rgba(241,245,243,0.44)"
                strokeWidth="0.95"
              />
              {isSnooker ? (
                <>
                  <path
                    d="M 106 80 A 17 17 0 0 0 106 114"
                    fill="none"
                    stroke="rgba(241,245,243,0.44)"
                    strokeWidth="0.95"
                  />
                  <circle cx="190" cy="97" r="1.1" fill="rgba(241,245,243,0.52)" />
                  <circle cx="256" cy="97" r="1.1" fill="rgba(241,245,243,0.52)" />
                  <circle cx="314" cy="97" r="1.1" fill="rgba(241,245,243,0.52)" />
                </>
              ) : (
                <circle cx="251" cy="90" r="1.4" fill="rgba(241,245,243,0.45)" />
              )}
            </>
          )}

          {/* Protective cover fold texture in maintenance */}
          {isMaintenance && (
            <g opacity="0.34">
              <line x1="78" y1="30" x2="128" y2="155" stroke="#000000" strokeWidth="14" />
              <line x1="194" y1="30" x2="226" y2="155" stroke="#000000" strokeWidth="10" />
              <line x1="286" y1="30" x2="256" y2="155" stroke="#FFFFFF" strokeWidth="5" opacity="0.18" />
            </g>
          )}

          {/* Balls */}
          {!isMaintenance &&
            balls.map((ball, i) => <Ball3D key={i} ball={ball} highlightId={`ballSpec-${uid}`} />)}

          {/* Resting cue stick on Occupied / Paused */}
          {isOccupied && !isMaintenance && (
            <g transform={isSnooker ? 'rotate(-11 204 88)' : 'rotate(-14 152 96)'}>
              <line
                x1={isSnooker ? 116 : 62}
                y1={isSnooker ? 90 : 98}
                x2={isSnooker ? 197 : 144}
                y2={isSnooker ? 90 : 98}
                stroke="rgba(0,0,0,0.46)"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <line
                x1={isSnooker ? 116 : 62}
                y1={isSnooker ? 87.5 : 95.5}
                x2={isSnooker ? 197 : 144}
                y2={isSnooker ? 87.5 : 95.5}
                stroke={`url(#cue-${uid})`}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>

        {/* Pocket castings (brushed steel for Pool, classic brass for Snooker) */}
        {pockets.map((pk, idx) => (
          <g key={idx}>
            <circle cx={pk.cx} cy={pk.cy} r={pk.r + 2.1} fill={`url(#brass-${uid})`} />
            <circle cx={pk.cx} cy={pk.cy} r={pk.r} fill="#080B0A" />
            <circle cx={pk.cx} cy={pk.cy + 0.9} r={pk.r * 0.7} fill="#020403" />
          </g>
        ))}

        {/* Maintenance tag */}
        {isMaintenance && (
          <g>
            <rect
              x="136"
              y="84"
              width="108"
              height="22"
              rx="6"
              fill="rgba(14,17,16,0.86)"
              stroke="rgba(156,163,175,0.45)"
              strokeWidth="0.9"
            />
            <text
              x="190"
              y="98.5"
              textAnchor="middle"
              fill="#D1D5DB"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="0.09em"
            >
              MAINTENANCE
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
