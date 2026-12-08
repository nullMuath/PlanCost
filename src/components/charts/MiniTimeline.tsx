import type { TimelineModel } from '../../engine';
import { useTween } from '../useTween';

/** Compact project-card timeline: progress, today dot, deadline tick. */
export function MiniTimeline({ model }: { model: TimelineModel }) {
  const end = Math.max(model.plannedDuration, model.deadline, model.elapsed) * 1.05;
  const [done, today, deadline] = useTween([model.doneMonths / end, model.elapsed / end, model.deadline / end]);
  const started = model.status.kind !== 'not-started';
  const text = started
    ? `Month ${model.elapsed.toFixed(1)} of ${model.plannedDuration.toFixed(1)} · ${Math.round(model.eva.percentComplete * 100)}% done · ${model.status.label}`
    : `Not started · plan ${model.plannedDuration.toFixed(1)} months · deadline month ${model.deadline}`;
  return (
    <div>
      <svg className="chart" viewBox="0 0 300 22" role="img" aria-label={text} preserveAspectRatio="none" style={{ height: 22 }}>
        <rect x={0} y={8} width={300} height={8} rx={4} fill="#e7eaef" />
        <rect x={0} y={8} width={300 * (model.plannedDuration / end)} height={8} rx={4} fill="#c9d6f2" />
        <rect x={0} y={8} width={Math.max(0, 300 * Math.min(1, done))} height={8} rx={4} fill="#1d5bd8" />
        <rect x={300 * Math.min(1, deadline) - 1.5} y={2} width={3} height={20} fill="#b42318" />
        {started && <circle cx={300 * Math.min(1, today)} cy={12} r={5} fill="#fff" stroke="#16191f" strokeWidth={2.5} />}
      </svg>
      <p className="small muted num" style={{ marginTop: 4 }}>
        {text}
      </p>
    </div>
  );
}
