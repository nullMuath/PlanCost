import { money } from '../format';
import { useTween } from '../useTween';
import { linear, pathFrom, ticks } from './scale';
import { say } from '../../i18n';

/** Yearly cash-flow bars plus the cumulative line crossing zero at break-even. */
export function CashflowChart({ flows, cumulative }: { flows: number[]; cumulative: number[] }) {
  const W = 520;
  const H = 250;
  const m = { l: 58, r: 16, t: 14, b: 34 };
  const vals = useTween([...flows, ...cumulative]);
  const f = vals.slice(0, flows.length);
  const c = vals.slice(flows.length);
  const lo = Math.min(0, ...flows, ...cumulative) * 1.1;
  const hi = Math.max(0, ...flows, ...cumulative) * 1.1 || 1;
  const n = flows.length;
  const band = (W - m.l - m.r) / n;
  const x = (i: number) => m.l + band * i + band / 2;
  const y = linear(lo, hi, H - m.b, m.t);
  const crossing = cumulative.findIndex((v) => v >= 0);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={say('Cumulative cash flow by year: {0}', cumulative.map((v, i) => say('year {0} {1}', i, money(v, true))).join(', '))}>
      {ticks(lo, hi, 5).map((t) => (
        <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid-line'} strokeWidth={t === 0 ? 1.5 : 1} />
          <text x={m.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
            {money(t, true)}
          </text>
        </g>
      ))}
      {f.map((v, i) => (
        <g key={i}>
          <rect x={x(i) - band * 0.3} y={Math.min(y(v), y(0))} width={band * 0.6} height={Math.abs(y(v) - y(0))} fill={v >= 0 ? 'var(--chart-3)' : 'var(--track)'} rx={3} />
          <text x={x(i)} y={H - m.b + 16} textAnchor="middle" className="tick">
            {say('Y{0}', i)}
          </text>
        </g>
      ))}
      <path d={pathFrom(c.map((v, i) => [x(i), y(v)]))} fill="none" stroke="var(--chart-1)" strokeWidth={2.5} />
      {c.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={i === crossing ? 'var(--good)' : 'var(--chart-1)'} />
      ))}
      {crossing > 0 && (
        <text x={x(crossing)} y={y(c[crossing]) - 14} textAnchor="middle" style={{ fill: 'var(--good)', fontSize: 12, fontWeight: 700, paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 5 }}>{say('Break-even')}</text>
      )}
    </svg>
  );
}
