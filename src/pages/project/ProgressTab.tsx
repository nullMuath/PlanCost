import { useMemo, useState } from 'react';
import { buildTimeline, progressEarnedValue, type ProjectEstimate, type TimelineModel } from '../../engine';
import { activeProfile, useProfiles } from '../../data/profiles';
import { updateProject, type StoredProject } from '../../data/store';
import { ChartCard, KpiCard, Segmented, Slider, StatusBadge, type BadgeTone } from '../../components/ui';
import { Avatar } from '../../components/Avatar';
import { Icon } from '../../components/icons';
import { Timeline } from '../../components/charts/Timeline';
import { money, num, pct } from '../../components/format';
import { toast } from '../../components/uiState';
import { timeAgo, type GithubView, type SyncState } from '../../github/tracking';
import { ActivityTab } from './ActivityTab';

interface Props {
  project: StoredProject;
  estimate: ProjectEstimate;
}
export interface GithubProps {
  view: GithubView | null;
  state: SyncState;
  onSync: () => void;
}

const STATUS_TONE: Record<string, BadgeTone> = { 'not-started': 'neutral', 'on-schedule': 'good', behind: 'bad', ahead: 'good', finished: 'info' };

export function ProgressTab({ project, estimate, github, onSettings }: Props & { github?: GithubProps; onSettings: () => void }) {
  const [view, setView] = useState<'timeline' | 'activity'>('timeline');
  if (!github) return <ManualProgress key={project.updatedAt} project={project} estimate={estimate} onConnect={onSettings} />;
  return (
    <>
      <Segmented
        label="Progress view"
        value={view}
        onChange={setView}
        options={[
          { id: 'timeline', label: 'Timeline' },
          { id: 'activity', label: 'Repository activity' },
        ]}
      />
      {view === 'timeline' && <GithubProgress project={project} estimate={estimate} github={github} onSettings={onSettings} />}
      {view === 'activity' &&
        (github.view ? (
          <ActivityTab project={project} estimate={estimate} view={github.view} />
        ) : (
          <div className="card empty">
            <h2>{github.state.status === 'error' ? 'The repository could not be read' : 'Waiting for the first sync'}</h2>
            <p>{github.state.error ?? 'Statistics can take a few seconds the first time.'}</p>
          </div>
        ))}
    </>
  );
}

