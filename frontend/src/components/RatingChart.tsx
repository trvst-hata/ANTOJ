import { useState } from 'react';
import type { RatingHistoryItem } from '@/types/rating';
import { getRatingTierMeta } from '@/utils/ratingTier';

interface RatingChartProps {
  history: RatingHistoryItem[];
  currentRating: number;
}

const THRESHOLDS = [
  { val: 1200, color: '#22c55e', label: '1200' },
  { val: 1400, color: '#06b6d4', label: '1400' },
  { val: 1600, color: '#3b82f6', label: '1600' },
  { val: 1900, color: '#a855f7', label: '1900' },
  { val: 2100, color: '#f97316', label: '2100' },
  { val: 2400, color: '#ef4444', label: '2400' },
];

export function RatingChart({ history, currentRating }: RatingChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (history.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-[#dfe3ea] bg-slate-50/60 px-4 text-center text-xs text-slate-500">
        Chưa có dữ liệu biến động Rating. Hãy tham gia kỳ thi Rated và chờ tính điểm sau khi kết thúc.
      </div>
    );
  }

  const width = 680;
  const height = 220;
  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allValues = [
    currentRating,
    ...history.map((h) => h.old_rating).filter((v) => v > 0),
    ...history.map((h) => h.new_rating),
  ];
  const minVal = Math.max(0, Math.min(...allValues) - 120);
  const maxVal = Math.max(...allValues) + 120;
  const span = Math.max(200, maxVal - minVal);

  const xAt = (idx: number) =>
    history.length === 1
      ? padL + plotW / 2
      : padL + (idx / (history.length - 1)) * plotW;

  const yAt = (val: number) => padT + plotH - ((val - minVal) / span) * plotH;

  const polylinePoints = history
    .map((h, i) => `${xAt(i).toFixed(1)},${yAt(h.new_rating).toFixed(1)}`)
    .join(' ');

  const hovered = hoveredIdx !== null ? history[hoveredIdx] ?? null : null;

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Biểu đồ lịch sử Rating"
      >
        {/* Background */}
        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="#f8fafc"
          rx={4}
        />

        {/* Tier threshold lines */}
        {THRESHOLDS.filter((t) => t.val >= minVal && t.val <= maxVal).map((t) => {
          const y = yAt(t.val);
          return (
            <g key={t.val}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke={t.color}
                strokeOpacity={0.35}
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize={10}
                fill="#64748b"
                fontFamily="JetBrains Mono, monospace"
              >
                {t.label}
              </text>
            </g>
          );
        })}

        {/* Main polyline */}
        {history.length > 1 && (
          <polyline
            fill="none"
            stroke="#0f766e"
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polylinePoints}
          />
        )}

        {/* Data dots */}
        {history.map((h, idx) => {
          const cx = xAt(idx);
          const cy = yAt(h.new_rating);
          const tier = getRatingTierMeta(h.new_rating);
          const isActive = hoveredIdx === idx;
          return (
            <circle
              key={`${h.contest_id}-${idx}`}
              cx={cx}
              cy={cy}
              r={isActive ? 6.5 : 4.5}
              fill={tier.hex}
              stroke="#ffffff"
              strokeWidth={2}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              tabIndex={0}
            />
          );
        })}
      </svg>

      {hovered && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#dfe3ea] bg-slate-50 px-3 py-2 text-xs">
          <div>
            <span className="font-semibold text-slate-900">
              {hovered.contest_title}
            </span>
            <span className="ml-2 text-slate-500">Hạng #{hovered.rank}</span>
          </div>
          <div className="font-mono font-semibold">
            <span>{hovered.old_rating}</span>
            <span className="mx-1 text-slate-400">→</span>
            <span className={getRatingTierMeta(hovered.new_rating).textClass}>
              {hovered.new_rating}
            </span>
            <span
              className={`ml-1.5 ${
                hovered.delta >= 0 ? 'text-emerald-600' : 'text-red-600'
              }`}
            >
              ({hovered.delta >= 0 ? `+${hovered.delta}` : hovered.delta})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
