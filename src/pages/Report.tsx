import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { computeProject, hashSeed } from '../engine';
import { projectFacts } from '../ai/facts';
import { statusUpdate } from '../ai/localAssistant';
import { useAiSource, writeSummary } from '../ai/client';
import { recordWorkHistory } from '../data/history';
import { profileName, useProfiles } from '../data/profiles';
import { useProjects, type StoredProject } from '../data/store';
import { getCache, getTracking, githubView, useTrackingVersion, withLiveProgress } from '../github/tracking';
import { navigate, projectPath, withTransition } from '../router';
import { AiLabel, Segmented } from '../components/ui';
import { Icon } from '../components/icons';
import { toast } from '../components/uiState';
import { Contents, Cover, reportBlocks, type Block, type ReportData } from '../report/blocks';
import { NO_DETAILS, PRESETS, SECTIONS, loadReport, longDate, paginate, saveReport, type ReportDetails, type SectionId } from '../report/report';
import '../report/report.css';
import { getLang, list, say, stripMarks, tr } from '../i18n';

/** A4 at 96 pixels per inch. ROOM is the height left between the header and the footer. */
const SHEET = { width: 794, height: 1123 };
const ROOM = 966;

/** Choose a project and what to show, and save the result as a PDF. */
export function Report({ id }: { id?: string }) {
  const projects = useProjects();
  const project = id ? projects.find((p) => p.id === id) : projects[0];
  if (!project)
    return (
      <div className="page">
        <div className="card empty">
          <h2>{id ? say('Project not found') : say('No projects to report on')}</h2>
          <div className="row">
            <a className="btn" href={id ? '#/projects' : '#/new'}>
              {id ? say('Back to projects') : say('Estimate a project')}
            </a>
          </div>
        </div>
      </div>
    );
  return <Builder key={project.id} stored={project} projects={projects} />;
}

