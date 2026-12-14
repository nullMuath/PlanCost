import { useEffect, useMemo, useState } from 'react';
import { COCOMO_MODE_LABELS, computeProject, type ProjectStatus } from '../engine';
import { downloadProject } from '../data/download';
import { useProfiles } from '../data/profiles';
import { duplicateProject, removeProject, updateProject, useProjects } from '../data/store';
import { navigate, titleTransition } from '../router';
import { Menu, MenuItem, ProjectContext, Tabs } from '../components/ui';
import { ChangeBanner } from '../components/ChangeBanner';
import { Icon } from '../components/icons';
import { openAssistant, setAssistantProject, toast } from '../components/uiState';
import { TrackingDialog } from '../components/github';
import { githubView, needsAutoSync, syncProject, useTracking } from '../github/tracking';
import { LEGACY_TABS, TABS, type TabId } from './project/tabs';
import { OverviewTab } from './project/OverviewTab';
import { ProgressTab } from './project/ProgressTab';
import { EstimateTab } from './project/EstimateTab';
import { PlanTab } from './project/PlanTab';
import { ReliabilityTab } from './project/ReliabilityTab';
import { EconomicsTab } from './project/EconomicsTab';
import { RisksTab } from './project/RisksTab';
import { say, tr } from '../i18n';

const STATUSES: ProjectStatus[] = ['Draft', 'In review', 'Final'];

export function ProjectDetail({ id, tab: requested }: { id: string; tab?: string }) {
  const project = useProjects().find((p) => p.id === id);
  const { active } = useProfiles();
  const { config, cache, state } = useTracking(id);
  const [dialogOpen, setDialogOpen] = useState(false);
  const estimate = useMemo(() => (project ? computeProject(project) : null), [project]);
  const view = useMemo(() => (project && estimate ? githubView(project, estimate, config, cache) : null), [project, estimate, config, cache]);
  const connected = config.source === 'github';

  // The same project with its real progress, when a repository supplies it.
  const live = useMemo(() => {
    if (!project || !estimate) return null;
    if (!view) return { project, estimate };
    const t = view.tracking;
    const p = { ...project, progress: { elapsed: t.elapsed.value, percentComplete: t.completion.value.fraction, actualCost: t.cost.value.cost } };
    return { project: p, estimate: computeProject(p) };
  }, [project, estimate, view]);

  useEffect(() => setAssistantProject(id), [id]);

  // Auto-sync when the project opens and the last sync is over an hour old.
  useEffect(() => {
    if (needsAutoSync(id)) void syncProject(id);
  }, [id, connected]);

  if (!project || !estimate || !live) {
    return (
      <div className="page">
        <div className="card empty">
          <h2>{say('Project not found')}</h2>
          <p>{say('It may have been deleted, or the link belongs to another browser.')}</p>
          <div className="row">
            <a className="btn" href="#/projects">{say('Back to projects')}</a>
          </div>
        </div>
      </div>
    );
  }

  const tab: TabId = TABS.find((t) => t.id === requested)?.id ?? LEGACY_TABS[requested ?? ''] ?? 'overview';
  const go = (t: string) => navigate(`/project/${encodeURIComponent(id)}/${t}`);
  const github = connected ? { view, state, onSync: () => void syncProject(id) } : undefined;

  return (
    <ProjectContext.Provider value={id}>
      <div className="page">
        <div className="page-head" style={{ alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 380px' }}>
            <h1 style={titleTransition(id)} data-field="name">{project.name}</h1>
            <p className="muted" data-field="setup">
              {`${project.description} ${say('{0} project in {1}.', tr(COCOMO_MODE_LABELS[project.mode]), tr(project.language))}`}</p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <select
              className="input"
              aria-label={say('Status')}
              data-field="status"
              style={{ width: 'auto' }}
              value={project.status}
              onChange={(e) => toast(say('Status set to {0}', tr(e.target.value)), updateProject(id, { status: e.target.value as ProjectStatus }))}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{tr(s)}</option>
              ))}
            </select>
            <a className="btn" href={`#/project/${encodeURIComponent(id)}/edit`}>
              <Icon name="edit" />{' '}{say('Edit')}</a>
            <button className="btn btn-ai" onClick={() => openAssistant(id)}>
              <Icon name="assistant" />{' '}{say('Ask')}</button>
            <Menu label={say('More actions')} trigger={<Icon name="more" />}>
              <MenuItem icon="report" onClick={() => go('report')}>{say('Create a report')}</MenuItem>
              <MenuItem icon="link" onClick={() => setDialogOpen(true)}>
                {connected ? say('Tracking settings') : say('Connect GitHub')}
              </MenuItem>
              <MenuItem
                icon="copy"
                onClick={() => {
                  const copy = duplicateProject(id, active.id);
                  if (copy) navigate(`/project/${encodeURIComponent(copy)}`);
                  toast(say('Copied {0}', project.name));
                }}
              >{say('Duplicate')}</MenuItem>
              <MenuItem icon="download" onClick={() => downloadProject(project)}>{say('Download')}</MenuItem>
              <hr />
              <MenuItem
                icon="trash"
                danger
                onClick={() => {
                  toast(say('Deleted {0}', project.name), removeProject(id));
                  navigate('/projects');
                }}
              >{say('Delete')}</MenuItem>
            </Menu>
          </div>
        </div>
        {dialogOpen && <TrackingDialog project={project} open={dialogOpen} onClose={() => setDialogOpen(false)} />}
        <Tabs tabs={[...TABS]} active={tab} onChange={go} />
        <ChangeBanner projectId={id} tab={tab} />
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="stack-lg">
          {tab === 'overview' && <OverviewTab project={live.project} estimate={live.estimate} onOpen={go} />}
          {tab === 'progress' && <ProgressTab project={project} estimate={estimate} github={github} onSettings={() => setDialogOpen(true)} />}
          {tab === 'estimate' && <EstimateTab project={project} estimate={estimate} />}
          {tab === 'plan' && <PlanTab project={project} estimate={estimate} />}
          {tab === 'risks' && <RisksTab project={project} estimate={estimate} />}
          {tab === 'economics' && <EconomicsTab project={project} estimate={estimate} />}
          {tab === 'reliability' && <ReliabilityTab />}
        </div>
      </div>
    </ProjectContext.Provider>
  );
}
