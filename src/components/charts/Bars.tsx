import { useTween } from '../useTween';
import { useSvgId } from './useSvgId';
import { linear } from './scale';

import { getLang, tr } from '../../i18n';

export interface BarDatum {
  label: string;
  value: number;
  /** Muted bars are shown but not part of the result. */
  muted?: boolean;
  note?: string;
}

/** Horizontal bars with an optional reference line (e.g. the final estimate). */
export function Bars({
  data,
  format,
  reference,
  referenceLabel,
}: {
  data: BarDatum[];
  format: (v: number) => string;
  reference?: number;
  referenceLabel?: string;
}) {
  const W = 520;
  const hatch = useSvgId('hatch');
  const rowH = 34;
  const labelW = 190;
  const H = data.length * rowH + 28;
  const vals = useTween([...data.map((d) => d.value), reference ?? 0]);
  const max = Math.max(...data.map((d) => d.value), reference ?? 0) * 1.15 || 1;
  // Units are longer words in Arabic, so the values need more room.
  const x = linear(0, max, labelW, W - (getLang() === 'ar' ? 50 : 10));
  const ref = vals[data.length];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={data.map((d) => `${tr(d.label)}: ${format(d.value)}`).join('; ')}>
      <defs>
        <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="var(--track)" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--chart-grey)" strokeWidth="2" />
        </pattern>
      </defs>
      {data.map((d, i) => {
        const yy = i * rowH + 6;
        const v = vals[i];
        return (
          <g key={d.label}>
            <text x={0} y={yy + 15} className="lbl">
              {tr(d.label)}
            </text>
            {d.note && (
              <text x={0} y={yy + 28} className="tick" style={{ fontSize: 10 }}>
                {tr(d.note)}
              </text>
            )}
            <rect x={labelW} y={yy + 3} width={Math.max(0, x(v) - labelW)} height={18} rx={4} fill={d.muted ? `url(#${hatch})` : 'var(--chart-1)'} />
          </g>
        );
      })}
      {reference !== undefined && (
        <g>
          <line x1={x(ref)} x2={x(ref)} y1={0} y2={H - 22} stroke="var(--text)" strokeWidth={2} strokeDasharray="4 3" />
          <text x={x(ref)} y={H - 6} textAnchor="middle" className="lbl" style={{ fill: 'var(--text)' }}>
            {referenceLabel}{' '}{format(reference)}
          </text>
        </g>
      )}
      {/* Values last, with a halo, so the reference line never runs through them. */}
      {data.map((d, i) => (
        <text key={d.label} x={x(vals[i]) + 8} y={i * rowH + 22} className="tick" style={{ fontWeight: 600, fill: 'var(--text)', paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 5 }}>
          {format(d.value)}
        </text>
      ))}
    </svg>
  );
}
