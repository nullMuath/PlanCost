import { useMemo, useState } from 'react';
import { buildTimeline, progressEarnedValue, type ProjectEstimate, type TimelineModel } from '../../engine';
import { noteText } from '../../data/applyChanges';
import { GUEST, activeProfile, useProfiles } from '../../data/profiles';
import { updateProject, type StoredProject } from '../../data/store';
import { ChartCard, KpiCard, Segmented, Slider, StatusBadge, type BadgeTone } from '../../components/ui';
import { Avatar } from '../../components/Avatar';
import { Icon } from '../../components/icons';
import { Timeline } from '../../components/charts/Timeline';
import { money, num, pct } from '../../components/format';
import { toast } from '../../components/uiState';
import { timeAgo, type GithubView, type SyncState } from '../../github/tracking';
import { ActivityTab } from './ActivityTab';
import { locale, mark, say, sayx, textDir, tr } from '../../i18n';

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
        label={say('Progress view')}
        value={view}
        onChange={setView}
        options={[
          { id: 'timeline', label: say('Timeline') },
          { id: 'activity', label: say('Repository activity') },
        ]}
      />
      {view === 'timeline' && <GithubProgress project={project} estimate={estimate} github={github} onSettings={onSettings} />}
      {view === 'activity' &&
        (github.view ? (
          <ActivityTab project={project} estimate={estimate} view={github.view} />
        ) : (
          <div className="card empty">
            <h2>{github.state.status === 'error' ? say('The repository could not be read') : say('Waiting for the first sync')}</h2>
            <p>{github.state.error ? tr(github.state.error) : say('Statistics can take a few seconds the first time.')}</p>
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
    toast(say('Progress saved'), updateProject(project.id, { progress, checkins: [entry, ...log] }));
  }

  return (
    <>
      <ChartCard
        title={say('Project timeline')}
        subtitle={say('The plan from the estimate, compared with real progress. Move the sliders, then save.')}
        steps={steps}
        explain={timelineExplain(model, plan, project.deadline)}
        extra={<StatusBadge tone={STATUS_TONE[model.status.kind]}>{tr(model.status.label)}</StatusBadge>}
      >
        <Timeline model={model} />
        <div className="grid grid-3" data-field="progress" style={{ marginTop: 20, gap: 24 }}>
          <Slider label={say('Months elapsed')} value={elapsed} min={0} max={Math.ceil(Math.max(plan, project.deadline, saved.elapsed) * 1.5)} step={0.1} onChange={setElapsed} display={(v) => say('{0} months', v.toFixed(1))} />
          <Slider label={say('Work complete')} value={complete} min={0} max={1} step={0.01} onChange={setComplete} display={(v) => pct(v)} />
          <Slider label={say('Spent so far')} value={spent} min={0} max={Math.ceil((Math.max(estimate.budget, saved.actualCost) * 2) / 1000) * 1000} step={1000} onChange={setSpent} display={(v) => money(v, true)} />
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <input className="input" style={{ flex: '1 1 240px' }} aria-label={say('What changed')} placeholder={say('What changed? (optional)')} maxLength={200} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn btn-primary" disabled={!dirty} onClick={save}>{say('Save progress')}</button>
        </div>
      </ChartCard>
      <EarnedValue model={model} budget={estimate.budget} />
      <section className="card">
        <div className="row spread">
          <h2>{say('Progress log')}</h2>
          <button className="btn btn-sm" onClick={onConnect}>
            <Icon name="link" />{' '}{say('Read progress from GitHub')}</button>
        </div>
        {log.length === 0 ? (
          <p className="muted" style={{ marginTop: 8 }}>{say('Each saved update appears here with who made it, so you can see how the forecast moved.')}</p>
        ) : (
          <ul className="log" style={{ marginTop: 6 }}>
            {log.map((c) => (
              <li key={c.id}>
                <Avatar profile={{ name: c.by, colour: profiles.find((p) => p.name === c.by)?.colour ?? 5 }} size="sm" />
                <div>
                  <p>
                    <strong>{c.by === GUEST.name ? tr(c.by) : c.by}</strong> <span className="muted small">{timeAgo(c.at)}</span>
                  </p>
                  <p className="num small">{say('Month {0}, {1} complete, {2} spent', num(c.elapsed), pct(c.percentComplete), money(c.actualCost, true))}</p>
                  {c.note && <p dir={textDir(noteText(c.note))}>{noteText(c.note)}</p>}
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
      <KpiCard label={say('Schedule index (SPI)')} value={started ? num(eva.spi, 2) : say('Not started')} sub={started ? (eva.spi >= 1 ? say('At or ahead of plan') : say('Behind plan')) : say('Needs progress')} />
      <KpiCard label={say('Cost index (CPI)')} value={spending ? num(eva.cpi, 2) : say('No spending')} sub={spending ? (eva.cpi >= 1 ? say('Under budget') : say('Over budget')) : say('Needs money spent')} />
      <KpiCard label={say('Cost at completion')} value={money(spending ? eva.eac : budget, true)} sub={say('Budget ÷ cost index')} />
      <KpiCard label={say('Planned budget')} value={money(budget, true)} sub={say('Labour only, from the estimate')} />
    </div>
  );
}

const METHOD_LABEL = { issues: mark('closed issues'), milestones: mark('milestones'), size: mark('code size vs estimate') } as const;

/** Timeline driven by a connected GitHub repository: read-only, with "Sync now". */
function GithubProgress({ project, estimate, github, onSettings }: Props & { github: GithubProps; onSettings: () => void }) {
  const { view, state, onSync } = github;
  const plan = estimate.duration;
  const placeholder = useMemo(
    () => buildTimeline({ plannedDuration: plan, effort: estimate.final.value.effort, bac: estimate.budget, deadline: project.deadline, elapsed: 0, percentComplete: 0, actualCost: 0 }),
    [plan, estimate, project.deadline],
  );
  const model = view?.timeline ?? placeholder;
  const track = view?.tracking;
  const steps = track
    ? [
        ...track.elapsed.steps,
        ...track.completion.steps,
        ...track.cost.steps,
        ...progressEarnedValue({ bac: estimate.budget, plannedDuration: plan, elapsed: track.elapsed.value, percentComplete: track.completion.value.fraction, actualCost: track.cost.value.cost }).steps,
      ]
    : [];
  const syncing = state.status === 'syncing';
  return (
    <>
      <ChartCard
        title={say('Project timeline')}
        subtitle={
          <>{sayx('The plan from the estimate, compared with progress from the repository. {0}', <span className="source-label">{say('Source: GitHub')}</span>)}
          </>
        }
        steps={steps}
        explain={track ? timelineExplain(model, plan, project.deadline) : undefined}
        extra={view ? <StatusBadge tone={STATUS_TONE[model.status.kind]}>{tr(model.status.label)}</StatusBadge> : undefined}
      >
        <Timeline model={model} />
        {state.status === 'error' && (
          <p className="notice" role="alert" style={{ marginTop: 12 }}>
            {tr(state.error ?? '')}
          </p>
        )}
        <div className="github-summary row spread" style={{ marginTop: 18 }}>
          <div className="small" style={{ flex: '1 1 320px' }} role="status">
            {view && track ? (
              <>
                {sayx('{0}: month {1} since {2}, {3} complete by {4}, about {5} spent {6}', <strong>{view.cache.snapshot.repo.fullName}</strong>, num(track.elapsed.value), new Date(view.settings.startDate).toLocaleDateString(locale()), pct(track.completion.value.fraction), tr(METHOD_LABEL[track.completion.value.method]), money(track.cost.value.cost, true), <span className="muted">{say('(approximation: {0} contributor-weeks × {1} h).', track.cost.value.contributorWeeks, view.settings.hoursPerWeek)}</span>)}
                {track.completion.value.fallbackReason && <span className="muted"> {tr(track.completion.value.fallbackReason)}</span>}
                <div className="muted">{[say('Synced {0}.', timeAgo(view.cache.syncedAt)), view.cache.mode === 'direct' && say('Public repositories only, limited requests (no server token).'), view.cache.mode === 'offline' && say('Offline demo data.')].filter(Boolean).join(' ')}
                </div>
              </>
            ) : (
              <span className="muted">{syncing ? say('Reading the repository. Statistics can take a few seconds the first time.') : say('Progress will come from GitHub once synced.')}</span>
            )}
          </div>
          <div className="row">
            <button className="btn btn-sm" onClick={onSettings}>{say('Tracking settings')}</button>
            <button className="btn btn-primary btn-sm" onClick={onSync} disabled={syncing}>
              {syncing ? say('Syncing…') : say('Sync now')}
            </button>
          </div>
        </div>
      </ChartCard>
      <EarnedValue model={model} budget={estimate.budget} />
    </>
  );
}
