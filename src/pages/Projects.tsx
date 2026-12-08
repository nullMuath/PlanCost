import { useMemo, useState } from 'react';
import { computeProject, type ProjectInput, type ProjectStatus } from '../engine';
import { useProjects } from '../data/store';
import { KpiCard, StatusBadge, feasibilityTone } from '../components/ui';
import { MiniTimeline } from '../components/charts/MiniTimeline';
import { money, num } from '../components/format';
import { TrackingChip } from '../components/github';
import { getCache, getTracking, githubView, useTrackingVersion } from '../github/tracking';

const FILTERS: ('All' | ProjectStatus)[] = ['All', 'Draft', 'In review', 'Final'];

export function Projects() {
  const projects = useProjects();
  useTrackingVersion();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const computed = useMemo(() => projects.map((p) => ({ p, e: computeProject(p) })), [projects]);
  const shown = computed.filter(({ p }) => filter === 'All' || p.status === filter);

  const totalP50 = computed.reduce((a, x) => a + x.e.simulation.p50, 0);
  const totalEffort = computed.reduce((a, x) => a + x.e.final.value.effort, 0);
  const problems = computed.filter((x) => x.e.feasibility !== 'On track').length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Projects</h1>
          <p className="muted">Estimates, plans and progress for every project.</p>
        </div>
        <a className="btn btn-primary" href="#/new">
          + New estimate
        </a>
      </div>

      <div className="grid grid-4">
        <KpiCard label="Active estimates" value={computed.length} sub={`${computed.filter((x) => x.p.status !== 'Final').length} not final yet`} />
        <KpiCard label="Total P50 budget" value={money(totalP50, true)} sub="Half of outcomes cost less" />
        <KpiCard label="Total effort" value={`${num(totalEffort, 0)} PM`} sub="Person-months, all projects" />
        <KpiCard label="Deadline problems" value={problems} sub={problems ? 'Compressed or impossible' : 'All deadlines on track'} />
      </div>

      <div className="row spread">
        <div className="filter" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
        <span className="muted small">
          Showing {shown.length} of {computed.length}
        </span>
      </div>

      <div className="grid grid-3">
        {shown.map(({ p, e }) => (
          <ProjectCard key={p.id} p={p} e={e} />
        ))}
        <a className="card new-card" href="#/new">
          <div>
            <div style={{ fontSize: '2rem', lineHeight: 1 }}>+</div>
            New estimate
            <p className="muted small" style={{ fontWeight: 400, marginTop: 4 }}>
              Describe the requirements and let the assistant suggest inputs.
            </p>
          </div>
        </a>
      </div>
    </div>
  );
}

function ProjectCard({ p, e }: { p: ProjectInput; e: ReturnType<typeof computeProject> }) {
  const config = getTracking(p.id);
  const cache = getCache(p.id);
  const view = githubView(p, e, config, cache);
  return (
    <a className="card project-card" href={`#/project/${encodeURIComponent(p.id)}`}>
      <div className="row spread" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <h3>{p.name}</h3>
          <p className="muted small">{p.status}</p>
        </div>
        <StatusBadge tone={feasibilityTone(e.feasibility)}>{e.feasibility}</StatusBadge>
      </div>
      <div className="facts">
        <div className="fact">
          <div className="k">P50 budget</div>
          <div className="v num">{money(e.simulation.p50, true)}</div>
        </div>
        <div className="fact">
          <div className="k">80% sure under</div>
          <div className="v num">{money(e.simulation.p80, true)}</div>
        </div>
        <div className="fact">
          <div className="k">Effort</div>
          <div className="v num">{num(e.final.value.effort, 0)} PM</div>
        </div>
        <div className="fact">
          <div className="k">Duration · team</div>
          <div className="v num">
            {num(e.duration, 1)} mo · {num(e.team, 1)} people
          </div>
        </div>
      </div>
      <MiniTimeline model={view?.timeline ?? e.timeline} />
      <div>
        <TrackingChip config={config} cache={cache} />
      </div>
    </a>
  );
}
