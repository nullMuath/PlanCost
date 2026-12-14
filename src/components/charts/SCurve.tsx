import { money } from '../format';
import { useTween } from '../useTween';
import { linear, pathFrom, ticks } from './scale';
import { say } from '../../i18n';

/** Cumulative probability (S-curve) of total cost, with P50 and P80 markers. */
export function SCurve({ curve, p50, p80 }: { curve: { x: number; y: number }[]; p50: number; p80: number }) {
  const W = 520;
  const H = 240;
  const m = { l: 48, r: 16, t: 14, b: 34 };
  const xs = useTween([...curve.map((c) => c.x), p50, p80]);
  const pts = xs.slice(0, curve.length);
  const [t50, t80] = xs.slice(curve.length);
  const minX = curve[0]?.x ?? 0;
  const maxX = curve[curve.length - 1]?.x ?? 1;
  const x = linear(minX, maxX, m.l, W - m.r);
  const y = linear(0, 1, H - m.b, m.t);
  const marker = (v: number, p: number, label: string) => (
    <g>
      <line x1={x(v)} x2={x(v)} y1={y(0)} y2={y(p)} stroke="var(--chart-1)" strokeDasharray="4 3" />
      <line x1={m.l} x2={x(v)} y1={y(p)} y2={y(p)} stroke="var(--chart-1)" strokeDasharray="4 3" />
      <circle cx={x(v)} cy={y(p)} r={5} fill="var(--chart-1)" />
      <text x={x(v) + 8} y={y(p) + 14} className="lbl">
        {label} {money(v, true)}
      </text>
    </g>
  );
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={say('Cost confidence curve. P50 {0}, P80 {1}', money(p50), money(p80))}>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid-line" />
          <text x={m.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
            {t * 100}%
          </text>
        </g>
      ))}
      {ticks(minX, maxX, 5).map((t) => (
        <text key={t} x={x(t)} y={H - m.b + 16} textAnchor="middle" className="tick">
          {money(t, true)}
        </text>
      ))}
      <text x={(m.l + W - m.r) / 2} y={H - 2} textAnchor="middle" className="tick">{say('Total cost (labour + risks that occur)')}</text>
      <path d={pathFrom(pts.map((v, i) => [x(v), y(curve[i].y)]))} fill="none" stroke="var(--chart-1)" strokeWidth={2.5} />
      {marker(t50, 0.5, 'P50')}
      {marker(t80, 0.8, 'P80')}
    </svg>
  );
}
