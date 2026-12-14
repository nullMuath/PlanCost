import type { WeekBucket } from '../../engine';
import { useTween } from '../useTween';
import { linear, ticks } from './scale';
import { say, sayx } from '../../i18n';

/** Commits and merged PRs per week (grouped bars), active contributors as dots. */
export function WeeklyBars({ weeks }: { weeks: WeekBucket[] }) {
  const W = 560;
  const H = 250;
  const m = { l: 40, r: 36, t: 14, b: 36 };
  const vals = useTween(weeks.flatMap((w) => [w.commits, w.mergedPulls, w.contributors]));
  const top = Math.max(1, ...weeks.map((w) => w.commits)) * 1.1;
  const cTop = Math.max(1, ...weeks.map((w) => w.contributors)) * 1.25;
  const band = (W - m.l - m.r) / Math.max(1, weeks.length);
  const y = linear(0, top, H - m.b, m.t);
  const yc = linear(0, cTop, H - m.b, m.t);
  const bw = Math.max(2, band * 0.35);
  return (
    <figure style={{ margin: 0 }}>
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={say('Weekly activity over {0} weeks: {1} commits, {2} merged pull requests', weeks.length, weeks.reduce((a, w) => a + w.commits, 0), weeks.reduce((a, w) => a + w.mergedPulls, 0))}
      >
        {ticks(0, top, 4).map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} className="grid-line" />
            <text x={m.l - 6} y={y(v) + 4} textAnchor="end" className="tick">
              {v}
            </text>
          </g>
        ))}
        {ticks(0, cTop, 4).map((v) => (
          <text key={`c${v}`} x={W - m.r + 6} y={yc(v) + 4} className="tick" style={{ fill: 'var(--maybe-text)' }}>
            {Number.isInteger(v) ? v : ''}
          </text>
        ))}
        {weeks.map((w, i) => {
          const cx = m.l + band * i + band / 2;
          const [c, p, n] = [vals[i * 3], vals[i * 3 + 1], vals[i * 3 + 2]];
          return (
            <g key={w.start}>
              <rect x={cx - bw - 1} y={y(c)} width={bw} height={Math.max(0, y(0) - y(c))} fill="var(--chart-1)" rx={2} />
              <rect x={cx + 1} y={y(p)} width={bw} height={Math.max(0, y(0) - y(p))} fill="var(--chart-3)" rx={2} />
              <circle cx={cx} cy={yc(n)} r={4} fill="var(--surface)" stroke="var(--forecast)" strokeWidth={2} />
              {(i % Math.ceil(weeks.length / 8) === 0 || i === weeks.length - 1) && (
                <text x={cx} y={H - m.b + 16} textAnchor="middle" className="tick">
                  {say('W{0}', i + 1)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="legend" aria-hidden="true">
        <span>{sayx('{0} Commits', <i style={{ background: 'var(--chart-1)' }} />)}</span>
        <span>{sayx('{0} Merged PRs', <i style={{ background: 'var(--chart-3)' }} />)}</span>
        <span>{sayx('{0} Active contributors (right axis)', <i style={{ background: 'var(--surface)', border: '2px solid var(--forecast)', borderRadius: '50%' }} />)}</span>
      </div>
    </figure>
  );
}
