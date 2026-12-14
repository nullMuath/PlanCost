import type { ProjectEstimate } from '../../engine';
import { money } from '../format';
import { linear, pathFrom, ticks } from './scale';
import { say } from '../../i18n';

/** Each risk by how likely it is and what it would cost. Numbers match the register. */
export function RiskMap({ rows, budget }: { rows: ProjectEstimate['riskRegister']['rows']; budget: number }) {
  const W = 658;
  const H = 270;
  const m = { l: 56, r: 14, t: 14, b: 38 };
  const top = Math.max(...rows.map((r) => r.cost), 1) * 1.22;
  const x = linear(0, 1, m.l, W - m.r);
  const y = linear(0, top, H - m.b, m.t);
  const limit = budget * 0.05;
  // Above this curve a single risk is worth more than 5% of the budget.
  const from = limit / top;
  const curve = Array.from({ length: 41 }, (_, i) => from + ((1 - from) * i) / 40).map((p): [number, number] => [x(p), y(limit / p)]);
  const biggest = Math.max(...rows.map((r) => r.exposure), 1);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rows.map((r, i) => say('{0}. {1}: {2}% likely, {3}', i + 1, r.name, Math.round(r.probability * 100), money(r.cost))).join('; ')}>
      {from < 0.95 && (
        <>
          <path d={`${pathFrom(curve)} L${x(1)},${y(top)} Z`} fill="var(--bad-soft)" opacity={0.75} />
          <path d={pathFrom(curve)} fill="none" stroke="var(--bad)" strokeWidth={1.2} strokeDasharray="5 4" />
          <text x={x(1) - 8} y={m.t + 16} textAnchor="end" style={{ fill: 'var(--bad)', fontSize: 11.5, fontWeight: 620 }}>{say('Worth more than 5% of the budget')}</text>
        </>
      )}
      {ticks(0, top, 4).map((t) => (
        <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid-line'} />
          <text x={m.l - 8} y={y(t) + 4} textAnchor="end" className="tick">
            {money(t, true)}
          </text>
        </g>
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <text key={t} x={x(t)} y={H - m.b + 17} textAnchor={t === 1 ? 'end' : 'middle'} className="tick">
          {t * 100}%
        </text>
      ))}
      <text x={x(0.5)} y={H - 3} textAnchor="middle" className="tick">{say('How likely it is')}</text>
      {rows.map((r, i) => (
        <g key={r.id}>
          <circle cx={x(r.probability)} cy={y(r.cost)} r={11 + 13 * Math.sqrt(r.exposure / biggest)} fill="var(--chart-1)" opacity={0.2} />
          <circle cx={x(r.probability)} cy={y(r.cost)} r={11} fill="var(--chart-1)" />
          <text x={x(r.probability)} y={y(r.cost) + 4} textAnchor="middle" style={{ fill: 'var(--on-accent)', fontSize: 12, fontWeight: 700 }}>
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}
