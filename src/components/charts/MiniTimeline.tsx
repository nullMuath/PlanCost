import type { TimelineModel } from '../../engine';
import { useTween } from '../useTween';
import { say, tr } from '../../i18n';

const share = (v: number) => `${100 * Math.min(1, Math.max(0, v))}%`;

/** Compact project-card timeline: progress, today dot, deadline tick. */
export function MiniTimeline({ model }: { model: TimelineModel }) {
  const end = Math.max(model.plannedDuration, model.deadline, model.elapsed) * 1.05;
  const [done, today, deadline] = useTween([model.doneMonths / end, model.elapsed / end, model.deadline / end]);
  const started = model.status.kind !== 'not-started';
  const text = started
    ? say('Month {0} of {1}, {2}% done, {3}', model.elapsed.toFixed(1), model.plannedDuration.toFixed(1), Math.round(model.eva.percentComplete * 100), tr(model.status.label))
    : say('Not started, plan {0} months, deadline month {1}', model.plannedDuration.toFixed(1), model.deadline);
  return (
    <div>
      <svg className="chart" width="100%" height={22} role="img" aria-label={text} style={{ height: 22 }}>
        <rect x={0} y={8} width="100%" height={8} rx={4} fill="var(--track)" />
        <rect x={0} y={8} width={share(model.plannedDuration / end)} height={8} rx={4} fill="var(--chart-4)" />
        <rect x={0} y={8} width={share(done)} height={8} rx={4} fill="var(--chart-1)" />
        <line x1={share(deadline)} x2={share(deadline)} y1={2} y2={22} stroke="var(--bad)" strokeWidth={3} />
        {started && <circle cx={share(today)} cy={12} r={5} fill="var(--surface)" stroke="var(--text)" strokeWidth={2.5} />}
      </svg>
      <p className="small muted num" style={{ marginTop: 4 }}>
        {text}
      </p>
    </div>
  );
}
