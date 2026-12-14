import type { ScheduledTask } from '../../engine';
import { useTween } from '../useTween';
import { linear, ticks } from './scale';
import { list, say, tr } from '../../i18n';

/** Gantt chart of a CPM schedule; critical tasks highlighted, deadline line. */
export function Gantt({ tasks, deadline }: { tasks: ScheduledTask[]; deadline?: number }) {
  const W = 760;
  const rowH = 30;
  const labelW = 200;
  const top = 22;
  const H = top + tasks.length * rowH + 10;
  const end = Math.max(...tasks.map((t) => t.lf), deadline ?? 0) * 1.05;
  const flat = useTween([...tasks.flatMap((t) => [t.es, t.ef, t.lf]), deadline ?? 0]);
  const x = linear(0, end, labelW, W - 12);
  const dl = flat[flat.length - 1];
  return (
    <div className="chart-scroll">
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={say('Gantt chart. Critical tasks: {0}', list(tasks.filter((t) => t.critical).map((t) => tr(t.name))))}>
      {ticks(0, end, 8).map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={top - 4} y2={H - 6} className="grid-line" />
          {/* The deadline's own label sits here. */}
          {!(deadline !== undefined && x(t) > x(dl) - 66 && x(t) < x(dl) + 10) && (
            <text x={x(t)} y={12} textAnchor="middle" className="tick">
              {t}
            </text>
          )}
        </g>
      ))}
      {tasks.map((t, i) => {
        const [es, ef, lf] = [flat[i * 3], flat[i * 3 + 1], flat[i * 3 + 2]];
        const yy = top + i * rowH;
        return (
          <g key={t.id}>
            <text x={0} y={yy + 18} className="lbl" style={{ fontWeight: t.critical ? 700 : 500 }}>
              {tr(t.name)}
            </text>
            {!t.critical && <rect x={x(ef)} y={yy + 11} width={Math.max(0, x(lf) - x(ef))} height={6} rx={3} fill="var(--track)" />}
            <rect x={x(es)} y={yy + 5} width={Math.max(2, x(ef) - x(es))} height={18} rx={4} fill={t.critical ? 'var(--chart-1)' : 'var(--chart-grey)'} />
          </g>
        );
      })}
      {deadline !== undefined && (
        <g>
          <line x1={x(dl)} x2={x(dl)} y1={top - 6} y2={H - 4} stroke="var(--bad)" strokeWidth={2.5} />
          <text x={x(dl) - 4} y={top - 8} textAnchor="end" style={{ fill: 'var(--bad)', fontSize: 11, fontWeight: 650 }}>{say('Deadline')}</text>
        </g>
      )}
    </svg>
    </div>
  );
}
