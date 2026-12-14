import type { TimelineModel } from '../../engine';
import { useTween } from '../useTween';
import { useSvgId } from './useSvgId';
import { linear, ticks } from './scale';
import { say, sayx, stripMarks, tr } from '../../i18n';

const PHASE_FILL = ['var(--chart-4)', 'var(--chart-4b)', 'var(--chart-3)', 'var(--chart-4b)', 'var(--chart-4)'];

/**
 * Project timeline: the planned bar split into phases, "you are here",
 * work done, client deadline, forecast finish and the overrun zone.
 */
export function Timeline({ model }: { model: TimelineModel }) {
  const W = 860;
  const stripes = useSvgId('stripes');
  const H = 168;
  const padL = 14;
  const padR = 14;
  const barY = 52;
  const barH = 40;
  const [elapsed, done, forecast, deadline, scaleEnd, plan, ...ends] = useTween([
    model.elapsed,
    model.doneMonths,
    model.forecastFinish,
    model.deadline,
    model.scaleEnd,
    model.plannedDuration,
    ...model.phases.map((p) => p.end),
  ]);
  const x = linear(0, scaleEnd, padL, W - padR);
  const started = model.status.kind !== 'not-started';
  const overrun = started && forecast > plan + 0.01;
  const forecastShown = Math.min(forecast, scaleEnd);

  // Keep labels inside the chart.
  // Half the label width (about 7 px per character at 12 px) so long labels are not cut off.
  const clampX = (v: number, label: string) => {
    const half = (stripMarks(label).length * 7) / 2 + 2;
    return Math.max(padL + half, Math.min(W - padR - half, v));
  };
  const deadlineLabel = say('Deadline, month {0}', deadline.toFixed(1));
  const forecastLabel = say('Forecast finish, month {0}', forecast > scaleEnd ? `${forecast.toFixed(1)} →` : forecast.toFixed(1));
  const hereLabel = say('You are here, month {0}', elapsed.toFixed(1));

  return (
    <figure style={{ margin: 0 }}>
      <div className="chart-scroll">
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={say('Timeline: plan {0} months, now month {1}, {2}, deadline month {3}, forecast finish month {4}', model.plannedDuration.toFixed(1), model.elapsed.toFixed(1), tr(model.status.label), model.deadline, model.forecastFinish.toFixed(1))}
      >
        <defs>
          <pattern id={stripes} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="var(--maybe-soft)" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="var(--forecast)" strokeWidth="3" />
          </pattern>
        </defs>

        {/* phases */}
        {model.phases.map((p, i) => {
          const s = i === 0 ? 0 : ends[i - 1];
          const e = ends[i];
          const w = x(e) - x(s);
          return (
            <g key={p.id}>
              <rect x={x(s)} y={barY} width={Math.max(0, w - 1.5)} height={barH} fill={PHASE_FILL[i]} rx={i === 0 ? 6 : 0} />
              {w > tr(p.label).length * 7.2 + 14 && (
                <>
                  <text x={x(s) + 7} y={barY + 17} className="lbl" style={{ fontSize: 12, fill: 'var(--text)' }}>
                    {tr(p.label)}
                  </text>
                  <text x={x(s) + 7} y={barY + 32} className="tick" style={{ fill: 'var(--text-2)' }}>{say('to month {0}', e.toFixed(1))}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* overrun zone */}
        {overrun && (
          <rect x={x(plan)} y={barY} width={Math.max(0, x(forecastShown) - x(plan))} height={barH} fill={`url(#${stripes})`} />
        )}

        {/* work done strip */}
        <rect x={x(0)} y={barY + barH + 6} width={Math.max(0, x(Math.min(done, scaleEnd)) - x(0))} height={10} rx={3} fill="var(--text)" />
        <text x={x(0)} y={barY + barH + 30} className="tick">{say('Work done: {0} of {1} planned months', done.toFixed(1), plan.toFixed(1))}</text>

        {/* deadline */}
        <line x1={x(deadline)} x2={x(deadline)} y1={barY - 8} y2={barY + barH + 18} stroke="var(--bad)" strokeWidth={2.5} />
        <text x={clampX(x(deadline), deadlineLabel)} y={H - 6} textAnchor="middle" style={{ fill: 'var(--bad)', fontSize: 12, fontWeight: 650 }}>
          {deadlineLabel}
        </text>

        {/* forecast finish */}
        {started && (
          <>
            <line x1={x(forecastShown)} x2={x(forecastShown)} y1={barY - 8} y2={barY + barH + 18} stroke="var(--forecast)" strokeWidth={2.5} strokeDasharray="5 3" />
            <text
              x={clampX(x(forecastShown), forecastLabel)}
              y={barY + barH + 46}
              textAnchor="middle"
              style={{ fill: 'var(--maybe-text)', fontSize: 12, fontWeight: 650 }}
            >
              {forecastLabel}
            </text>
          </>
        )}

        {/* you are here */}
        {started && (
          <g>
            <line x1={x(elapsed)} x2={x(elapsed)} y1={barY - 22} y2={barY + barH} stroke="var(--chart-1)" strokeWidth={3} />
            <circle cx={x(elapsed)} cy={barY - 22} r={5} fill="var(--chart-1)" />
            <text x={clampX(x(elapsed), hereLabel)} y={barY - 32} textAnchor="middle" style={{ fill: 'var(--accent-strong)', fontSize: 12.5, fontWeight: 700 }}>
              {hereLabel}
            </text>
          </g>
        )}

        {/* axis */}
        {ticks(0, model.scaleEnd, 8).map((t) => (
          <text key={t} x={x(t)} y={barY - 4} textAnchor="middle" className="tick" style={{ fontSize: 10 }} opacity={started ? 0 : 1}>
            {t}
          </text>
        ))}
      </svg>
      </div>
      <div className="legend" aria-hidden="true">
        <span>{sayx('{0} Planned phases', <i style={{ background: 'var(--chart-3)' }} />)}</span>
        <span>{sayx('{0} Work done', <i style={{ background: 'var(--text)' }} />)}</span>
        <span>{sayx('{0} Today', <i style={{ background: 'var(--chart-1)' }} />)}</span>
        <span>{sayx('{0} Client deadline', <i style={{ background: 'var(--bad)' }} />)}</span>
        <span>{sayx('{0} Forecast finish', <i style={{ background: 'var(--forecast)' }} />)}</span>
        <span>{sayx('{0} Overrun', <i style={{ background: 'repeating-linear-gradient(45deg,var(--forecast) 0 3px,var(--maybe-soft) 3px 7px)' }} />)}</span>
      </div>
    </figure>
  );
}
