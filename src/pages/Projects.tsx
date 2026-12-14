import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { mockSuggestSizing } from '../ai/mockProvider';
import { computeProject, type ProjectEstimate, type ProjectStatus } from '../engine';
import { applySuggestion, draftToProject, emptyDraft, saveDraft } from '../data/draft';
import { useProfiles } from '../data/profiles';
import { addProject, duplicateProject, hiddenSampleCount, parseProjectFile, removeProject, restoreSamples, useProjects, type StoredProject } from '../data/store';
import { downloadProject } from '../data/download';
import { getCache, getTracking, useTrackingVersion, withLiveProgress } from '../github/tracking';
import { navigate, projectPath, titleTransition } from '../router';
import { Menu, MenuItem, Segmented, StatusBadge } from '../components/ui';
import { Icon } from '../components/icons';
import { MiniTimeline } from '../components/charts/MiniTimeline';
import { ForecastFan } from '../components/charts/ForecastFan';
import { money, num, people } from '../components/format';
import { TrackingChip } from '../components/github';
import { toast } from '../components/uiState';
import { verdict } from '../components/verdict';

const FILTERS: { id: 'All' | ProjectStatus; label: string }[] = [
  { id: 'All', label: 'All' },
  { id: 'Draft', label: 'Draft' },
  { id: 'In review', label: 'In review' },
  { id: 'Final', label: 'Final' },
];
const SORTS = { recent: 'Recent first', attention: 'Needs attention first', cost: 'Highest cost first', name: 'Name' } as const;
const TONE_ORDER = ['bad', 'warn', 'neutral', 'good'];