function Builder({ stored, projects }: { stored: StoredProject; projects: StoredProject[] }) {
  const version = useTrackingVersion();
  const { active } = useProfiles();
  const { source, model } = useAiSource();
  const [saved, setSaved] = useState(loadReport);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [date] = useState(() => new Date());
  const { sections } = saved;

  const data = useMemo(() => {
    const planned = computeProject(stored);
    const project = withLiveProgress(stored, planned);
    const tracking = getTracking(stored.id);
    return {
      project,
      estimate: project === stored ? planned : computeProject(project),
      github: githubView(stored, planned, tracking, getCache(stored.id)),
      repoStart: tracking.source === 'github' ? tracking.startDate.slice(0, 10) : '',
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored, version]);
  const details: ReportDetails = { ...NO_DETAILS, start: data.repoStart, ...saved.projects[stored.id] };
  const basis = useMemo(() => hashSeed(projectFacts(data.project)), [data.project]);
  const stale = Boolean(details.summary) && details.basis !== basis;

  const save = (next: typeof saved) => {
    setSaved(next);
    saveReport(next);
  };
  const setSections = (ids: SectionId[]) => save({ ...saved, sections: SECTIONS.map((s) => s.id).filter((x) => ids.includes(x)) });
  /** Starts from what is saved, so an answer that arrives late does not undo newer typing. */
  const edit = (patch: Partial<ReportDetails>) => {
    const now = loadReport();
    const base = { ...saved, projects: { ...saved.projects, ...now.projects } };
    save({ ...base, sections: now.sections.length || saved.sections.length === 0 ? now.sections : saved.sections, projects: { ...base.projects, [stored.id]: { ...details, ...now.projects[stored.id], ...patch } } });
  };

  async function write() {
    setBusy(true);
    setProblem('');
    try {
      const { value, trace } = await writeSummary(data.project);
      edit({ summary: value.paragraphs.join('\n\n'), basis, model: trace.model });
      if (value.unsupported.length) setProblem(say('Check these figures. They are not among the project\'s results: {0}.', value.unsupported.join(', ')));
    } catch (e) {
      setProblem(e instanceof Error ? tr(e.message) : say('The AI could not be reached.'));
    } finally {
      setBusy(false);
    }
  }

  function restore() {
    const { summary, basis: was, model: by } = details;
    setProblem('');
    edit({ summary: '', basis: undefined, model: undefined });
    toast(say('Standard text restored'), () => edit({ summary, basis: was, model: by }));
  }

  const report: ReportData = useMemo(
    () => ({ project: data.project, estimate: data.estimate, github: data.github, details, author: { name: profileName(active), role: tr(active.role) }, date, sections }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, saved, active, date, sections, getLang()],
  );

  // Browsers name the PDF after the page title.
  const file = stripMarks(say('{0} report {1}', stored.name.replace(/[\\/:*?"<>|]+/g, ' ').trim(), date.toISOString().slice(0, 10)));
  useEffect(() => {
    let title = '';
    const before = () => {
      title = document.title;
      document.title = file;
    };
    const after = () => {
      document.title = title;
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, [file]);

  return (
    <div className="page report">
      <header className="report-bar no-print">
        <h1>
          <label htmlFor="rp-project">{say('Report')}</label>
        </h1>
        <select id="rp-project" value={stored.id} onChange={(e) => navigate(projectPath(e.target.value, 'report').slice(1))}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="btn" onClick={() => setEditing('details')}>
          <Icon name="edit" /> <span className="wide">{say('Edit')}</span>
        </button>
        <button
          className="btn btn-primary"
          disabled={sections.length === 0}
          onClick={() => {
            recordWorkHistory({
              projectId: stored.id,
              projectName: stored.name,
              action: 'exported_report',
              summary: `Exported PDF report (${sections.length} sections)`,
              snapshot: {
                p50: Math.round(data.estimate.simulation.p50),
                p80: Math.round(data.estimate.simulation.p80),
                duration: Number(data.estimate.duration.toFixed(1)),
                status: stored.status,
              },
            });
            window.print();
          }}
        >
          <Icon name="download" />{' '}
          <span>
            <span className="wide">{say('Save as')}{' '}</span>PDF</span>
        </button>
      </header>
      <Workspace report={report} setSections={setSections} onEdit={setEditing}>
        {stale && sections.includes('summary') && (
          <div className="notice report-notice no-print" role="status">
            <span>{say('The project changed after the summary was written, so its figures may be out of date.')}</span>
            <button className="btn btn-sm" onClick={() => setEditing('summary')}>{say('Review it')}</button>
          </div>
        )}
      </Workspace>
      {editing && (
        <Drawer focus={editing} onClose={() => setEditing(null)}>
          <div className="field">
            <label htmlFor="rp-summary">{say('Summary')}</label>
            {details.summary && details.model && <AiLabel>{say('Written by {0}', details.model)}</AiLabel>}
            <div className={busy ? 'analysing' : ''}>
              <textarea
                id="rp-summary"
                dir="auto"
                className="input"
                rows={8}
                maxLength={2400}
                readOnly={busy}
                value={details.summary || statusUpdate(data.project).split('\n\n').slice(1).join('\n\n')}
                onChange={(e) => edit({ summary: e.target.value, basis })}
              />
            </div>
            {!sections.includes('summary') && <p className="small muted">{say('The summary is not in this report. Switch it on in the outline.')}</p>}
            {stale && (
              <p className="notice" role="status">{say('The project changed after this was written, so its figures may be out of date.')}</p>
            )}
            {problem && (
              <p className="notice" role="alert">
                {problem}
              </p>
            )}
            <div className="row" style={{ gap: 8 }}>
              {source === 'model' && (
                <button className="btn btn-ai btn-sm" disabled={busy} onClick={() => void write()}>
                  {busy ? say('Writing…') : details.summary ? say('Write again with {0}', model!.name) : say('Write with {0}', model!.name)}
                </button>
              )}
              {details.summary && !busy && (
                <button className="btn btn-ghost btn-sm" onClick={restore}>{say('Use the standard text')}</button>
              )}
            </div>
          </div>
          <div className="report-pair">
            <div className="field">
              <label htmlFor="rp-for">{say('Prepared for')}</label>
              <input id="rp-for" className="input" dir="auto" maxLength={80} value={details.preparedFor} placeholder={say('Name or team')} onChange={(e) => edit({ preparedFor: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="rp-start">{say('Project start')}</label>
              <input id="rp-start" className="input" type="date" value={details.start} onChange={(e) => edit({ start: e.target.value })} />
            </div>
            <p className="small muted">{say('With a start date, the report shows calendar dates.')}</p>
          </div>
          <div className="field">
            <span className="label">{say('Prepared by')}</span>
            <p>
              {list([profileName(active), tr(active.role)].filter(Boolean))}{' '}
              <a className="small" href="#/profile">
                {active.id === 'guest' ? say('Add your name') : say('Change')}
              </a>
            </p>
          </div>
        </Drawer>
      )}
    </div>
  );
}

type Editing = 'summary' | 'details';

/** Opens on the left, over the outline, so the paper stays in view and changes while you type. */
function Drawer({ focus, onClose, children }: { focus: Editing; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    document.getElementById(focus === 'summary' ? 'rp-summary' : 'rp-for')?.focus();
    document.querySelector(`.report-desk [data-start='${focus === 'summary' ? 'summary' : 'cover'}']`)?.scrollIntoView({ block: 'start' });
  }, [focus]);
  return (
    <dialog ref={ref} className="report-drawer no-print" aria-labelledby="rp-drawer" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div>
        <header>
          <h2 id="rp-drawer">{say('Edit the report')}</h2>
          <button className="btn btn-primary btn-sm" onClick={() => ref.current?.close()}>{say('Done')}</button>
        </header>
        {children}
        <p className="small muted">{say('Changes are saved as you type.')}</p>
      </div>
    </dialog>
  );
}

type View = 'read' | 'all';
const GAP = 22;
const stillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The outline beside the pages. The outline switches sections on and off, and leads to them. */
function Workspace({ report, setSections, onEdit, children }: { report: ReportData; setSections: (ids: SectionId[]) => void; onEdit: (what: Editing) => void; children: ReactNode }) {
  const { sections, project, author, date } = report;
  const blocks: Block[] = useMemo(() => {
    const list = reportBlocks(report);
    // The page numbers are filled in on the page; here the contents only need their height.
    if (sections.includes('contents') && list.length) list.unshift({ key: 'contents', section: 'contents', gap: 0, node: <Contents sections={sections} pageOf={() => 0} /> });
    return list;
  }, [report, sections, getLang()]);

  const measure = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const read = () => {
    const next: Record<string, number> = {};
    for (const el of (measure.current?.children ?? []) as Iterable<HTMLElement>) next[el.dataset.key!] = el.offsetHeight + 1;
    setHeights((was) => (Object.keys(next).length === Object.keys(was).length && Object.entries(next).every(([k, v]) => was[k] === v) ? was : next));
  };
  useLayoutEffect(read);
  // Fonts and charts can settle after the first drawing.
  useEffect(() => {
    const o = new ResizeObserver(read);
    if (measure.current) o.observe(measure.current);
    return () => o.disconnect();
  }, []);

  const pages = paginate(
    blocks.map((b) => heights[b.key] ?? 0),
    blocks.map((b) => b.gap),
    ROOM,
  );
  const offset = sections.includes('cover') ? 1 : 0;
  const total = pages.length + offset;
  const pageOf = (id: SectionId) => {
    if (id === 'cover') return offset || undefined;
    const at = pages.findIndex((page) => page.some((i) => blocks[i].section === id));
    return at < 0 ? undefined : at + 1 + offset;
  };
  /** The first piece of a section, where its link leads. */
  const startOf = (i: number) => (blocks[i].section !== blocks[i - 1]?.section ? blocks[i].section : undefined);

  const desk = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(SHEET.width);
  const [view, setView] = useState<View>('read');
  useLayoutEffect(() => {
    const el = desk.current;
    if (!el) return;
    const fit = () => setWidth(el.clientWidth);
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const columns = Math.max(2, Math.floor((width + GAP) / (210 + GAP)));
  const scale = view === 'read' ? Math.min(1, width / SHEET.width) : (width - GAP * (columns - 1)) / columns / SHEET.width;
  const frame = { width: SHEET.width * scale, height: SHEET.height * scale };
  const paper = { scale: String(scale), '--zoom': 1 / scale } as CSSProperties;

  /** Pages slide between the two views instead of jumping. Only the ones a person can see are named. */
  const change = (next: View, then?: () => void) => {
    const frames = [...(desk.current?.querySelectorAll<HTMLElement>('.sheet-frame') ?? [])].slice(0, 12);
    frames.forEach((f, i) => (f.style.viewTransitionName = `sheet-${i}`));
    withTransition(() => {
      setView(next);
      then?.();
    });
    setTimeout(() => frames.forEach((f) => (f.style.viewTransitionName = '')), 700);
  };

  // A place to go once the pages have been laid out again.
  const [target, setTarget] = useState<{ selector: string; smooth: boolean } | null>(null);
  useEffect(() => {
    if (!target) return;
    const f = requestAnimationFrame(() => {
      desk.current?.querySelector(target.selector)?.scrollIntoView({ behavior: target.smooth && !stillness() ? 'smooth' : 'auto', block: 'start' });
      setTarget(null);
    });
    return () => cancelAnimationFrame(f);
  }, [target, view, pages.length]);
  const go = (selector: string) => {
    const reading = view === 'read';
    if (!reading) change('read', () => setTarget({ selector, smooth: false }));
    else setTarget({ selector, smooth: true });
  };
  const goTo = (id: SectionId) => go(`[data-start='${id}']`);

  // Mark the section being read.
  const [here, setHere] = useState<SectionId | null>(null);
  useEffect(() => {
    let queued = 0;
    const look = () => {
      queued = 0;
      const starts = [...(desk.current?.querySelectorAll<HTMLElement>('[data-start]') ?? [])];
      const line = window.innerHeight * 0.38;
      const passed = starts.filter((el) => el.getBoundingClientRect().top <= line);
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const el = atEnd && window.scrollY > 0 ? starts.at(-1) : (passed.at(-1) ?? starts[0]);
      setHere((el?.dataset.start as SectionId | undefined) ?? null);
    };
    const queue = () => {
      queued ||= requestAnimationFrame(look);
    };
    queue();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(queued);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, [sections, view, heights]);

  const toggle = (id: SectionId, on: boolean) => {
    setSections(on ? [...sections, id] : sections.filter((x) => x !== id));
    if (on && view === 'read') setTarget({ selector: `[data-start='${id}']`, smooth: true });
  };
  const preset = Object.entries(PRESETS).find(([, p]) => p.sections.join() === sections.join())?.[0] ?? 'custom';
  const open = (page: number) =>
    view === 'all' && (
      <button className="sheet-open no-print" onClick={() => go(`.sheet-frame[data-page='${page}']`)}>
        <span>{say('Page {0}', page)}</span>
      </button>
    );

  return (
    <div className="report-layout">
      <aside className="report-outline no-print" aria-label={say('Outline')}>
        <Segmented
          label={say('Report length')}
          value={preset}
          onChange={(k) => setSections(PRESETS[k as keyof typeof PRESETS].sections)}
          options={Object.entries(PRESETS).map(([id, p]) => ({ id, label: p.label }))}
        />
        <ul>
          {SECTIONS.map((s) => {
            const on = sections.includes(s.id);
            return (
              <li key={s.id} className={on ? 'on' : ''} title={tr(s.hint)}>
                <input type="checkbox" aria-label={say('Include {0}', tr(s.label))} checked={on} onChange={(e) => toggle(s.id, e.target.checked)} />
                <button aria-current={on && view === 'read' && here === s.id ? 'location' : undefined} aria-label={on ? say('Go to {0}, page {1}', tr(s.label), pageOf(s.id)) : say('Add {0}', tr(s.label))} onClick={() => (on ? goTo(s.id) : toggle(s.id, true))}>
                  <span>{tr(s.label)}</span>
                  <span className="num">{on ? pageOf(s.id) : say('Add')}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <Segmented
          label={say('View')}
          value={view}
          onChange={(v) => v !== view && change(v)}
          options={[
            { id: 'read', label: say('Read') },
            { id: 'all', label: total > 1 ? say('All {0} pages', total) : say('All pages') },
          ]}
        />
      </aside>
      <div>
        {children}
        {total === 0 && (
          <div className="card empty no-print">
            <h2>{say('The report is empty')}</h2>
            <p className="muted">{say('Add a section, or start with the usual ones.')}</p>
            <div className="row">
              <button className="btn btn-primary" onClick={() => setSections(PRESETS.manager.sections)}>{say('Use the manager report')}</button>
            </div>
          </div>
        )}
        <div className="r-measure" aria-hidden="true">
          <div className="r-body" ref={measure}>
            {blocks.map((b) => (
              <div key={b.key} data-key={b.key} style={{ display: 'flow-root' }}>
                {b.node}
              </div>
            ))}
          </div>
        </div>
        <div ref={desk} className={`report-desk ${view}`}>
          {offset > 0 && (
            <div className="sheet-frame" style={frame} data-page={1}>
              <article className="sheet" style={paper} aria-label={say('Cover')} data-start="cover" inert={view === 'all'}>
                <Cover {...report} />
                <button className="btn btn-sm sheet-edit on-cover no-print" onClick={() => onEdit('details')}>
                  <Icon name="edit" />{' '}{say('Edit details')}</button>
              </article>
              {open(1)}
            </div>
          )}
          {pages.map((page, n) => (
            <div className="sheet-frame" style={frame} key={n} data-page={n + 1 + offset}>
              <article className="sheet" style={paper} aria-label={say('Page {0}', n + 1 + offset)} inert={view === 'all'}>
                <header>
                  <b>{project.name}</b>
                  <span>{say('Project report, {0}', longDate(date))}</span>
                </header>
                <div className="r-body">
                  {page.map((i, at) => (
                    <div key={blocks[i].key} data-start={startOf(i)} style={{ display: 'flow-root', position: 'relative', marginTop: at ? blocks[i].gap : 0 }}>
                      {blocks[i].key === 'contents' ? <Contents sections={sections} pageOf={pageOf} /> : blocks[i].node}
                      {blocks[i].key === 'summary-start' && (
                        <button className="btn btn-sm sheet-edit no-print" onClick={() => onEdit('summary')}>
                          <Icon name="edit" />{' '}{say('Edit summary')}</button>
                      )}
                    </div>
                  ))}
                </div>
                <footer>
                  <span>
                    {list([author.name, author.role].filter(Boolean))}
                  </span>
                  <span className="num">{say('Page {0} of {1}', n + 1 + offset, total)}
                  </span>
                </footer>
              </article>
              {open(n + 1 + offset)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