function ManualProgress({ project, estimate, onConnect }: Props & { onConnect: () => void }) {
  const plan = estimate.duration;
  const saved = project.progress;
  const [elapsed, setElapsed] = useState(saved.elapsed);
  const [complete, setComplete] = useState(saved.percentComplete);
  const [spent, setSpent] = useState(saved.actualCost);
  const [note, setNote] = useState('');
  const dirty = elapsed !== saved.elapsed || complete !== saved.percentComplete || spent !== saved.actualCost || note.trim() !== '';
  const model = useMemo(
    () =>
      buildTimeline({ plannedDuration: plan, effort: estimate.final.value.effort, bac: estimate.budget, deadline: project.deadline, elapsed, percentComplete: complete, actualCost: spent }),
    [plan, estimate, project.deadline, elapsed, complete, spent],
  );
  const steps = progressEarnedValue({ bac: estimate.budget, plannedDuration: plan, elapsed, percentComplete: complete, actualCost: spent }).steps;
  const log = project.checkins ?? [];
  const { profiles } = useProfiles();

  function save() {
    const progress = { elapsed, percentComplete: complete, actualCost: spent };
    const entry = { id: Date.now().toString(36), at: new Date().toISOString(), by: activeProfile().name, ...progress, note: note.trim() || undefined };
    toast('Progress saved', updateProject(project.id, { progress, checkins: [entry, ...log] }));
  }

  return (
    <>
      <ChartCard
        title="Project timeline"
        subtitle="The plan from the estimate, compared with real progress. Move the sliders, then save."
        steps={steps}
        explain={timelineExplain(model, plan, project.deadline)}
        extra={<StatusBadge tone={STATUS_TONE[model.status.kind]}>{model.status.label}</StatusBadge>}
      >
        <Timeline model={model} />
        <div className="grid grid-3" data-field="progress" style={{ marginTop: 20, gap: 24 }}>
          <Slider label="Months elapsed" value={elapsed} min={0} max={Math.ceil(Math.max(plan, project.deadline, saved.elapsed) * 1.5)} step={0.1} onChange={setElapsed} display={(v) => `${v.toFixed(1)} months`} />
          <Slider label="Work complete" value={complete} min={0} max={1} step={0.01} onChange={setComplete} display={(v) => pct(v)} />
          <Slider label="Spent so far" value={spent} min={0} max={Math.ceil((Math.max(estimate.budget, saved.actualCost) * 2) / 1000) * 1000} step={1000} onChange={setSpent} display={(v) => money(v, true)} />
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <input className="input" style={{ flex: '1 1 240px' }} aria-label="What changed" placeholder="What changed? (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn btn-primary" disabled={!dirty} onClick={save}>
            Save progress
          </button>
        </div>
      </ChartCard>
      <EarnedValue model={model} budget={estimate.budget} />
      <section className="card">
        <div className="row spread">
          <h2>Progress log</h2>
          <button className="btn btn-sm" onClick={onConnect}>
            <Icon name="link" /> Read progress from GitHub
          </button>
        </div>
        {log.length === 0 ? (
          <p className="muted" style={{ marginTop: 8 }}>
            Each saved update appears here with who made it, so you can see how the forecast moved.
          </p>
        ) : (
          <ul className="log" style={{ marginTop: 6 }}>
            {log.map((c) => (
              <li key={c.id}>
                <Avatar profile={{ name: c.by, colour: profiles.find((p) => p.name === c.by)?.colour ?? 5 }} size="sm" />
                <div>
                  <p>
                    <strong>{c.by}</strong> <span className="muted small">{timeAgo(c.at)}</span>
                  </p>
                  <p className="num small">
                    Month {num(c.elapsed)}, {pct(c.percentComplete)} complete, {money(c.actualCost, true)} spent
                  </p>
                  {c.note && <p>{c.note}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

const timelineExplain = (model: TimelineModel, plan: number, deadline: number) => ({
  topic: 'timeline',
  context: { plan, elapsed: model.elapsed, done: model.doneMonths, status: model.status.label, forecast: model.forecastFinish, deadline },
});

function EarnedValue({ model, budget }: { model: TimelineModel; budget: number }) {
  const { eva } = model;
  const started = model.status.kind !== 'not-started';
  const spending = started && eva.ac > 0;
  return (
    <div className="figures" style={{ padding: '4px 2px' }}>
      <KpiCard label="Schedule index (SPI)" value={started ? num(eva.spi, 2) : 'Not started'} sub={started ? (eva.spi >= 1 ? 'At or ahead of plan' : 'Behind plan') : 'Needs progress'} />
      <KpiCard label="Cost index (CPI)" value={spending ? num(eva.cpi, 2) : 'No spending'} sub={spending ? (eva.cpi >= 1 ? 'Under budget' : 'Over budget') : 'Needs money spent'} />
      <KpiCard label="Cost at completion" value={money(spending ? eva.eac : budget, true)} sub="Budget ÷ cost index" />
      <KpiCard label="Planned budget" value={money(budget, true)} sub="Labour only, from the estimate" />
    </div>
  );
}

const METHOD_LABEL = { issues: 'closed issues', milestones: 'milestones', size: 'code size vs estimate' } as const;

/** Timeline driven by a connected GitHub repository: read-only, with "Sync now". */
function GithubProgress({ project, estimate, github, onSettings }: Props & { github: GithubProps; onSettings: () => void }) {
  const { view, state, onSync } = github;
  const plan = estimate.duration;
  const placeholder = useMemo(
    () => buildTimeline({ plannedDuration: plan, effort: estimate.final.value.effort, bac: estimate.budget, deadline: project.deadline, elapsed: 0, percentComplete: 0, actualCost: 0 }),
    [plan, estimate, project.deadline],
  );
  const model = view?.timeline ?? placeholder;
  const tr = view?.tracking;
  const steps = tr
    ? [
        ...tr.elapsed.steps,
        ...tr.completion.steps,
        ...tr.cost.steps,
        ...progressEarnedValue({ bac: estimate.budget, plannedDuration: plan, elapsed: tr.elapsed.value, percentComplete: tr.completion.value.fraction, actualCost: tr.cost.value.cost }).steps,
      ]
    : [];
  const syncing = state.status === 'syncing';
  return (
    <>
      <ChartCard
        title="Project timeline"
        subtitle={
          <>
            The plan from the estimate, compared with progress from the repository. <span className="source-label">Source: GitHub</span>
          </>
        }
        steps={steps}
        explain={tr ? timelineExplain(model, plan, project.deadline) : undefined}
        extra={view ? <StatusBadge tone={STATUS_TONE[model.status.kind]}>{model.status.label}</StatusBadge> : undefined}
      >
        <Timeline model={model} />
        {state.status === 'error' && (
          <p className="notice" role="alert" style={{ marginTop: 12 }}>
            {state.error}
          </p>
        )}
        <div className="github-summary row spread" style={{ marginTop: 18 }}>
          <div className="small" style={{ flex: '1 1 320px' }} role="status">
            {view && tr ? (
              <>
                <strong>{view.cache.snapshot.repo.fullName}</strong>: month {num(tr.elapsed.value)} since {new Date(view.settings.startDate).toLocaleDateString()}, {pct(tr.completion.value.fraction)} complete by{' '}
                {METHOD_LABEL[tr.completion.value.method]}, about {money(tr.cost.value.cost, true)} spent{' '}
                <span className="muted">
                  (approximation: {tr.cost.value.contributorWeeks} contributor-weeks × {view.settings.hoursPerWeek} h).
                </span>
                {tr.completion.value.fallbackReason && <span className="muted"> {tr.completion.value.fallbackReason}</span>}
                <div className="muted">
                  Synced {timeAgo(view.cache.syncedAt)}.{view.cache.mode === 'direct' && ' Public repositories only, limited requests (no server token).'}
                  {view.cache.mode === 'offline' && ' Offline demo data.'}
                </div>
              </>
            ) : (
              <span className="muted">{syncing ? 'Reading the repository. Statistics can take a few seconds the first time.' : 'Progress will come from GitHub once synced.'}</span>
            )}
          </div>
          <div className="row">
            <button className="btn btn-sm" onClick={onSettings}>
              Tracking settings
            </button>
            <button className="btn btn-primary btn-sm" onClick={onSync} disabled={syncing}>
              {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          </div>
        </div>
      </ChartCard>
      <EarnedValue model={model} budget={estimate.budget} />
    </>
  );
}
