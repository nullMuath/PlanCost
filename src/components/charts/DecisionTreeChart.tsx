import type { DecisionOption } from '../../engine';
import { money } from '../format';

/** Decision node → options → chance outcomes, with expected cost per option. */
export function DecisionTreeChart({ options, expected, best }: { options: DecisionOption[]; expected: number[]; best: string }) {
  const W = 640;
  const leafH = 34;
  const leaves = options.reduce((a, o) => a + o.outcomes.length, 0);
  const H = leaves * leafH + 24 * options.length;
  let yCursor = 10;
  const rootY = H / 2;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={options.map((o, i) => `${o.name}: expected ${money(expected[i])}`).join('; ')}>
      <rect x={4} y={rootY - 14} width={28} height={28} fill="#16191f" rx={3} />
      {options.map((o, i) => {
        const top = yCursor;
        const ys = o.outcomes.map((_, k) => top + k * leafH + leafH / 2);
        yCursor += o.outcomes.length * leafH + 24;
        const oy = (ys[0] + ys[ys.length - 1]) / 2;
        const isBest = o.name === best;
        return (
          <g key={o.name}>
            <path d={`M32,${rootY} C90,${rootY} 90,${oy} 150,${oy}`} fill="none" stroke={isBest ? '#1d5bd8' : '#9aa1ad'} strokeWidth={isBest ? 3 : 1.5} />
            <circle cx={160} cy={oy} r={10} fill={isBest ? '#1d5bd8' : '#9aa1ad'} />
            <text x={176} y={oy - 4} className="lbl" style={{ fontWeight: 700, fill: '#16191f' }}>
              {o.name}
            </text>
            <text x={176} y={oy + 12} className="tick" style={{ fontWeight: 600, fill: isBest ? '#1747a8' : '#4a5160' }}>
              E = {money(expected[i], true)} {isBest ? '· lowest' : ''}
            </text>
            {o.outcomes.map((out, k) => (
              <g key={out.label}>
                <line x1={300} x2={360} y1={oy} y2={ys[k]} stroke="#c9ced6" />
                <text x={366} y={ys[k] - 3} className="tick" style={{ fill: '#16191f' }}>
                  {out.label}
                </text>
                <text x={366} y={ys[k] + 11} className="tick">
                  p = {out.probability} · {money(out.cost, true)}
                </text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