export function Projects() {
  const projects = useProjects();
  const trackingVersion = useTrackingVersion();
  const { active } = useProfiles();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('All');
  const [mine, setMine] = useState(false);
  const [sort, setSort] = useState<keyof typeof SORTS>('recent');
  const [query, setQuery] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const computed = useMemo(
    () =>
      projects.map((p) => {
        const e = computeProject(p);
        const live = withLiveProgress(p, e);
        const le = live === p ? e : computeProject(live);
        return { p, e: le, v: verdict(live, le) };
      }),
    // trackingVersion: repository data lives outside the projects list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projects, trackingVersion],
  );
  const shown = computed.filter(({ p }) => (filter === 'All' || p.status === filter) && (!mine || p.ownerId === active.id) && `${p.name} ${p.description}`.toLowerCase().includes(query.trim().toLowerCase()));
  if (sort === 'attention') shown.sort((a, b) => TONE_ORDER.indexOf(a.v.tone) - TONE_ORDER.indexOf(b.v.tone));
  if (sort === 'cost') shown.sort((a, b) => b.e.simulation.p50 - a.e.simulation.p50);
  if (sort === 'name') shown.sort((a, b) => a.p.name.localeCompare(b.p.name));

  const totalP50 = computed.reduce((a, x) => a + x.e.simulation.p50, 0);
  const troubled = computed.filter((x) => x.v.tone === 'bad' || x.v.tone === 'warn').length;

  async function importFile(f: File) {
    try {
      const p = parseProjectFile(await f.text());
      addProject({ ...p, ownerId: active.id });
      toast(`Imported ${p.name}`);
      navigate(`/project/${encodeURIComponent(p.id)}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'This file could not be read.');
    }
  }

  return (
    <div className="page">
      <Hero />
      <div className="page-head" style={{ marginTop: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontStretch: '112%' }}>Projects</h2>
          <p className="muted">
            {computed.length === 0
              ? 'Nothing here yet.'
              : `${computed.length} ${computed.length === 1 ? 'project' : 'projects'} worth ${money(totalP50, true)} at the most likely cost. ${troubled === 0 ? 'None need attention.' : `${troubled} ${troubled === 1 ? 'needs' : 'need'} attention.`}`}
          </p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => file.current?.click()}>
            <Icon name="upload" /> Import
          </button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importFile(f);
            }}
          />
          <a className="btn btn-primary" href="#/new">
            <Icon name="plus" /> New estimate
          </a>
        </div>
      </div>

      {computed.length > 0 && (
        <div className="row">
          <Segmented label="Filter by status" options={FILTERS} value={filter} onChange={setFilter} />
          {active.id !== 'guest' && (
            <label className="row small" style={{ gap: 8 }}>
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only mine
            </label>
          )}
          <input className="input" type="search" aria-label="Search projects" placeholder="Search projects" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 200, marginLeft: 'auto' }} />
          <select className="input" aria-label="Sort projects" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} style={{ width: 'auto' }}>
            {Object.entries(SORTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      )}

      {shown.length > 0 ? (
        <div className="project-list">
          {shown.map((x) => (
            <ProjectCard key={x.p.id} {...x} ownerId={active.id} />
          ))}
        </div>
      ) : (
        <div className="card empty">
          <h2>{computed.length ? 'No projects match' : 'Start with your first estimate'}</h2>
          <p>{computed.length ? 'Change the filter or the search words.' : 'Describe what you are building, or bring back the sample projects to look around.'}</p>
          <div className="row">
            {computed.length ? (
              <button
                className="btn"
                onClick={() => {
                  setFilter('All');
                  setMine(false);
                  setQuery('');
                }}
              >
                Show all projects
              </button>
            ) : (
              <a className="btn btn-primary" href="#/new">
                New estimate
              </a>
            )}
            {computed.length === 0 && hiddenSampleCount() > 0 && (
              <button className="btn" onClick={restoreSamples}>
                Restore sample projects
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const EXAMPLE = `Members register and book fitness classes online.
They pay by card and can cancel a booking.
Trainers view their schedule on a phone.
The system emails reminders and a monthly attendance report.
We need it in 5 months.`;

/** Describe a system and watch the range of outcomes open up as you type. */
function Hero() {
  const { active } = useProfiles();
  const [text, setText] = useState(EXAMPLE);
  const deferred = useDeferredValue(text);
  const project = useMemo(() => {
    if (deferred.trim().length < 10) return null;
    const p = draftToProject(applySuggestion({ ...emptyDraft(active), requirements: deferred }, mockSuggestSizing(deferred), active));
    return p && { p, e: computeProject(p) };
  }, [deferred, active]);

  return (
    <section className="hero" aria-labelledby="hero-title">
      <h1 id="hero-title">Know what it will take before you start</h1>
      <div className="hero-form">
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="quick">What are you building?</label>
          <textarea id="quick" className="input" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => text === EXAMPLE && e.target.select()} placeholder="One requirement per line works best." />
        </div>
        <div className="row">
          <button
            className="btn btn-primary"
            disabled={text.trim().length < 10}
            onClick={() => {
              saveDraft({ ...emptyDraft(active), requirements: text });
              navigate('/new');
            }}
          >
            Build this estimate
          </button>
          <a className="small" href="#/new">
            Upload a document instead
          </a>
        </div>
      </div>
      <div className="hero-result">
        {project ? (
          <>
            <p className="hero-line">
              About <strong className="num">{num(project.e.duration)} months</strong> with <strong className="num">{people(project.e.team)}</strong>, most likely <strong className="num">{money(project.e.simulation.p50, true)}</strong>
            </p>
            <ForecastFan simulation={project.e.simulation} duration={project.e.duration} deadline={project.p.deadline} height={230} />
          </>
        ) : (
          <p className="muted">Write at least a sentence to see a forecast.</p>
        )}
      </div>
    </section>
  );
}

function ProjectCard({ p, e, v, ownerId }: { p: StoredProject; e: ProjectEstimate; v: ReturnType<typeof verdict>; ownerId: string }) {
  return (
    <article className="card project-card">
      <div className="row spread" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={titleTransition(p.id)}>
            <a href={projectPath(p.id)}>{p.name}</a>
          </h3>
          <p className="muted small">{p.status}</p>
        </div>
        <Menu label={`Actions for ${p.name}`} trigger={<Icon name="more" />}>
          <MenuItem icon="edit" onClick={() => navigate(`/project/${encodeURIComponent(p.id)}/edit`)}>
            Edit estimate
          </MenuItem>
          <MenuItem icon="copy" onClick={() => duplicateProject(p.id, ownerId) && toast(`Copied ${p.name}`)}>
            Duplicate
          </MenuItem>
          <MenuItem icon="download" onClick={() => downloadProject(p)}>
            Download
          </MenuItem>
          <hr />
          <MenuItem icon="trash" danger onClick={() => toast(`Deleted ${p.name}`, removeProject(p.id))}>
            Delete
          </MenuItem>
        </Menu>
      </div>
      <div className="row spread" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="price num">{money(e.simulation.p50, true)}</div>
          <div className="muted small num">80% sure under {money(e.simulation.p80, true)}</div>
        </div>
        <StatusBadge tone={v.tone}>{v.badge}</StatusBadge>
      </div>
      <MiniTimeline model={e.timeline} />
      {getTracking(p.id).source === 'github' && (
        <div>
          <TrackingChip config={getTracking(p.id)} cache={getCache(p.id)} />
        </div>
      )}
    </article>
  );
}
