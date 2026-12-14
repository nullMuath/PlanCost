import { useTween } from '../useTween';
import { linear, pathFrom, ticks } from './scale';

import { locale } from '../../i18n';

export interface Series {
  label: string;
  color: string;
  points: { t: number; y: number }[];
  dashed?: boolean;
  width?: number;
}

export interface TimeMarker {
  t: number;
  label: string;
  color: string;
  dashed?: boolean;
}

const fmtDate = (t: number) => new Date(t).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });

/** Lines over calendar time, with vertical date markers (today, forecasts, deadline). */
export function TimeSeriesChart({
  series,
  markers = [],
  yLabel,
  formatY = (v) => v.toFixed(0),
  ariaLabel,
}: {
  series: Series[];
  markers?: TimeMarker[];
  yLabel: string;
  formatY?: (v: number) => string;
  ariaLabel: string;
}) {
  const W = 560;
  const H = 260;
  const m = { l: 52, r: 16, t: 26, b: 36 };
  const flat = useTween(series.flatMap((s) => s.points.map((p) => p.y)));
  const all = series.flatMap((s) => s.points);
  const ts = [...all.map((p) => p.t), ...markers.map((k) => k.t)];
  const t0 = Math.min(...ts);
  const t1 = Math.max(...ts);
  const top = Math.max(1, ...all.map((p) => p.y)) * 1.1;
  const x = linear(t0, t1, m.l, W - m.r);
  const y = linear(0, top, H - m.b, m.t);
  let k = 0;
  const xticks = ticks(0, (t1 - t0) / 86_400_000, 5).map((d) => t0 + d * 86_400_000);
  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        {ticks(0, top, 4).map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} className="grid-line" />
            <text x={m.l - 6} y={y(v) + 4} textAnchor="end" className="tick">
              {formatY(v)}
            </text>
          </g>
        ))}
        {xticks.map((v) => (
          <text key={v} x={x(v)} y={H - m.b + 16} textAnchor="middle" className="tick">
            {fmtDate(v)}
          </text>
        ))}
        <text x={12} y={(m.t + H - m.b) / 2} textAnchor="middle" className="tick" transform={`rotate(-90 12 ${(m.t + H - m.b) / 2})`}>
          {yLabel}
        </text>
        {markers.map((mk, i) => (
          <g key={`${mk.label}-${i}`}>
            <line x1={x(mk.t)} x2={x(mk.t)} y1={m.t - 4} y2={H - m.b} stroke={mk.color} strokeWidth={2} strokeDasharray={mk.dashed ? '5 3' : undefined} />
            <text
              x={x(mk.t) > W - 90 ? x(mk.t) - 4 : x(mk.t) + 4}
              y={m.t - 8 + (i % 2) * 12}
              textAnchor={x(mk.t) > W - 90 ? 'end' : 'start'}
              style={{ fill: mk.color, fontSize: 11, fontWeight: 650 }}
            >
              {mk.label}
            </text>
          </g>
        ))}
        {series.map((s) => {
          const pts = s.points.map((p) => [x(p.t), y(flat[k++] ?? p.y)] as [number, number]);
          return <path key={s.label} d={pathFrom(pts)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2.5} strokeDasharray={s.dashed ? '6 4' : undefined} />;
        })}
      </svg>
      <div className="legend" aria-hidden="true">
        {series.map((s) => (
          <span key={s.label}>
            <i style={{ background: s.dashed ? `repeating-linear-gradient(90deg, ${s.color} 0 4px, transparent 4px 7px)` : s.color, height: 4 }} /> {s.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
