import type { Tier } from '../../engine';
import { pct } from '../format';
import { say, tr } from '../../i18n';

/** Architecture diagram: tiers in series, each with 1..n parallel instances. */
export function AvailabilityDiagram({ tiers, perTier }: { tiers: Tier[]; perTier: number[] }) {
  const W = 640;
  const colW = W / tiers.length;
  const maxInst = Math.max(...tiers.map((t) => t.instances));
  const boxH = 34;
  const gap = 8;
  const H = 54 + maxInst * (boxH + gap) + 30;
  const midY = 54 + (maxInst * (boxH + gap) - gap) / 2;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tiers.map((t, i) => say('{0}: {1} instance(s), {2}', tr(t.name), t.instances, pct(perTier[i], 3))).join('; ')}>
      <defs>
        <marker id="avail-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--text-3)" />
        </marker>
      </defs>
      {tiers.map((t, i) => {
        const cx = colW * i + colW / 2;
        const bw = Math.min(150, colW - 50);
        const stackH = t.instances * (boxH + gap) - gap;
        const y0 = midY - stackH / 2;
        return (
          <g key={t.name}>
            <text x={cx} y={20} textAnchor="middle" className="lbl" style={{ fontWeight: 700, fill: 'var(--text)' }}>
              {tr(t.name)}
            </text>
            <text x={cx} y={38} textAnchor="middle" className="tick">{say('tier {0}%', (perTier[i] * 100).toFixed(4))}</text>
            {Array.from({ length: t.instances }, (_, k) => (
              <g key={k}>
                <rect x={cx - bw / 2} y={y0 + k * (boxH + gap)} width={bw} height={boxH} rx={7} fill={k === 0 ? 'var(--accent-soft)' : 'var(--surface-2)'} stroke="var(--chart-1)" strokeWidth={1.5} />
                <text x={cx} y={y0 + k * (boxH + gap) + 21} textAnchor="middle" className="tick" style={{ fill: 'var(--text)' }}>
                  {(t.availability * 100).toFixed(2)}%
                </text>
              </g>
            ))}
            {i < tiers.length - 1 && (
              <line x1={cx + bw / 2 + 4} x2={cx + colW - bw / 2 - 6} y1={midY} y2={midY} stroke="var(--text-3)" strokeWidth={2} markerEnd="url(#avail-arrow)" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
