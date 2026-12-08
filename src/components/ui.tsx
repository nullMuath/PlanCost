import { useId, useState, type ReactNode } from 'react';
import type { Step } from '../engine';
import { fmt } from '../engine';
import { mockExplain } from '../ai/mockProvider';
import type { ExplainContext } from '../ai/types';

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`card ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function KpiCard({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Card className="kpi">
      <div className="label">{label}</div>
      <div className="value num">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </Card>
  );
}

export type BadgeTone = 'good' | 'bad' | 'warn' | 'neutral' | 'info';

/** Colour is always paired with a text label. */
export function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function feasibilityTone(f: string): BadgeTone {
  return f === 'On track' ? 'good' : f === 'Compressed' ? 'warn' : 'bad';
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  display,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  display?: (v: number) => string;
}) {
  const id = useId();
  return (
    <div className="slider">
      <div className="slider-head">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="num">
          {display ? display(value) : value}
        </output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {suffix ? <span className="muted"> ({suffix})</span> : null}
      </label>
      <input
        id={id}
        className="input num"
        type="number"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      />
    </div>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string }[]; active: T; onChange: (t: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          id={`tab-${t.id}`}
          aria-selected={active === t.id}
          aria-controls={`panel-${t.id}`}
          className="tab"
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => {
            const i = tabs.findIndex((x) => x.id === active);
            if (e.key === 'ArrowRight') onChange(tabs[(i + 1) % tabs.length].id);
            if (e.key === 'ArrowLeft') onChange(tabs[(i - 1 + tabs.length) % tabs.length].id);
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function FormulaPanel({ steps }: { steps: Step[] }) {
  return (
    <div className="formula" aria-label="Formula steps">
      {steps.map((s, i) => (
        <div className="formula-step" key={i}>
          <div className="f-label">{s.label}</div>
          <div>
            <div className="f-eq">{s.formula}</div>
            <div className="f-sub">
              = {s.substituted} = <strong className="num">{fmt(s.result, Math.abs(s.result) < 10 ? 3 : 2)}</strong>
              {s.unit ? ` ${s.unit}` : ''}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Card wrapper used by every chart: title, "Show the formula" toggle and an
 * "Explain" button (mock AI text).
 */
export function ChartCard({
  title,
  subtitle,
  steps,
  explain,
  children,
  extra,
}: {
  title: string;
  subtitle?: ReactNode;
  steps?: Step[];
  explain?: { topic: string; context: ExplainContext };
  children: ReactNode;
  extra?: ReactNode;
}) {
  const [showFormula, setShowFormula] = useState(false);
  const [showExplain, setShowExplain] = useState(false);
  return (
    <Card>
      <div className="card-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="muted small">{subtitle}</p>}
        </div>
        <div className="card-actions">
          {extra}
          {steps && steps.length > 0 && (
            <button className="btn btn-ghost btn-sm" aria-pressed={showFormula} onClick={() => setShowFormula((v) => !v)}>
              {showFormula ? 'Hide the formula' : 'Show the formula'}
            </button>
          )}
          {explain && (
            <button className="btn btn-ai btn-sm" aria-pressed={showExplain} onClick={() => setShowExplain((v) => !v)}>
              Explain
            </button>
          )}
        </div>
      </div>
      {children}
      {showFormula && steps && <FormulaPanel steps={steps} />}
      {showExplain && explain && (
        <div className="explain" role="status">
          <span className="ai-label">AI explanation (demo)</span>
          <p>{mockExplain(explain.topic, explain.context)}</p>
        </div>
      )}
    </Card>
  );
}
