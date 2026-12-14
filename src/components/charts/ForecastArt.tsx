import { useMemo } from 'react';
import { costAtProbability, mulberry32, type ProjectEstimate } from '../../engine';
import { money, num } from '../format';
import { linear } from './scale';
import { useSvgId } from './useSvgId';
import { say } from '../../i18n';

const DOTS = 1100;

/** A report cover drawn from the project itself: every dot is a point on the way to one simulated total. */
export function ForecastArt({ estimate, seed }: { estimate: ProjectEstimate; seed: number }) {
  const W = 794;
  const H = 560;
  const paint = useSvgId('art');
  const { curve, p50 } = estimate.simulation;
  const dots = useMemo(() => {
    const random = mulberry32(seed);
    const reach = Math.max(costAtProbability(curve, 0.99) - p50, p50 - costAtProbability(curve, 0.01), 1);
    // The spread is stretched around the most likely total, so it fills the page for every project.
    const height = (cost: number) => 0.62 + (0.46 * (cost - p50)) / reach;
    const x = linear(0, 1, 92, W + 30);
    const y = linear(0, 1, H - 50, 20);
    return Array.from({ length: DOTS }, (_, i) => {
      const t = Math.sqrt(0.0015 + 0.9985 * random());
      return { cx: x(t), cy: y(height(costAtProbability(curve, (i + random()) / DOTS)) * t), r: 1 + 5.4 * t * t * (0.45 + 0.55 * random()), o: 0.5 + 0.5 * random() };
    });
  }, [curve, p50, seed]);
  return (
    <svg className="art" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={say('The cost forecast: most likely {0} after {1} months', money(p50), num(estimate.duration))}>
      <linearGradient id={paint} gradientUnits="userSpaceOnUse" x1={92} y1={0} x2={W} y2={0}>
        <stop offset="0" stopColor="#3b82f6" />
        <stop offset="0.38" stopColor="#60a5fa" />
        <stop offset="0.74" stopColor="#c58f36" />
        <stop offset="1" stopColor="#f87171" />
      </linearGradient>
      <g fill={`url(#${paint})`}>
        {dots.map((d, i) => (
          <circle key={i} cx={d.cx.toFixed(1)} cy={d.cy.toFixed(1)} r={d.r.toFixed(1)} opacity={d.o.toFixed(2)} />
        ))}
      </g>
      <circle cx={84} cy={H - 50} r={17} fill="#3b82f6" />
    </svg>
  );
}
