import { useTween } from '../useTween';
import { linear } from './scale';
import { say, tr } from '../../i18n';

export interface RangeDatum {
  label: string;
  low: number;
  high: number;
  current: number;
}

/** Tornado chart: each row spans best → worst case around the current value. */
export function RangeBars({ data, format }: { data: RangeDatum[]; format: (v: number) => string }) {
  const W = 520;
  const rowH = 36;
  const labelW = 190;
  const H = data.length * rowH + 30;
  const flat = useTween(data.flatMap((d) => [d.low, d.high, d.current]));
  const min = Math.min(...data.map((d) => d.low)) * 0.9;
  const max = Math.max(...data.map((d) => d.high)) * 1.05;
  const x = linear(min, max, labelW, W - 70);
  const cur = data[0]?.current ?? 0;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={data.map((d) => say('{0}: {1} to {2}', tr(d.label), format(d.low), format(d.high))).join('; ')}>
      {data.map((d, i) => {
        const [lo, hi] = [flat[i * 3], flat[i * 3 + 1]];
        const yy = i * rowH + 4;
        return (
          <g key={d.label}>
            <text x={0} y={yy + 17} className="lbl">
              {tr(d.label)}
            </text>
            <rect x={x(lo)} y={yy + 4} width={Math.max(0, x(cur) - x(lo))} height={20} fill="var(--chart-3)" />
            <rect x={x(cur)} y={yy + 4} width={Math.max(0, x(hi) - x(cur))} height={20} fill="var(--chart-1)" />
            <text x={x(lo) - 4} y={yy + 18} textAnchor="end" className="tick">
              {format(d.low)}
            </text>
            <text x={x(hi) + 4} y={yy + 18} className="tick">
              {format(d.high)}
            </text>
          </g>
        );
      })}
      <line x1={x(cur)} x2={x(cur)} y1={0} y2={H - 22} stroke="var(--text)" strokeWidth={2} />
      <text x={x(cur)} y={H - 6} textAnchor="middle" className="lbl" style={{ fill: 'var(--text)' }}>{say('Current {0}', format(cur))}
      </text>
    </svg>
  );
}
