import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { draftRequirements, suggestSizing, useAiSource } from '../ai/client';
import type { AiTrace as Trace } from '../ai/trace';
import type { RequirementsDraft, SizingSuggestion, Suggestion } from '../ai/types';
import {
  COCOMO_MODE_LABELS,
  COST_DRIVERS,
  FP_TYPES,
  LOC_PER_FP,
  RATING_LABELS,
  computeProject,
  type CocomoMode,
  type FpType,
  type ProjectEstimate,
  type Rating,
} from '../engine';
import { DRIVER_IDS, applySuggestion, draftToProject, emptyDraft, loadDraft, projectToDraft, saveDraft, type Draft } from '../data/draft';
import { useProfiles } from '../data/profiles';
import { DOCUMENT_TYPES, readDocument } from '../data/readDocument';
import { addProject, getProject, newProjectId, updateProject, type StoredProject } from '../data/store';
import { navigate } from '../router';
import { AiLabel, Card, NumberField, Slider, StatusBadge, feasibilityTone } from '../components/ui';
import { Icon } from '../components/icons';
import { ForecastFan } from '../components/charts/ForecastFan';
import { money, num, pct, people } from '../components/format';
import { toast } from '../components/uiState';
import { AiTrace } from '../components/AiTrace';
import { RiskRows } from '../components/RiskRows';
import { useTween } from '../components/useTween';
import sampleRequirements from '../../docs/sample-requirements.md?raw';
import sampleRequirementsAr from '../../docs/sample-requirements.ar.md?raw';
import { getLang, ltr, mark, say, sayx, textDir, tr } from '../i18n';

const STEPS = [mark('Start'), mark('Requirements'), mark('Size'), mark('Conditions')];
const [START, REQUIREMENTS, SIZE, CONDITIONS] = [0, 1, 2, 3];

/** Number the requirements FR-01, FR-02 and so on. */
const numbered = (lines: string[]) => lines.map((l, i) => `FR-${String(i + 1).padStart(2, '0')}: ${l.replace(/^FR-\d+:\s*/, '')}`).join('\n');

/** Plain names first; the function-point term stays visible for estimators. */
const COUNT_LABELS: Record<FpType, { name: string; hint: string }> = {
  EI: { name: mark('Things people enter or change'), hint: mark('Forms, edits, deletions. External inputs (EI).') },
  EO: { name: mark('Reports and messages produced'), hint: mark('Reports, emails, exports. External outputs (EO).') },
  EQ: { name: mark('Searches and views'), hint: mark('Lookups that change nothing. External inquiries (EQ).') },
  ILF: { name: mark('Groups of data you keep'), hint: mark('For example customers or orders. Internal files (ILF).') },
  EIF: { name: mark('Data from other systems'), hint: mark('For example a payment provider. External files (EIF).') },
};

export function NewEstimate() {
  const { active } = useProfiles();
  const [initial] = useState(() => loadDraft() ?? emptyDraft(active));
  const sized = FP_TYPES.some((t) => initial.counts[t] > 0);
  return (
    <EstimateForm
      title={say('New estimate')}
      initial={initial}
      startAt={sized ? SIZE : initial.requirements.trim() ? REQUIREMENTS : START}
      onChange={saveDraft}
      submitLabel={say('Create estimate')}
      toProject={(d, id) => draftToProject(d, id)}
      onSubmit={(d) => {
        const p = draftToProject(d, newProjectId(d.name));
        if (!p) return;
        addProject({ ...p, ownerId: active.id });
        saveDraft(null);
        toast(say('Created {0}', p.name));
        navigate(`/project/${encodeURIComponent(p.id)}`);
      }}
      onReset={() => saveDraft(null)}
    />
  );
}

export function EditEstimate({ id }: { id: string }) {
  const [project] = useState(() => getProject(id));
  if (!project)
    return (
      <div className="page">
        <div className="card empty">
          <h2>{say('Project not found')}</h2>
          <p>{say('It may have been deleted.')}</p>
          <div className="row">
            <a className="btn" href="#/projects">{say('Back to projects')}</a>
          </div>
        </div>
      </div>
    );
  return (
    <EstimateForm
      title={say('Edit {0}', project.name)}
      initial={projectToDraft(project)}
      startAt={SIZE}
      submitLabel={say('Save changes')}
      toProject={(d, pid) => draftToProject(d, pid, project)}
      projectId={id}
      onSubmit={(d) => {
        const next = draftToProject(d, id, getProject(id) ?? project);
        if (!next) return;
        toast(say('Estimate saved'), updateProject(id, next));
        navigate(`/project/${encodeURIComponent(id)}`);
      }}
    />
  );
}

