import { useMemo, useState } from 'react';
import {
  COCOMO_MODE_LABELS,
  COST_DRIVERS,
  FP_TYPES,
  FP_TYPE_NAMES,
  LOC_PER_FP,
  RATING_LABELS,
  computeProject,
  functionPoints,
  type CocomoMode,
  type FpCounts,
  type FpType,
  type ProjectInput,
  type Rating,
  type Risk,
} from '../engine';
import { DEFAULT_LABOUR_RATE, HOURS_PER_PERSON_MONTH } from '../config/app';
import { mockDelphiPanel, mockProvider } from '../ai/mockProvider';
import type { SizingSuggestion } from '../ai/types';
import { addProject } from '../data/store';
import { DEFAULT_PRODUCTIVITY } from '../data/sampleProjects';
import { navigate } from '../router';
import { Card, NumberField, Slider, StatusBadge, feasibilityTone } from '../components/ui';
import { money, num, pct } from '../components/format';
import sampleRequirements from '../../docs/sample-requirements.md?raw';

const DRIVER_IDS = ['RELY', 'CPLX', 'ACAP', 'PCAP', 'TOOL'];

interface Draft {
  name: string;
  description: string;
  counts: FpCounts;
  sumFi: number;
  mode: CocomoMode;
  language: string;
  drivers: Record<string, Rating>;
  rate: number;
  deadline: number;
  risks: Risk[];
}

const EMPTY: Draft = {
  name: '',
  description: '',
  counts: { EI: 0, EO: 0, EQ: 0, ILF: 0, EIF: 0 },
  sumFi: 35,
  mode: 'organic',
  language: 'Java',
  drivers: { RELY: 'N', CPLX: 'N', ACAP: 'N', PCAP: 'N', TOOL: 'N' },
  rate: DEFAULT_LABOUR_RATE,
  deadline: 6,
  risks: [],
};

function slug(s: string) {
  return (s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project') + '-' + Date.now().toString(36);
}

/** First real sentence of the requirements (skips headings and bullet/ID prefixes). */
function summaryLine(text: string): string {
  const line = text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#'));
  return (line ?? '').replace(/^[-*•]\s*/, '').replace(/^FR-\d+[:.)]?\s*/i, '').slice(0, 140);
}

function toProject(d: Draft, id = 'draft'): ProjectInput | null {
  const total = FP_TYPES.reduce((a, t) => a + d.counts[t], 0);
  if (total <= 0 || d.rate <= 0 || d.deadline <= 0) return null;
  const fp = functionPoints({ counts: d.counts, gsc: d.sumFi }).value.fp;
  const name = d.name.trim() || 'Untitled project';
  const prod = DEFAULT_PRODUCTIVITY[d.mode];
  return {
    id,
    name,
    description: summaryLine(d.description),
    status: 'Draft',
    mode: d.mode,
    language: d.language,
    counts: d.counts,
    sumFi: d.sumFi,
    drivers: d.drivers,
    rate: d.rate,
    deadline: d.deadline,
    locProductivity: prod.loc,
    fpProductivity: prod.fp,
    reusePercent: 10,
    icase: 'N',
    delphiTasks: mockDelphiPanel(name, (fp / prod.fp) * HOURS_PER_PERSON_MONTH).tasks,
    risks: d.risks,
    progress: { elapsed: 0, percentComplete: 0, actualCost: 0 },
    economics: { annualBenefit: 0, annualOperating: 0, years: 5, discountRate: 0.1 },
  };
}

