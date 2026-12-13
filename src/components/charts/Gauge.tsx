import { useTweenNumber } from '../useTween';

/** Half-circle gauge for a 0–1 value (e.g. probability of meeting the deadline). */
export function Gauge({ value, label }: { value: number; label: string }) {
  const v = useTweenNumber(Math.max(0, Math.min(1, value)));
  const r = 80;
  const cx = 100;
  const cy = 96;
  const angle = Math.PI * (1 - v);
  const ex = cx + r * Math.cos(angle);
  const ey = cy - r * Math.sin(angle);
  const color = v >= 0.7 ? 'var(--good)' : v >= 0.4 ? 'var(--warn)' : 'var(--bad)';
  return (
    <svg className="chart" viewBox="0 0 200 120" role="img" aria-label={`${label}: ${Math.round(value * 100)}%`} style={{ maxWidth: 260, margin: '0 auto' }}>
      <path d={`M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy}`} fill="none" stroke="var(--track)" strokeWidth={16} strokeLinecap="round" />
      {v > 0.001 && (
        <path d={`M${cx - r},${cy} A${r},${r} 0 0 1 ${ex.toFixed(2)},${ey.toFixed(2)}`} fill="none" stroke={color} strokeWidth={16} strokeLinecap="round" />
      )}
      <text x={cx} y={cy - 12} textAnchor="middle" style={{ fontSize: 28, fontWeight: 750, fill: 'var(--text)' }}>
        {Math.round(v * 100)}%
      </text>
      <text x={cx} y={cy + 18} textAnchor="middle" className="tick">
        {label}
      </text>
    </svg>
  );
}