function EstimateForm({
  title,
  initial,
  startAt = START,
  submitLabel,
  toProject,
  projectId = 'draft',
  onSubmit,
  onChange,
  onReset,
}: {
  title: string;
  initial: Draft;
  startAt?: number;
  submitLabel: string;
  toProject: (d: Draft, id: string) => StoredProject | null;
  projectId?: string;
  onSubmit: (d: Draft) => void;
  onChange?: (d: Draft) => void;
  onReset?: () => void;
}) {
  const { active } = useProfiles();
  const { source, model } = useAiSource();
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(startAt);
  const ai = draft.ai;
  const [drafted, setDrafted] = useState<{ value: RequirementsDraft; trace: Trace } | null>(null);
  const [busy, setBusy] = useState<false | 'file' | 'draft' | 'size'>(false);
  const [idea, setIdea] = useState('');
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  useEffect(() => {
    if (mounted.current) onChange?.(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // Move focus to the new step's heading so keyboard and screen-reader users follow along.
  useEffect(() => {
    if (mounted.current) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    }
    mounted.current = true;
  }, [step]);

  const estimate = useMemo(() => {
    const p = toProject(draft, projectId);
    if (!p) return null;
    try {
      return computeProject(p);
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, projectId]);
  const sized = FP_TYPES.some((t) => draft.counts[t] > 0);
  const long = draft.requirements.trim().length >= 10;

  async function analyse() {
    setBusy('size');
    try {
      const s = await suggestSizing(draft.requirements);
      setDraft((d) => ({ ...applySuggestion(d, s.value, active), ai: s, skipped: [] }));
      setStep(SIZE);
    } finally {
      setBusy(false);
    }
  }

  /** Put new text in the requirements step, with a way back if it replaced something. */
  function useRequirements(requirements: string, name?: string) {
    const before = draft;
    setDraft((d) => ({ ...d, requirements, name: d.name || name || '' }));
    setStep(REQUIREMENTS);
    if (before.requirements.trim() && before.requirements !== requirements) toast(say('Requirements replaced'), () => setDraft((d) => ({ ...d, requirements: before.requirements })));
  }

  async function write(text: string) {
    setBusy('draft');
    setError('');
    try {
      const d = await draftRequirements(text);
      setDrafted(d);
      useRequirements(numbered([...d.value.requirements.map((x) => x.text), ...d.value.constraints]), d.value.name);
    } catch (e) {
      setError(say('{0} Your text is still here.', e instanceof Error ? tr(e.message) : say('The AI could not be reached.')));
    } finally {
      setBusy(false);
    }
  }

  async function loadFile(file: File) {
    setBusy('file');
    setError('');
    try {
      const text = await readDocument(file);
      setDrafted(null);
      useRequirements(text);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : say('This file could not be read.'));
    } finally {
      setBusy(false);
    }
  }

  function removeAssumed(text: string) {
    set('requirements', numbered(draft.requirements.split('\n').filter((l) => l.trim() && !l.endsWith(text))));
    setDrafted((d) => d && { ...d, value: { ...d.value, requirements: d.value.requirements.filter((x) => x.text !== text) } });
  }

  const reason = (s?: Suggestion<unknown>) =>
    s?.reason ? (
      <p className="reason">
        <span dir={textDir(tr(s.reason))}>{tr(s.reason)}</span> {s.evidence && <q dir={textDir(s.evidence)}>{s.evidence}</q>}
      </p>
    ) : null;
  const sg = ai?.value;
  // The values as suggested, to tell them from the ones a person changed.
  const base = useMemo(() => (sg ? applySuggestion(emptyDraft(active), sg, active) : null), [sg, active]);
  const by = ai?.source === 'model' ? (model?.name ?? say('AI')) : say('Keyword rules');
  const skipped = draft.skipped ?? [];

  /** Says whether a box still holds its suggestion, and offers the way back when it does not. */
  const status = (same: boolean, suggested: string, onReset: () => void) =>
    base && (
      <span className={`origin ${same ? '' : 'mine'}`}>
        {same ? (
          say('Suggested')
        ) : (
          <>{say('Changed by you')}{' '}
            <button type="button" className="link" onClick={onReset}>{say('Use {0}', suggested)}
            </button>
          </>
        )}
      </span>
    );
  const fieldStatus = <K extends 'deadline' | 'rate' | 'sumFi' | 'mode' | 'language'>(k: K, show: (v: Draft[K]) => string = String) => base && status(draft[k] === base[k], show(base[k]), () => set(k, base[k]));
  /** The project's own question, with the estimator's term under it. */
  const boxTitle = (s: Suggestion<unknown> | undefined, term: string) =>
    s?.label ? (
      <>
        {s.label} <small>{term}</small>
      </>
    ) : (
      term
    );
  const setCount = (t: FpType, v: number) => setDraft((d) => ({ ...d, counts: { ...d.counts, [t]: v } }));
  const toggleItem = (t: FpType, item: string) =>
    setDraft((d) => {
      const key = `${t}:${item}`;
      const was = d.skipped ?? [];
      const off = was.includes(key);
      return { ...d, skipped: off ? was.filter((x) => x !== key) : [...was, key], counts: { ...d.counts, [t]: Math.max(0, d.counts[t] + (off ? 1 : -1)) } };
    });
  const prefilled = sg && (
    <p>
      {sayx('{0} They are suggestions. Change any of them to your liking, and the estimate follows.', <strong>{say('These boxes are already filled in for {0}.', draft.name.trim() || say('your project'))}</strong>)}</p>
  );

  return (
    <div className="page">
      <div className="page-head">
        <h1>{title}</h1>
        {onReset && (sized || draft.requirements) && (
          <button
            className="btn btn-ghost"
            onClick={() => {
              const before = draft;
              setDraft(emptyDraft(active));
              setDrafted(null);
              setIdea('');
              setStep(START);
              onReset();
              toast(say('Draft cleared'), () => setDraft(before));
            }}
          >{say('Start over')}</button>
        )}
      </div>

      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" className={i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined} disabled={i === CONDITIONS && !sized} onClick={() => setStep(i)}>
              <b>{i + 1}</b> {tr(s)}
            </button>
          </li>
        ))}
      </ol>

      <div className={`wizard ${step === START ? 'wizard-start' : ''}`}>
        <div className="stack">
          {step === START && (
            <Start
              headingRef={heading}
              idea={idea}
              setIdea={setIdea}
              busy={busy}
              error={error}
              canDraft={source === 'model'}
              modelName={model?.name}
              onFile={(file) => void loadFile(file)}
              onDraft={() => void write(idea)}
              onWriteMyself={() => (idea.trim() ? useRequirements(idea) : setStep(REQUIREMENTS))}
              onSample={() => {
                setDrafted(null);
                useRequirements(getLang() === 'ar' ? sampleRequirementsAr : sampleRequirements, say('Library Management System'));
              }}
              onCounts={() => setStep(SIZE)}
            />
          )}

          {step === REQUIREMENTS && (
            <Card>
              <StepHeading ref={heading}>{say('Is this what it should do?')}</StepHeading>
              <p className="muted" style={{ marginTop: 4 }}>{say('The estimate is built from this text. Correct it now: each thing people can do adds to the size.')}</p>
              <div className="stack" style={{ marginTop: 14 }}>
                {error && (
                  <p className="notice" role="alert">
                    {error}
                  </p>
                )}
                {drafted && <Drafted draft={drafted.value} trace={drafted.trace} modelName={model?.name} onRemove={removeAssumed} />}
                <div className="field">
                  <label htmlFor="ne-name">{say('Project name')}</label>
                  <input id="ne-name" className="input" dir="auto" value={draft.name} onChange={(e) => set('name', e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="ne-desc">{say('Requirements')}</label>
                  <div className={busy ? 'analysing' : ''}>
                    <textarea id="ne-desc" className="input" dir={textDir(draft.requirements)} rows={13} value={draft.requirements} readOnly={Boolean(busy)} onChange={(e) => set('requirements', e.target.value)} placeholder={say('Write or paste what the system must do, one requirement per line. Mention the deadline and the language if you know them.')} />
                  </div>
                </div>
                <div className="row">
                  <button className="btn btn-ghost" onClick={() => setStep(START)} disabled={Boolean(busy)}>{say('Back')}</button>
                  <span style={{ flex: 1 }} />
                  {source === 'model' && !drafted && long && draft.requirements.length < 900 && (
                    <button className="btn btn-ai" onClick={() => void write(draft.requirements)} disabled={Boolean(busy)}>
                      {busy === 'draft' ? say('Writing…') : say('Add what is missing')}
                    </button>
                  )}
                  <button className="btn btn-primary" onClick={() => void analyse()} disabled={Boolean(busy) || !long}>
                    {busy === 'size' ? (source === 'model' ? say('{0} is reading…', model!.name) : say('Reading…')) : say('Measure the size')}
                  </button>
                </div>
                <p className="small muted">{source === 'model' ? say('The text is sent to {0}, which suggests the inputs with quotes from it. You check every value.', model!.name) : say('Built-in keyword rules read the text on this device. You check every value.')}</p>
              </div>
            </Card>
          )}

          {step === SIZE && (
            <Card>
              <StepHeading ref={heading}>{say('How big is it?')}</StepHeading>
              {ai?.note && (
                <p className="notice" style={{ marginTop: 10 }}>
                  {ai.note}
                </p>
              )}
              {sg && (
                <div className="explain" style={{ marginTop: 12 }}>
                  <AiLabel>{ai!.source === 'model' ? say('Suggested by {0}', by) : say('Suggested from keywords')}</AiLabel>
                  {prefilled}
                  {sg.clarifyingQuestions.length > 0 && (
                    <>
                      <p style={{ marginTop: 8 }}>{say('Answering these would make the estimate better:')}</p>
                      <ul style={{ margin: '6px 0 0', paddingInlineStart: 20 }}>
                        {sg.clarifyingQuestions.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  <AiTrace source={ai!.source} trace={ai!.trace} quotes={countQuotes(sg)} />
                </div>
              )}
              <div style={{ marginTop: 8 }}>
                {FP_TYPES.map((t) => {
                  const s = sg?.counts[t];
                  return (
                    <div className="count-row" key={t}>
                      <label htmlFor={`count-${t}`}>
                        <strong>{s?.label ?? tr(COUNT_LABELS[t].name)}</strong>
                        <span className="muted small" style={{ display: 'block' }}>
                          {s?.label && `${tr(COUNT_LABELS[t].name)}. `}
                          {tr(COUNT_LABELS[t].hint)}
                        </span>
                      </label>
                      <Stepper id={`count-${t}`} name={s?.label ?? tr(COUNT_LABELS[t].name)} value={draft.counts[t]} onChange={(v) => setCount(t, v)} />
                      {base &&
                        status(draft.counts[t] === base.counts[t] && !skipped.some((x) => x.startsWith(`${t}:`)), String(base.counts[t]), () =>
                          setDraft((d) => ({ ...d, counts: { ...d.counts, [t]: base.counts[t] }, skipped: (d.skipped ?? []).filter((x) => !x.startsWith(`${t}:`)) })),
                        )}
                      {reason(s)}
                      {Boolean(s?.items?.length) && (
                        <ul className="counted" aria-label={say('What was counted. Switch off what you do not need.')}>
                          {s!.items!.map((item) => (
                            <li key={item}>
                              <button type="button" aria-pressed={!skipped.includes(`${t}:${item}`)} onClick={() => toggleItem(t, item)}>
                                {item}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
              <div style={{ marginTop: 16 }}>
                <Slider label={boxTitle(sg?.sumFi, say('Demands on the system (sum of 14 characteristics, ΣFi)'))} value={draft.sumFi} min={0} max={70} onChange={(v) => set('sumFi', v)} display={(v) => say('{0} of 70', v)} />
                <p className="small muted">{say('Higher for speed, security, many sites or heavy traffic. Typical business systems are 30 to 45.')}</p>
                {fieldStatus('sumFi')}
                {reason(sg?.sumFi)}
              </div>
              <div className="row spread" style={{ marginTop: 20 }}>
                <button className="btn btn-ghost" onClick={() => setStep(REQUIREMENTS)}>{say('Back')}</button>
                <button className="btn btn-primary" disabled={!sized} onClick={() => setStep(CONDITIONS)}>{say('Continue')}</button>
              </div>
            </Card>
          )}

          {step === CONDITIONS && (
            <>
              <Card>
                <StepHeading ref={heading}>{say('Who builds it, and by when?')}</StepHeading>
                {sg && (
                  <div className="explain" style={{ marginTop: 12 }}>
                    <AiLabel>{ai!.source === 'model' ? say('Suggested by {0}', by) : say('Suggested from keywords')}</AiLabel>
                    {prefilled}
                  </div>
                )}
                <div className={`grid grid-2 ${sg ? 'asked' : ''}`} style={{ marginTop: 14, gap: 18 }}>
                  <div>
                    <NumberField label={boxTitle(sg?.deadline, say('Client deadline (months)'))} value={draft.deadline} min={0.5} step={0.5} onChange={(v) => set('deadline', v)} />
                    {fieldStatus('deadline')}
                    {reason(sg?.deadline)}
                  </div>
                  <div>
                    <NumberField label={boxTitle(sg && { ...sg.rate, label: say('What does one person cost each month?') }, say('Labour rate ($ per person-month)'))} value={draft.rate} min={1} step={500} onChange={(v) => set('rate', v)} />
                    {fieldStatus('rate', (v) => money(v))}
                    {sg && <p className="reason">{say('From your profile. Use what your own team costs.')}</p>}
                  </div>
                  <div className="field">
                    <label htmlFor="ne-mode">{boxTitle(sg?.mode, say('Project type'))}</label>
                    <select id="ne-mode" className="input" value={draft.mode} onChange={(e) => set('mode', e.target.value as CocomoMode)}>
                      {Object.entries(COCOMO_MODE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {tr(v)}
                        </option>
                      ))}
                    </select>
                    {fieldStatus('mode', (v) => tr(COCOMO_MODE_LABELS[v]))}
                    {reason(sg?.mode)}
                  </div>
                  <div className="field">
                    <label htmlFor="ne-lang">{boxTitle(sg?.language, say('Language'))}</label>
                    <select id="ne-lang" className="input" value={draft.language} onChange={(e) => set('language', e.target.value)}>
                      {Object.entries(LOC_PER_FP).map(([k, v]) => (
                        <option key={k} value={k}>
                          {say('{0} ({1} LOC/FP)', tr(k), v)}</option>
                      ))}
                    </select>
                    {fieldStatus('language')}
                    {sg?.language.value === base?.language ? reason(sg?.language) : sg && <p className="reason">{say('From your profile.')}</p>}
                  </div>
                  {DRIVER_IDS.map((id) => {
                    const d = COST_DRIVERS.find((x) => x.id === id)!;
                    const fromProfile = (id === 'ACAP' || id === 'PCAP') && !sg?.drivers[id]?.evidence;
                    return (
                      <div className="field" key={id}>
                        <label htmlFor={`ne-${id}`}>
                          {boxTitle(sg?.drivers[id], `${tr(d.name)} (${id})`)}
                        </label>
                        <select id={`ne-${id}`} className="input" value={draft.drivers[id]} onChange={(e) => set('drivers', { ...draft.drivers, [id]: e.target.value as Rating })}>
                          {Object.entries(d.multipliers).map(([r, m]) => (
                            <option key={r} value={r}>
                              {`${tr(RATING_LABELS[r as Rating])} ${ltr(`(× ${m})`)}`}
                            </option>
                          ))}
                        </select>
                        {base && status(draft.drivers[id] === base.drivers[id], tr(RATING_LABELS[base.drivers[id]]).toLowerCase(), () => set('drivers', { ...draft.drivers, [id]: base.drivers[id] }))}
                        {sg && (fromProfile ? <p className="reason">{say('From the team experience in your profile.')}</p> : reason(sg.drivers[id]))}
                      </div>
                    );
                  })}
                </div>
              </Card>
              <Card>
                <h2>{say('What could go wrong?')}</h2>
                <p className="muted small" style={{ marginTop: 4 }}>{say('Risks widen the budget range. Probability times cost gives each one its weight.')}</p>
                <RiskRows risks={draft.risks} suggested={sg?.risks} onChange={(r) => set('risks', r)} />
              </Card>
              <Card>
                <div className="field">
                  <label htmlFor="ne-name-final">{say('Project name')}</label>
                  <input id="ne-name-final" className="input" dir="auto" value={draft.name} onChange={(e) => set('name', e.target.value)} />
                  {!draft.name.trim() && <p className="small muted">{say('Give it a name to finish.')}</p>}
                </div>
                <div className="row spread" style={{ marginTop: 18 }}>
                  <button className="btn btn-ghost" onClick={() => setStep(SIZE)}>{say('Back')}</button>
                  <button className="btn btn-primary" disabled={!draft.name.trim() || !estimate} onClick={() => onSubmit(draft)}>
                    {submitLabel}
                  </button>
                </div>
              </Card>
            </>
          )}
        </div>

        {step !== START && <aside aria-label={say('Live estimate')}>{estimate ? <LiveEstimate estimate={estimate} deadline={draft.deadline} /> : <Waiting />}</aside>}
      </div>
    </div>
  );
}

/** Two ways in: a document that exists, or an idea that still has to become requirements. */
function Start(props: {
  headingRef: React.Ref<HTMLHeadingElement>;
  idea: string;
  setIdea: (v: string) => void;
  busy: false | 'file' | 'draft' | 'size';
  error: string;
  canDraft: boolean;
  modelName?: string;
  onFile: (f: File) => void;
  onDraft: () => void;
  onWriteMyself: () => void;
  onSample: () => void;
  onCounts: () => void;
}) {
  const { busy, idea, canDraft } = props;
  const [dropping, setDropping] = useState(false);
  return (
    <>
      <StepHeading ref={props.headingRef}>{say('What do you have so far?')}</StepHeading>
      {props.error && (
        <p className="notice" role="alert">
          {props.error}
        </p>
      )}
      <div className="start">
        <section className="card" aria-labelledby="start-doc">
          <h3 id="start-doc">{say('A requirements document')}</h3>
          <p className="muted">{say('An FRS, SRS, brief or user stories. The text is read here, and you check it before anything is estimated.')}</p>
          <label
            className={`dropzone ${dropping ? 'over' : ''} ${busy === 'file' ? 'analysing' : ''}`}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes('Files')) return;
              e.preventDefault();
              setDropping(true);
            }}
            onDragLeave={() => setDropping(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDropping(false);
              const f = e.dataTransfer.files[0];
              if (f && !busy) props.onFile(f);
            }}
          >
            <Icon name="report" />
            <strong>{busy === 'file' ? say('Reading the document…') : say('Drop it here, or choose a file')}</strong>
            <span className="small muted">{say('PDF, Word or text')}</span>
            <input
              type="file"
              accept={DOCUMENT_TYPES}
              className="sr-only"
              disabled={Boolean(busy)}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) props.onFile(f);
              }}
            />
          </label>
          <div className="row">
            <button className="btn btn-ghost btn-sm" onClick={props.onSample} disabled={Boolean(busy)}>{say('Try a sample document')}</button>
          </div>
        </section>
        <section className="card" aria-labelledby="start-idea">
          <h3 id="start-idea">{say('Just an idea')}</h3>
          <p className="muted">{canDraft ? say('Say it in a sentence or two. {0} writes the requirements, and marks what it assumed.', props.modelName) : say('Write what it should do. Turning an idea into full requirements needs an AI key on the server.')}</p>
          <div className={busy === 'draft' ? 'analysing' : ''}>
            <textarea className="input" dir={textDir(idea)} rows={5} aria-labelledby="start-idea" value={idea} readOnly={Boolean(busy)} onChange={(e) => props.setIdea(e.target.value)} placeholder={say('Neighbours lend and borrow tools. They reserve one, pick it up and rate each other. We want it in 5 months.')} />
          </div>
          <div className="row">
            {canDraft && (
              <button className="btn btn-primary" onClick={props.onDraft} disabled={Boolean(busy) || idea.trim().length < 10}>
                {busy === 'draft' ? say('Writing the requirements…') : say('Write the requirements')}
              </button>
            )}
            <button className={`btn ${canDraft ? 'btn-ghost' : 'btn-primary'}`} onClick={props.onWriteMyself} disabled={Boolean(busy)}>{say('I will write them')}</button>
          </div>
        </section>
      </div>
      <p className="muted">{say('Already counted the function points?')}{' '}
        <button className="link" onClick={props.onCounts}>{say('Enter the counts')}</button>
      </p>
    </>
  );
}

/** What the model added to the idea, so a person can take it out again. */
function Drafted({ draft, trace, modelName, onRemove }: { draft: RequirementsDraft; trace: Trace; modelName?: string; onRemove: (text: string) => void }) {
  const assumed = draft.requirements.filter((x) => x.assumed);
  return (
    <div className="explain" style={{ margin: 0 }}>
      <AiLabel>{say('Written by {0}', modelName ?? say('AI'))}</AiLabel>
      <p>{assumed.length ? say('{0} of these {1} requirements were not in your text. Remove the ones you do not need.', assumed.length, draft.requirements.length) : say('Every requirement comes from your text.')}</p>
      {assumed.length > 0 && (
        <ul className="assumed">
          {assumed.map((x) => (
            <li key={x.text}>
              <span>{x.text}</span>
              <button className="btn btn-ghost btn-icon" aria-label={say('Remove: {0}', x.text)} onClick={() => onRemove(x.text)}>
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {draft.questions.length > 0 && (
        <>
          <p style={{ marginTop: 8 }}>{say('Worth asking the client:')}</p>
          <ul style={{ margin: '4px 0 0', paddingInlineStart: 20 }}>
            {draft.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </>
      )}
      <p className="small muted" style={{ marginTop: 8 }}>
        {say('{0}, {1} tokens read and {2} written.', trace.model, num(trace.inputTokens, 0), num(trace.outputTokens, 0))}</p>
    </div>
  );
}

const countQuotes = (s: SizingSuggestion) => [...Object.values(s.counts), s.sumFi, s.mode, s.language, s.deadline, ...Object.values(s.drivers), ...(s.risks ?? [])].filter((x) => x.evidence).length;

function StepHeading({ children, ref }: { children: ReactNode; ref: React.Ref<HTMLHeadingElement> }) {
  return (
    <h2 ref={ref} tabIndex={-1} style={{ fontSize: '1.35rem', outline: 'none' }}>
      {children}
    </h2>
  );
}

function Waiting() {
  return (
    <div className="card">
      <h2>{say('Live estimate')}</h2>
      <p className="muted" style={{ marginTop: 6 }}>{say('The forecast appears here as soon as the project has a size.')}</p>
    </div>
  );
}

function LiveEstimate({ estimate: e, deadline }: { estimate: ProjectEstimate; deadline: number }) {
  const [p50, p80, effort, duration, team] = useTween([e.simulation.p50, e.simulation.p80, e.final.value.effort, e.duration, e.team], 500);
  return (
    <div className="card">
      <div className="row spread">
        <h2>{say('Live estimate')}</h2>
        <StatusBadge tone={feasibilityTone(e.feasibility)}>{tr(e.feasibility)}</StatusBadge>
      </div>
      <div className="kpi" style={{ margin: '12px 0 4px' }}>
        <div className="label">{say('Most likely cost')}</div>
        <div className="value num">{money(p50)}</div>
      </div>
      <ForecastFan simulation={e.simulation} duration={e.duration} deadline={deadline} height={200} />
      <div className="facts" style={{ marginTop: 8 }}>
        <Fact k={say('80% sure under')} v={money(p80)} />
        <Fact k={say('Effort')} v={say('{0} person-months', num(effort))} />
        <Fact k={say('Duration')} v={say('{0} months', num(duration))} />
        <Fact k={say('Team')} v={people(team)} />
        <Fact k={say('Function points')} v={num(e.fp.value.fp, 0)} />
        <Fact k={say('Methods agree')} v={pct(e.final.value.agreement)} />
      </div>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <span className="muted">{k}</span>
      <strong className="num">{v}</strong>
    </div>
  );
}

function Stepper({ id, name, value, onChange }: { id: string; name: string; value: number; onChange: (v: number) => void }) {
  const clean = (v: number) => onChange(Math.min(5000, Math.max(0, Math.round(v) || 0)));
  return (
    <div className="stepper">
      <button type="button" aria-label={say('Fewer: {0}', name)} onClick={() => clean(value - 1)}>
        −
      </button>
      <input id={id} className="num" type="number" min={0} value={value} onChange={(e) => clean(Number(e.target.value))} />
      <button type="button" aria-label={say('More: {0}', name)} onClick={() => clean(value + 1)}>
        +
      </button>
    </div>
  );
}
