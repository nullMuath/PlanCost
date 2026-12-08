import { useEffect, useMemo, useState } from 'react';
import { computeProject, COCOMO_MODE_LABELS } from '../engine';
import { isSample, removeProject, useProjects } from '../data/store';
import { navigate } from '../router';
import { StatusBadge, Tabs, feasibilityTone } from '../components/ui';
import { OverviewTab } from './project/OverviewTab';
import { EstimateTab } from './project/EstimateTab';
import { ScheduleTab } from './project/ScheduleTab';
import { ReliabilityTab } from './project/ReliabilityTab';
import { EconomicsTab } from './project/EconomicsTab';
import { RisksTab } from './project/RisksTab';
import { ActivityTab } from './project/ActivityTab';
import { TrackingChip, TrackingDialog } from '../components/github';
import { githubView, needsAutoSync, syncProject, useTracking } from '../github/tracking';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'estimate', label: 'Estimate' },
  { id: 'schedule', label: 'Schedule & team' },
  { id: 'reliability', label: 'Reliability & capacity' },
  { id: 'economics', label: 'Economics' },
  { id: 'risks', label: 'Risks' },
  { id: 'activity', label: 'Activity' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function ProjectDetail({ id, initialTab }: { id: string; initialTab?: string }) {
  const projects = useProjects();
  const project = projects.find((p) => p.id === id);
  const fromUrl = (TABS.find((t) => t.id === initialTab)?.id ?? 'overview') as TabId;
  const [tab, setTab] = useState<TabId>(fromUrl);
  // Follow links to another tab of the same project.
  useEffect(() => setTab(fromUrl), [fromUrl]);
  const estimate = useMemo(() => (project ? computeProject(project) : null), [project]);
  const { config, cache, state } = useTracking(id);
  const [dialogOpen, setDialogOpen] = useState(false);
  const view = useMemo(() => (project && estimate ? githubView(project, estimate, config, cache) : null), [project, estimate, config, cache]);
  const connected = config.source === 'github';

  // Auto-sync when the project opens and the last sync is over an hour old.
  useEffect(() => {
    if (needsAutoSync(id)) void syncProject(id);
  }, [id, connected]);

  if (!project || !estimate) {
    return (
      <div className="page">
        <div className="card empty">
          <h2>Project not found</h2>
          <p style={{ marginTop: 8 }}>
            <a href="#/">Back to projects</a>
          </p>
        </div>
      </div>
    );
  }

  const shownTab: TabId = tab === 'activity' && !connected ? 'overview' : tab;
  const changeTab = (t: TabId) => {
    setTab(t);
    history.replaceState(null, '', `#/project/${encodeURIComponent(id)}/${t}`);
  };

  return (
    <div className="page">
      <div>
        <a href="#/" className="small">
          ← All projects
        </a>
      </div>
      <div className="page-head">
        <div>
          <div className="row">
            <h1>{project.name}</h1>
            <StatusBadge tone="neutral">{project.status}</StatusBadge>
            <StatusBadge tone={feasibilityTone(estimate.feasibility)}>Deadline: {estimate.feasibility}</StatusBadge>
          </div>
          <p className="muted">
            {project.description} · {COCOMO_MODE_LABELS[project.mode]} · {project.language}
          </p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setDialogOpen(true)}>
            {connected ? 'Tracking settings' : 'Connect GitHub'}
          </button>
        {!isSample(project.id) && (
          <button
            className="btn"
            onClick={() => {
              if (confirm(`Delete "${project.name}"? This cannot be undone.`)) {
                removeProject(project.id);
                navigate('/');
              }
            }}
          >
            Delete project
          </button>
        )}
        </div>
      </div>
      <div className="row">
        <TrackingChip config={config} cache={cache} />
        {state.status === 'syncing' && <span className="small muted">Syncing…</span>}
      </div>
      {dialogOpen && <TrackingDialog project={project} open={dialogOpen} onClose={() => setDialogOpen(false)} />}
      <Tabs tabs={TABS.filter((t) => t.id !== 'activity' || connected)} active={shownTab} onChange={changeTab} />
      <div role="tabpanel" id={`panel-${shownTab}`} aria-labelledby={`tab-${shownTab}`} className="stack" style={{ gap: 16 }}>
        {shownTab === 'overview' && (
          <OverviewTab
            project={project}
            estimate={estimate}
            github={connected ? { view, state, onSync: () => void syncProject(id), onSettings: () => setDialogOpen(true) } : undefined}
          />
        )}
        {shownTab === 'activity' &&
          (view ? (
            <ActivityTab project={project} estimate={estimate} view={view} />
          ) : (
            <div className="card empty">{state.status === 'error' ? state.error : 'Waiting for the first sync…'}</div>
          ))}
        {shownTab === 'estimate' && <EstimateTab project={project} estimate={estimate} />}
        {shownTab === 'schedule' && <ScheduleTab project={project} estimate={estimate} />}
        {shownTab === 'reliability' && <ReliabilityTab />}
        {shownTab === 'economics' && <EconomicsTab project={project} estimate={estimate} />}
        {shownTab === 'risks' && <RisksTab project={project} estimate={estimate} />}
      </div>
    </div>
  );
}
