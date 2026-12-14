import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Step } from '../engine';
import { fmt } from '../engine';
import { mockExplain } from '../ai/mockProvider';
import type { ExplainContext } from '../ai/types';
import { Icon, type IconName } from './icons';
import { openAssistant } from './uiState';
import { getLang, say, tr } from '../i18n';

/** Id of the project on screen, so charts can hand a follow-up question to the assistant. */
export const ProjectContext = createContext<string | null>(null);

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`card ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function KpiCard({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className="value num">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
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
  label: ReactNode;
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
  label: ReactNode;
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
    <div className="tabs" role="tablist" aria-label={say('Project sections')}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          id={`tab-${t.id}`}
          aria-selected={active === t.id}
          aria-controls={`panel-${t.id}`}
          tabIndex={active === t.id ? 0 : -1}
          className="tab"
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => {
            const forward = getLang() === 'ar' ? 'ArrowLeft' : 'ArrowRight';
            const step = e.key === forward ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? -1 : 0;
            if (!step) return;
            const next = tabs[(tabs.findIndex((x) => x.id === active) + step + tabs.length) % tabs.length].id;
            onChange(next);
            requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus());
          }}
        >
          {tr(t.label)}
        </button>
      ))}
    </div>
  );
}

/** Choose one of a few views. */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="filter" role="group" aria-label={label} style={{ justifySelf: 'start' }}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {tr(o.label)}
        </button>
      ))}
    </div>
  );
}

/** A button that opens a small list of actions. Closes on Escape, outside click or choice. */
export function Menu({ label, trigger, children, className = '', buttonClass = 'btn btn-ghost btn-icon' }: { label: string; trigger: ReactNode; children: ReactNode; className?: string; buttonClass?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      <button ref={button} type="button" className={buttonClass} aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((v) => !v)}>
        {trigger}
      </button>
      {open && (
        <div className={`menu ${className}`} onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon, children, onClick, danger }: { icon: IconName; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" className={danger ? 'btn-danger' : ''} onClick={onClick}>
      <Icon name={icon} /> {children}
    </button>
  );
}

export function AiLabel({ children }: { children: ReactNode }) {
  return (
    <span className="ai-label">
      <Icon name="assistant" /> {children}
    </span>
  );
}

/** Content that unfolds in place. */
export function Reveal({ children }: { children: ReactNode }) {
  return (
    <div className="reveal">
      <div>{children}</div>
    </div>
  );
}

export function FormulaPanel({ steps }: { steps: Step[] }) {
  return (
    <div className="formula" aria-label={say('Formula steps')}>
      {steps.map((s, i) => (
        <div className="formula-step" key={i}>
          <div className="f-label">{tr(s.label)}</div>
          <div dir="ltr">
            <div className="f-eq">{tr(s.formula)}</div>
            <div className="f-sub">
              = {tr(s.substituted)} = <strong className="num">{fmt(s.result, Math.abs(s.result) < 10 ? 3 : 2)}</strong>
              {s.unit ? ` ${tr(s.unit)}` : ''}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Every chart sits in one of these: title, its formula step by step, and a plain-language explanation. */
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
  const projectId = useContext(ProjectContext);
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
            <button className="btn btn-ghost btn-sm" aria-expanded={showFormula} onClick={() => setShowFormula((v) => !v)}>
              {showFormula ? say('Hide the formula') : say('Show the formula')}
            </button>
          )}
          {explain && (
            <button className="btn btn-ai btn-sm" aria-expanded={showExplain} onClick={() => setShowExplain((v) => !v)}>
              {showExplain ? say('Hide explanation') : say('Explain')}
            </button>
          )}
        </div>
      </div>
      <div className="chart-body">{children}</div>
      {showExplain && explain && (
        <Reveal>
          <div className="explain" role="status">
            <AiLabel>{say('In plain words')}</AiLabel>
            <p>{mockExplain(explain.topic, explain.context)}</p>
            {projectId && (
              <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => openAssistant(projectId, say('Tell me more about “{0}” for this project. What should we do about it?', title))}>{say('Ask a follow-up')}</button>
            )}
          </div>
        </Reveal>
      )}
      {showFormula && steps && (
        <Reveal>
          <FormulaPanel steps={steps} />
        </Reveal>
      )}
    </Card>
  );
}
