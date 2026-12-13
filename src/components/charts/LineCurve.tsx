import { useTween } from '../useTween';
import { useSvgId } from './useSvgId';
import { linear, pathFrom, ticks } from './scale';

export interface Zone {
  from: number;
  to: number;
  label: string;
  color: string;
}

/** Generic line chart with shaded zones and a marker at the current x. */
export function LineCurve({
  points,
  marker,
  zones = [],
  xLabel,
  yLabel,
  formatX = (v) => v.toFixed(1),
  formatY = (v) => v.toFixed(0),
  yMax,
  ariaLabel,
}: {
  points: { x: number; y: number }[];
  marker?: { x: number; y: number; label: string };
  zones?: Zone[];
  xLabel: string;
  yLabel: string;
  formatX?: (v: number) => string;
  formatY?: (v: number) => string;
  yMax?: number;
  ariaLabel: string;
}) {
  const W = 520;
  const clip = useSvgId('clip');
  const H = 240;
  const m = { l: 52, r: 16, t: 16, b: 38 };
  const ys = useTween(points.map((p) => p.y));
  const [mx, my] = useTween([marker?.x ?? 0, marker?.y ?? 0]);
  const minX = points[0]?.x ?? 0;
  const maxX = points[points.length - 1]?.x ?? 1;
  const top = yMax ?? Math.max(...points.map((p) => p.y)) * 1.05;
  const x = linear(minX, maxX, m.l, W - m.r);
  const y = linear(0, top, H - m.b, m.t);
  const clampY = (v: number) => Math.max(m.t, Math.min(H - m.b, y(v)));
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <defs>
        <clipPath id={clip}>
          <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} />
        </clipPath>
      </defs>
      {zones.map((z) => (
        <g key={z.label}>
          <rect x={x(z.from)} y={m.t} width={Math.max(0, x(z.to) - x(z.from))} height={H - m.t - m.b} fill={z.color} />
          <text x={x(z.from) + 6} y={H - m.b - 8} className="tick" style={{ fontWeight: 650, fill: 'var(--bad)' }}>
            {z.label}
          </text>
        </g>
      ))}
      {ticks(0, top, 4).map((t) => (
        <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid-line" />
          <text x={m.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
            {formatY(t)}
          </text>
        </g>
      ))}
      {ticks(minX, maxX, 6).map((t) => (
        <text key={t} x={x(t)} y={H - m.b + 16} textAnchor="middle" className="tick">
          {formatX(t)}
        </text>
      ))}
      <text x={(m.l + W - m.r) / 2} y={H - 4} textAnchor="middle" className="tick">
        {xLabel}
      </text>
      <text x={12} y={(m.t + H - m.b) / 2} textAnchor="middle" className="tick" transform={`rotate(-90 12 ${(m.t + H - m.b) / 2})`}>
        {yLabel}
      </text>
      <path clipPath={`url(#${clip})`} d={pathFrom(points.map((p, i) => [x(p.x), y(ys[i])]))} fill="none" stroke="var(--chart-1)" strokeWidth={2.5} />
      {marker && (
        <g>
          <line x1={x(mx)} x2={x(mx)} y1={m.t} y2={H - m.b} stroke="var(--text)" strokeDasharray="4 3" />
          <circle cx={x(mx)} cy={clampY(my)} r={6} fill="var(--surface)" stroke="var(--text)" strokeWidth={2.5} />
          <text
            x={x(mx) > W / 2 ? x(mx) - 10 : x(mx) + 10}
            y={Math.max(m.t + 28, clampY(my) - 10)}
            textAnchor={x(mx) > W / 2 ? 'end' : 'start'}
            className="lbl"
            style={{ fill: 'var(--text)', fontWeight: 650 }}
          >
            {marker.label}
          </text>
        </g>
      )}
    </svg>
  );
}