export function NewEstimate() {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [ai, setAi] = useState<SizingSuggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const project = useMemo(() => toProject(draft), [draft]);
  const result = useMemo(() => {
    if (!project) return null;
    try {
      return computeProject(project);
    } catch {
      return null;
    }
  }, [project]);

  async function analyze() {
    setBusy(true);
    try {
      const s = await mockProvider.suggestSizing(draft.description);
      setAi(s);
      setDraft((d) => ({
        ...d,
        counts: Object.fromEntries(FP_TYPES.map((t) => [t, s.counts[t].value])) as FpCounts,
        sumFi: s.sumFi.value,
        mode: s.mode.value,
        language: s.language.value,
        drivers: Object.fromEntries(DRIVER_IDS.map((id) => [id, s.drivers[id].value])),
        rate: s.rate.value,
        deadline: s.deadline.value,
      }));
    } finally {
      setBusy(false);
    }
  }

  async function loadFile(file: File) {
    if (/\.(txt|md)$/i.test(file.name) || file.type.startsWith('text/')) {
      set('description', await file.text());
    } else {
      alert('In this prototype only .txt and .md files can be read. PDF and Word are not supported yet.');
    }
  }

  function create() {
    const p = toProject(draft, slug(draft.name));
    if (!p) return;
    addProject(p);
    navigate(`/project/${encodeURIComponent(p.id)}`);
  }

  const reason = (text?: { reason: string; evidence?: string }) =>
    text ? (
      <p className="small" style={{ marginTop: 2 }}>
        <span className="ai-label">AI</span> <span className="muted">{text.reason}</span>
        {text.evidence && <span className="muted"> “{text.evidence}”</span>}
      </p>
    ) : null;

  return (
    <div className="page">
      <div>
        <a href="#/" className="small">
          ← All projects
        </a>
      </div>
      <div className="page-head">
        <div>
          <h1>New estimate</h1>
          <p className="muted">Describe the system. The assistant suggests inputs; you check and edit every value.</p>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', alignItems: 'start' }} data-layout="new-estimate">
        <div className="stack" style={{ gap: 16 }}>
          <Card>
            <div className="stack">
              <div className="field">
                <label htmlFor="ne-name">Project name</label>
                <input id="ne-name" className="input" value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Library Management System" />
              </div>
              <div className="field">
                <label htmlFor="ne-desc">Requirements</label>
                <textarea id="ne-desc" className="input" rows={8} value={draft.description} onChange={(e) => set('description', e.target.value)} placeholder="Paste or write the requirements, one per line." />
              </div>
              <div className="row">
                <button className="btn btn-ai" onClick={analyze} disabled={busy || draft.description.trim().length < 10}>
                  {busy ? 'Analyzing…' : 'Analyze with AI'}
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    set('description', sampleRequirements);
                    if (!draft.name) set('name', 'Library Management System');
                  }}
                >
                  Use sample requirements
                </button>
                <label className="btn btn-ghost">
                  Upload .txt / .md
                  <input type="file" accept=".txt,.md,text/plain,text/markdown" className="sr-only" onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])} />
                </label>
              </div>
              {ai && (
                <div className="explain" style={{ marginTop: 0 }}>
                  <span className="ai-label">AI suggestions (demo) · please review</span>
                  <ul className="small" style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                    {ai.clarifyingQuestions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <h2>Function point counts</h2>
            <div className="stack" style={{ marginTop: 12 }}>
              {FP_TYPES.map((t: FpType) => (
                <div key={t}>
                  <NumberField label={`${t} · ${FP_TYPE_NAMES[t]}`} value={draft.counts[t]} min={0} onChange={(v) => set('counts', { ...draft.counts, [t]: Math.max(0, Math.round(v)) })} />
                  {reason(ai?.counts[t])}
                </div>
              ))}
              <div>
                <Slider label="Sum of the 14 system characteristics (ΣFi)" value={draft.sumFi} min={0} max={70} onChange={(v) => set('sumFi', v)} display={(v) => `${v} → CAF ${(0.65 + 0.01 * v).toFixed(2)}`} />
                {reason(ai?.sumFi)}
              </div>
            </div>
          </Card>

          <Card>
            <h2>Project type, language and cost drivers</h2>
            <div className="grid grid-2" style={{ marginTop: 12 }}>
              <div className="field">
                <label htmlFor="ne-mode">Project type</label>
                <select id="ne-mode" className="input" value={draft.mode} onChange={(e) => set('mode', e.target.value as CocomoMode)}>
                  {Object.entries(COCOMO_MODE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                {reason(ai?.mode)}
              </div>
              <div className="field">
                <label htmlFor="ne-lang">Language</label>
                <select id="ne-lang" className="input" value={draft.language} onChange={(e) => set('language', e.target.value)}>
                  {Object.entries(LOC_PER_FP).map(([k, v]) => (
                    <option key={k} value={k}>
                      {k} ({v} LOC/FP)
                    </option>
                  ))}
                </select>
                {reason(ai?.language)}
              </div>
              {DRIVER_IDS.map((id) => {
                const d = COST_DRIVERS.find((x) => x.id === id)!;
                return (
                  <div className="field" key={id}>
                    <label htmlFor={`ne-${id}`}>
                      {d.name} ({id})
                    </label>
                    <select id={`ne-${id}`} className="input" value={draft.drivers[id]} onChange={(e) => set('drivers', { ...draft.drivers, [id]: e.target.value as Rating })}>
                      {Object.entries(d.multipliers).map(([r, m]) => (
                        <option key={r} value={r}>
                          {RATING_LABELS[r as Rating]} (× {m})
                        </option>
                      ))}
                    </select>
                    {reason(ai?.drivers[id])}
                  </div>
                );
              })}
              <div>
                <NumberField label="Labour rate" suffix="$ per person-month" value={draft.rate} min={1} step={500} onChange={(v) => set('rate', v)} />
                {reason(ai?.rate)}
              </div>
              <div>
                <NumberField label="Client deadline" suffix="months" value={draft.deadline} min={0.5} step={0.5} onChange={(v) => set('deadline', v)} />
                {reason(ai?.deadline)}
              </div>
            </div>
          </Card>

          <Card>
            <div className="row spread">
              <h2>Risks</h2>
              <button className="btn btn-sm" onClick={() => set('risks', [...draft.risks, { id: `r${Date.now()}`, name: 'New risk', probability: 0.3, cost: 20000 }])}>
                Add risk
              </button>
            </div>
            {draft.risks.length === 0 && <p className="muted small" style={{ marginTop: 8 }}>No risks yet. Risks feed the budget simulation (P50/P80).</p>}
            <div className="stack" style={{ marginTop: 8 }}>
              {draft.risks.map((r, i) => (
                <div key={r.id} className="grid" style={{ gridTemplateColumns: '2fr 1fr 1fr auto', alignItems: 'end' }}>
                  <div className="field">
                    <label htmlFor={`risk-${r.id}`}>Risk</label>
                    <input id={`risk-${r.id}`} className="input" value={r.name} onChange={(e) => set('risks', draft.risks.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
                  </div>
                  <NumberField label="Probability" value={r.probability} min={0} max={1} step={0.05} onChange={(v) => set('risks', draft.risks.map((x, k) => (k === i ? { ...x, probability: Math.min(1, Math.max(0, v)) } : x)))} />
                  <NumberField label="Cost" suffix="$" value={r.cost} min={0} step={1000} onChange={(v) => set('risks', draft.risks.map((x, k) => (k === i ? { ...x, cost: Math.max(0, v) } : x)))} />
                  <button className="btn btn-ghost btn-sm" aria-label={`Remove ${r.name}`} onClick={() => set('risks', draft.risks.filter((_, k) => k !== i))}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div style={{ position: 'sticky', top: 72 }}>
          <Card>
            <h2>Live result</h2>
            {!result ? (
              <p className="muted small" style={{ marginTop: 8 }}>
                Enter at least one function point count (or press Analyze) to see the estimate.
              </p>
            ) : (
              <div className="stack" style={{ marginTop: 12 }} aria-live="polite">
                <Row k="Function points" v={num(result.fp.value.fp, 1)} />
                <Row k="Size" v={`${num(result.loc.value, 0)} LOC`} />
                <Row k="Effort (average of 5 methods)" v={`${num(result.final.value.effort, 1)} PM`} />
                <Row k="Duration" v={`${num(result.duration, 1)} months`} />
                <Row k="Team" v={`${num(result.team, 1)} people`} />
                <Row k="P50 budget" v={money(result.simulation.p50)} />
                <Row k="80% sure under" v={money(result.simulation.p80)} />
                <Row k="Methods agree" v={pct(result.final.value.agreement)} />
                <div className="row spread">
                  <span className="muted small">Deadline {draft.deadline} months</span>
                  <StatusBadge tone={feasibilityTone(result.feasibility)}>{result.feasibility}</StatusBadge>
                </div>
                <button className="btn btn-primary" onClick={create} disabled={!draft.name.trim()}>
                  Create estimate
                </button>
                {!draft.name.trim() && <p className="small muted">Give the project a name to create it.</p>}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="row spread" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
      <span className="muted small">{k}</span>
      <strong className="num">{v}</strong>
    </div>
  );
}
