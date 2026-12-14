import { useTweenNumber } from '../useTween';
import { say } from '../../i18n';

/** Team members on a circle with every communication channel drawn. */
export function NetworkGraph({ n }: { n: number }) {
  const size = 260;
  const c = size / 2;
  const r = size / 2 - 22;
  const spin = useTweenNumber(n, 350);
  const nodes = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2 + (spin - n) * 0.15;
    return [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
  });
  const edges: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push([i, j]);
  const opacity = Math.max(0.12, Math.min(0.7, 6 / Math.max(1, edges.length)));
  return (
    <svg className="chart" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={say('{0} people, {1} communication channels', n, edges.length)} style={{ maxWidth: 300, margin: '0 auto' }}>
      {edges.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} stroke="var(--chart-1)" strokeOpacity={opacity} strokeWidth={1.5} />
      ))}
      {nodes.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={9} fill="var(--surface)" stroke="var(--chart-1)" strokeWidth={2.5} />
      ))}
    </svg>
  );
}
