import { useEffect, useMemo, useRef, useState } from 'react';
import { costAtProbability, fanRange, mulberry32, type ProjectEstimate } from '../../engine';
import { money } from '../format';
import { useTween } from '../useTween';
import { linear, ticks } from './scale';
import { useSvgId } from './useSvgId';
import { getLang, say } from '../../i18n';

/** The chart draws at its real width, so its text stays readable on a phone. */
function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Push labels apart so they never overlap (positions run from top to bottom). */
function spaced(ys: number[], gap: number): number[] {
  const out = [...ys];
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap);
  return out;
}

const DOTS = 320;
/**
 * Where each dot sits: `u` picks a total from the simulated cost curve and `t` a moment on the way there.
 * `u` covers the curve evenly, so the dots are dense exactly where outcomes are likely. The same every time.
 */
const random = mulberry32(11);
const SEEDS = Array.from({ length: DOTS }, (_, i) => ({
  u: 0.015 + (0.97 * (i + random())) / DOTS,
  t: Math.sqrt(0.004 + 0.996 * random()),
  a: random() * Math.PI * 2,
}));

/**
 * Money over time: from zero today to the simulated totals at the finish.
 * The dots follow the simulated totals; the line is the most likely one.
 * The deadline and the real spending so far are drawn on top.
 */
export function ForecastFan({ simulation, duration, deadline, spent, height = 270 }: { simulation: ProjectEstimate['simulation']; duration: number; deadline: number; spent?: { elapsed: number; cost: number }; height?: number }) {
  const [ref, W] = useWidth(640);
  const H = height;
  const paint = useSvgId('fan');
  const range = useMemo(() => fanRange(simulation), [simulation]);
  const totals = useMemo(() => SEEDS.map((s) => costAtProbability(simulation.curve, s.u)), [simulation]);
  const narrow = W < 460;
  const m = { l: 10, r: narrow ? 104 : 168, t: 22, b: 40 };
  const [low, mid, high, top, end, dl] = useTween([range.low, range.mid, range.high, range.top, duration, deadline], 600);
  const xMax = Math.max(duration, deadline, spent?.elapsed ?? 0) * 1.04;
  const yMax = Math.max(costAtProbability(simulation.curve, 0.985), spent?.cost ?? 0) * 1.03;
  const x = linear(0, xMax, m.l + 8, W - m.r);
  const y = linear(0, yMax, H - m.b, m.t);
  const x0 = x(0);
  const y0 = y(0);
  const xe = x(end);
  const labelX = Math.max(xe, x(dl)) + 10;
  const [topY, highY, midY, lowY] = spaced([y(top), y(high), y(mid), y(low)], 17);
  const step = ticks(0, xMax, narrow ? 4 : 7);
  const summary = say('Cost forecast. After {0} months the total is most likely around {1}; 80% of outcomes cost less than {2}. Deadline month {3}.{4}', duration.toFixed(1), money(range.mid), money(range.high), deadline, spent ? say(' Spent {0} by month {1}.', money(spent.cost), spent.elapsed.toFixed(1)) : '');
  return (
    <div ref={ref}>
      <svg className="fan chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} style={{ height: H }}>
        {step.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={m.t} y2={y0} className="grid-line" />
            <text x={x(t)} y={y0 + 17} textAnchor="middle" className="tick">
              {t}
            </text>
          </g>
        ))}
        <text x={x0} y={H - 5} className="tick">{say('Months from start')}</text>
        <line x1={x0} x2={W - m.r} y1={y0} y2={y0} className="axis" />

        <defs>
          <linearGradient id={paint} gradientUnits="userSpaceOnUse" x1={x0} y1={0} x2={x(duration)} y2={0}>
            <stop offset="0" style={{ stopColor: 'var(--fan-1)' }} />
            <stop offset="0.38" style={{ stopColor: 'var(--fan-2)' }} />
            <stop offset="0.7" style={{ stopColor: 'var(--fan-3)' }} />
            <stop offset="1" style={{ stopColor: 'var(--fan-4)' }} />
          </linearGradient>
        </defs>
        <g className="open" style={{ transformOrigin: `${x0}px ${y0}px` }}>
          <path d={`M${x0},${y0} L${xe},${y(high)} L${xe},${y(low)} Z`} fill={`url(#${paint})`} opacity={0.24} />
        </g>
        <g fill={`url(#${paint})`}>
          {SEEDS.map((s, i) => (
            <circle
              key={i}
              className="dot"
              cx={x(duration * s.t)}
              cy={y(totals[i] * s.t)}
              r={1.3 + 1.9 * s.t}
              opacity={0.8}
              style={{ '--dx': `${Math.cos(s.a) * 70}px`, '--dy': `${Math.sin(s.a) * 60}px`, '--d': `${Math.round(s.t * 320)}ms` } as React.CSSProperties}
            />
          ))}
        </g>
        <line x1={x0} y1={y0} x2={xe} y2={y(mid)} stroke="var(--text)" strokeWidth={2.5} strokeLinecap="round" />

        <line x1={x(dl)} x2={x(dl)} y1={m.t - 6} y2={y0} stroke="var(--bad)" strokeWidth={2} strokeDasharray="5 4" />
        <text x={x(dl) - 6} y={m.t + 2} textAnchor={x(dl) < 120 ? 'start' : 'end'} dx={x(dl) < 120 ? 12 : 0} style={{ fill: 'var(--bad)', fontSize: 12.5, fontWeight: 650 }}>{say('Deadline')}</text>

        {[
          { at: y(top), label: topY, name: 'P90', value: top },
          { at: y(high), label: highY, name: narrow ? 'P80' : say('80% sure under'), value: high },
          { at: y(mid), label: midY, name: narrow ? 'P50' : say('Most likely'), value: mid },
          { at: y(low), label: lowY, name: 'P10', value: low },
        ].map((r, i) => (
          <g key={i}>
            <path d={`M${xe + 2},${r.at} L${labelX - 4},${r.label}`} stroke="var(--border-strong)" fill="none" />
            <text x={labelX} y={r.label + 4} style={{ fill: i === 0 || i === 3 ? 'var(--text-2)' : 'var(--text)', fontSize: 12.5, fontWeight: i === 0 || i === 3 ? 500 : 680 }}>
              {getLang() === 'ar' ? `${r.name} ${money(r.value, true)}` : `${money(r.value, true)} ${r.name}`}
            </text>
          </g>
        ))}

        {spent && spent.cost > 0 && (
          <g>
            <line x1={x0} y1={y0} x2={x(spent.elapsed)} y2={y(spent.cost)} stroke="var(--actual)" strokeWidth={4} strokeLinecap="round" />
            <circle cx={x(spent.elapsed)} cy={y(spent.cost)} r={7} fill="var(--actual)" stroke="var(--surface)" strokeWidth={2.5} />
            <text x={x(spent.elapsed)} y={y(spent.cost) - 16} textAnchor={x(spent.elapsed) < 90 ? 'start' : 'end'} style={{ fill: 'var(--actual)', fontSize: 12.5, fontWeight: 680, paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 4 }}>
              {say('{0} spent', money(spent.cost, true))}</text>
          </g>
        )}
        <circle cx={x0} cy={y0} r={6} fill="var(--actual)" />
      </svg>
    </div>
  );
}
