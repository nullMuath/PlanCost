import type { DecisionOption } from '../../engine';
import { money } from '../format';
import { say, tr } from '../../i18n';

/** Decision node → options → chance outcomes, with expected cost per option. */
export function DecisionTreeChart({ options, expected, best }: { options: DecisionOption[]; expected: number[]; best: string }) {
  const W = 640;
  const leafH = 34;
  const leaves = options.reduce((a, o) => a + o.outcomes.length, 0);
  const H = leaves * leafH + 24 * options.length;
  let yCursor = 10;
  const rootY = H / 2;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={options.map((o, i) => say('{0}: expected {1}', tr(o.name), money(expected[i]))).join('; ')}>
      <rect x={4} y={rootY - 14} width={28} height={28} fill="var(--text)" rx={3} />
      {options.map((o, i) => {
        const top = yCursor;
        const ys = o.outcomes.map((_, k) => top + k * leafH + leafH / 2);
        yCursor += o.outcomes.length * leafH + 24;
        const oy = (ys[0] + ys[ys.length - 1]) / 2;
        const isBest = o.name === best;
        return (
          <g key={o.name}>
            <path d={`M32,${rootY} C90,${rootY} 90,${oy} 150,${oy}`} fill="none" stroke={isBest ? 'var(--chart-1)' : 'var(--chart-grey)'} strokeWidth={isBest ? 3 : 1.5} />
            <circle cx={160} cy={oy} r={10} fill={isBest ? 'var(--chart-1)' : 'var(--chart-grey)'} />
            <text x={176} y={oy - 4} className="lbl" style={{ fontWeight: 700, fill: 'var(--text)' }}>
              {tr(o.name)}
            </text>
            <text x={176} y={oy + 12} className="tick" style={{ fontWeight: 600, fill: isBest ? 'var(--accent-strong)' : 'var(--text-2)' }}>
              {isBest ? say('E = {0} · lowest', money(expected[i], true)) : say('E = {0}', money(expected[i], true))}
            </text>
            {o.outcomes.map((out, k) => (
              <g key={out.label}>
                <line x1={300} x2={360} y1={oy} y2={ys[k]} stroke="var(--border-strong)" />
                <text x={366} y={ys[k] - 3} className="tick" style={{ fill: 'var(--text)' }}>
                  {out.label}
                </text>
                <text x={366} y={ys[k] + 11} className="tick">
                  {say('p = {0}, {1}', out.probability, money(out.cost, true))}
                </text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
