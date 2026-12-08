import { useMemo, useState } from 'react';
import {
  buildTimeline,
  communicationChannels,
  compressSchedule,
  compressionCurve,
  IMPOSSIBLE_RATIO,
  progressEarnedValue,
  type ProjectEstimate,
  type ProjectInput,
} from '../../engine';
import { Card, ChartCard, KpiCard, Slider, StatusBadge, feasibilityTone, type BadgeTone } from '../../components/ui';
import { Timeline } from '../../components/charts/Timeline';
import { SCurve } from '../../components/charts/SCurve';
import { Bars } from '../../components/charts/Bars';
import { LineCurve } from '../../components/charts/LineCurve';
import { RangeBars } from '../../components/charts/RangeBars';
import { money, num, pct } from '../../components/format';
import { timeAgo, type GithubView, type SyncState } from '../../github/tracking';

interface Props {
  project: ProjectInput;
  estimate: ProjectEstimate;
}

export interface GithubProps {
  view: GithubView | null;
  state: SyncState;
  onSync: () => void;
  onSettings: () => void;
}

const STATUS_TONE: Record<string, BadgeTone> = {
  'not-started': 'neutral',
  'on-schedule': 'good',
  behind: 'bad',
  ahead: 'good',
  finished: 'info',
};

export function OverviewTab({ project, estimate, github }: Props & { github?: GithubProps }) {
  return (
    <>
      {github ? <GithubTimelineCard project={project} estimate={estimate} github={github} /> : <TimelineCard project={project} estimate={estimate} />}
      <div className="grid grid-4">
        <KpiCard label="P50 budget" value={money(estimate.simulation.p50, true)} sub={`80% sure under ${money(estimate.simulation.p80, true)}`} />
        <KpiCard label="Effort" value={`${num(estimate.final.value.effort, 1)} PM`} sub={`Methods agree ${pct(estimate.final.value.agreement)}`} />
        <KpiCard label="Duration" value={`${num(estimate.duration, 1)} months`} sub={`Deadline ${project.deadline} months`} />
        <KpiCard label="Team" value={`${num(estimate.team, 1)} people`} sub="Average over the project" />
      </div>
      <div className="grid grid-2">
        <ChartCard
          title="Budget confidence"
          subtitle="2,000 simulated outcomes, including risks that happen."
          explain={{ topic: 'scurve', context: { p50: estimate.simulation.p50, p80: estimate.simulation.p80 } }}
          steps={[
            {
              label: 'Simulation',
              formula: 'cost = E × size^b × noise × rate + Σ risks that occur',
              substituted: `E ${num(estimate.final.value.effort, 1)} PM, size ~ tri(0.85, 1, 1.35), noise ~ U(0.90, 1.12), rate ${money(project.rate)}`,
              result: estimate.simulation.p50,
              unit: '$ (P50)',
            },
          ]}
        >
          <SCurve curve={estimate.simulation.curve} p50={estimate.simulation.p50} p80={estimate.simulation.p80} />
        </ChartCard>
        <ChartCard
          title="Methods compared"
          subtitle="Effort in person-months. The dashed line is the final (average) estimate."
          steps={estimate.final.steps}
          explain={{ topic: 'methods', context: { final: estimate.final.value.effort, agreement: estimate.final.value.agreement } }}
        >
          <Bars
            data={estimate.methods.map((m) => ({ label: m.method, value: m.effort, muted: !m.include, note: m.note }))}
            format={(v) => `${num(v, 1)} PM`}
            reference={estimate.final.value.effort}
            referenceLabel="Final"
          />
        </ChartCard>
      </div>
      <div className="grid grid-2">
        <DeadlineCard project={project} estimate={estimate} />
        <ChartCard
          title="Top 5 cost drivers"
          subtitle="Cost (Intermediate COCOMO) from each driver's best to worst rating."
          explain={{ topic: 'drivers', context: { top: estimate.costDrivers[0]?.name ?? '' } }}
          steps={estimate.eaf.steps}
        >
          <RangeBars data={estimate.costDrivers.map((d) => ({ label: d.name, low: d.low, high: d.high, current: d.current }))} format={(v) => money(v, true)} />
        </ChartCard>
      </div>
      <AssistantPanel project={project} estimate={estimate} />
    </>
  );
}

function TimelineCard({ project, estimate }: Props) {
  const plan = estimate.duration;
  const [elapsed, setElapsed] = useState(project.progress.elapsed);
  const [complete, setComplete] = useState(project.progress.percentComplete);
  const [spent, setSpent] = useState(project.progress.actualCost);
  const model = useMemo(
    () =>
      buildTimeline({
        plannedDuration: plan,
        effort: estimate.final.value.effort,
        bac: estimate.budget,
        deadline: project.deadline,
        elapsed,
        percentComplete: complete,
        actualCost: spent,
      }),
    [plan, estimate, project.deadline, elapsed, complete, spent],
  );
  const steps = progressEarnedValue({ bac: estimate.budget, plannedDuration: plan, elapsed, percentComplete: complete, actualCost: spent }).steps;
  const eva = model.eva;
  const started = model.status.kind !== 'not-started';
  return (
    <ChartCard
      title="Project timeline"
      subtitle="The plan from the estimate, compared with real progress."
      steps={steps}
      explain={{
        topic: 'timeline',
        context: { plan, elapsed, done: model.doneMonths, status: model.status.label, forecast: model.forecastFinish, deadline: project.deadline },
      }}
      extra={<StatusBadge tone={STATUS_TONE[model.status.kind]}>{model.status.label}</StatusBadge>}
    >
      <Timeline model={model} />
      <div className="grid grid-3" style={{ marginTop: 16 }}>
        <Slider label="Months elapsed" value={elapsed} min={0} max={Math.ceil(Math.max(plan, project.deadline) * 1.5)} step={0.1} onChange={setElapsed} display={(v) => `${v.toFixed(1)} mo`} />
        <Slider label="% complete" value={complete} min={0} max={1} step={0.01} onChange={setComplete} display={(v) => pct(v)} />
        <Slider label="Spent so far" value={spent} min={0} max={Math.ceil((estimate.budget * 2) / 1000) * 1000} step={1000} onChange={setSpent} display={(v) => money(v, true)} />
      </div>
      <div className="grid grid-4" style={{ marginTop: 16 }}>
        <Metric label="SPI (schedule)" value={started ? num(eva.spi, 2) : '—'} hint={started ? (eva.spi >= 1 ? 'at or ahead of plan' : 'behind plan') : 'not started'} />
        <Metric label="CPI (cost)" value={started && spent > 0 ? num(eva.cpi, 2) : '—'} hint={started && spent > 0 ? (eva.cpi >= 1 ? 'under budget' : 'over budget') : 'no spending yet'} />
        <Metric label="Cost at completion" value={money(started && spent > 0 ? eva.eac : estimate.budget, true)} hint="EAC = BAC / CPI" />
        <Metric label="Budget (BAC)" value={money(estimate.budget, true)} hint="Labour budget from the estimate" />
      </div>
    </ChartCard>
  );
}

const METHOD_LABEL = { issues: 'closed issues', milestones: 'milestones', size: 'code size vs estimate' } as const;

/** Timeline driven by a connected GitHub repository: read-only, with "Sync now". */
function GithubTimelineCard({ project, estimate, github }: Props & { github: GithubProps }) {
  const { view, state, onSync, onSettings } = github;
  const plan = estimate.duration;
  const placeholder = useMemo(
    () => buildTimeline({ plannedDuration: plan, effort: estimate.final.value.effort, bac: estimate.budget, deadline: project.deadline, elapsed: 0, percentComplete: 0, actualCost: 0 }),
    [plan, estimate, project.deadline],
  );
  const model = view?.timeline ?? placeholder;
  const eva = model.eva;
  const started = model.status.kind !== 'not-started';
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
    <ChartCard
      title="Project timeline"
      subtitle={
        <>
          The plan from the estimate, compared with progress from the repository. <span className="source-label">source: GitHub</span>
        </>
      }
      steps={steps}
      explain={tr ? { topic: 'timeline', context: { plan, elapsed: model.elapsed, done: model.doneMonths, status: model.status.label, forecast: model.forecastFinish, deadline: project.deadline } } : undefined}
      extra={view ? <StatusBadge tone={STATUS_TONE[model.status.kind]}>{model.status.label}</StatusBadge> : undefined}
    >
      <Timeline model={model} />
      {state.status === 'error' && (
        <p className="notice" role="alert" style={{ marginTop: 12 }}>
          {state.error}
        </p>
      )}
      {!view && state.status !== 'error' && (
        <p className="muted small" style={{ marginTop: 12 }} role="status">
          {syncing ? 'Reading the repository… (statistics can take a few seconds the first time)' : 'Not synced yet.'}
        </p>
      )}
      <div className="github-summary" style={{ marginTop: 16 }}>
        <div className="row spread">
          <div className="small">
            {view && tr ? (
              <>
                <strong>{view.cache.snapshot.repo.fullName}</strong> · month {num(tr.elapsed.value, 1)} since {new Date(view.settings.startDate).toLocaleDateString()} ·{' '}
                {pct(tr.completion.value.fraction)} complete by {METHOD_LABEL[tr.completion.value.method]} · spent ≈ {money(tr.cost.value.cost, true)}{' '}
                <span className="muted">(approximation: {tr.cost.value.contributorWeeks} contributor-weeks × {view.settings.hoursPerWeek} h)</span>
                {tr.completion.value.fallbackReason && <span className="muted"> · {tr.completion.value.fallbackReason}</span>}
                <div className="muted">
                  Synced {timeAgo(view.cache.syncedAt)}
                  {view.cache.mode === 'direct' && ' · public repos only, limited requests (no server token)'}
                  {view.cache.mode === 'offline' && ' · offline demo data'}
                </div>
              </>
            ) : (
              <span className="muted">Progress will come from GitHub once synced.</span>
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
      </div>
      <div className="grid grid-4" style={{ marginTop: 16 }}>
        <Metric label="SPI (schedule)" value={started ? num(eva.spi, 2) : '—'} hint={started ? (eva.spi >= 1 ? 'at or ahead of plan' : 'behind plan') : 'not started'} />
        <Metric label="CPI (cost)" value={started && eva.ac > 0 ? num(eva.cpi, 2) : '—'} hint={started && eva.ac > 0 ? (eva.cpi >= 1 ? 'under budget' : 'over budget') : 'no spending yet'} />
        <Metric label="Cost at completion" value={money(started && eva.ac > 0 ? eva.eac : estimate.budget, true)} hint="EAC = BAC / CPI" />
        <Metric label="Budget (BAC)" value={money(estimate.budget, true)} hint="Labour budget from the estimate" />
      </div>
    </ChartCard>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div>
      <div className="muted small">{label}</div>
      <div className="num" style={{ fontSize: '1.35rem', fontWeight: 700 }}>
        {value}
      </div>
      <div className="small muted">{hint}</div>
    </div>
  );
}

function DeadlineCard({ project, estimate }: Props) {
  const nominal = estimate.duration;
  const E = estimate.final.value.effort;
  const [deadline, setDeadline] = useState(project.deadline);
  const r = compressSchedule(E, nominal, deadline);
  const from = Math.max(0.5, Math.min(nominal * 0.5, project.deadline * 0.9));
  const to = nominal * 1.4;
  const curve = useMemo(() => compressionCurve(E, nominal, from, to, 70), [E, nominal, from, to]);
  return (
    <ChartCard
      title="Deadline feasibility"
      subtitle={`Nominal schedule ${num(nominal, 1)} months. Shorter costs more effort.`}
      steps={r.steps}
      explain={{ topic: 'compression', context: { nominal, deadline, feasibility: r.value.feasibility } }}
      extra={<StatusBadge tone={feasibilityTone(r.value.feasibility)}>{r.value.feasibility}</StatusBadge>}
    >
      <LineCurve
        points={curve.map((p) => ({ x: p.t, y: p.effort }))}
        marker={{ x: Math.min(Math.max(deadline, from), to), y: r.value.effort, label: `${num(deadline, 1)} mo · ${num(r.value.effort, 0)} PM` }}
        zones={[{ from, to: nominal * IMPOSSIBLE_RATIO, label: 'Impossible zone', color: 'rgba(180,35,24,0.10)' }]}
        xLabel="Schedule (months)"
        yLabel="Effort (PM)"
        yMax={E * 3.2}
        ariaLabel={`Effort versus schedule. At ${num(deadline, 1)} months: ${r.value.feasibility}, ${num(r.value.effort, 0)} person-months`}
      />
      <div style={{ marginTop: 12 }}>
        <Slider label="Deadline" value={deadline} min={1} max={Math.ceil(to)} step={0.5} onChange={setDeadline} display={(v) => `${v} months`} />
        <p className="small muted" style={{ marginTop: 6 }}>
          {r.value.feasibility === 'On track'
            ? 'No compression needed.'
            : r.value.feasibility === 'Compressed'
              ? `Needs ${num(r.value.extraEffortPercent, 0)}% more effort (${num(r.value.effort, 0)} PM).`
              : `Below ${pct(IMPOSSIBLE_RATIO)} of the nominal schedule. No amount of people makes this realistic.`}
        </p>
      </div>
    </ChartCard>
  );
}

const QUESTIONS = ['Why is P80 higher than P50?', 'What if we add 2 people?', 'Which risk should we tackle first?'] as const;

/** Canned AI answers. Every number comes from the engine; the AI only words it. */
function AssistantPanel({ project, estimate }: Props) {
  const [q, setQ] = useState<(typeof QUESTIONS)[number] | null>(null);
  const answer = (() => {
    if (q === QUESTIONS[0]) {
      const risks = estimate.riskRegister.total;
      return `P50 is ${money(estimate.simulation.p50)}: half of the 2,000 simulated outcomes cost less. P80 is ${money(estimate.simulation.p80)}, ${money(estimate.simulation.p80 - estimate.simulation.p50)} more, because size can grow up to 35%, ratings can be off by about 10%, and risks worth ${money(risks)} in expected exposure may happen. Budgeting at P80 gives you an 80% chance of staying within budget.`;
    }
    if (q === QUESTIONS[1]) {
      const n = Math.max(1, Math.round(estimate.team));
      const before = communicationChannels(n).value;
      const after = communicationChannels(n + 2).value;
      const shorter = estimate.final.value.effort / (estimate.team + 2);
      const r = compressSchedule(estimate.final.value.effort, estimate.duration, shorter);
      return `Going from ${n} to ${n + 2} people raises communication channels from ${before} to ${after}. Simply dividing effort would suggest ${num(shorter, 1)} months, but that is ${pct(shorter / estimate.duration)} of the nominal ${num(estimate.duration, 1)} months, which the schedule model rates "${r.value.feasibility}" and needs about ${num(r.value.effort, 0)} PM instead of ${num(estimate.final.value.effort, 0)}. Adding people mid-project usually helps less than expected (Brooks's law).`;
    }
    if (q === QUESTIONS[2]) {
      const top = estimate.riskRegister.rows[0];
      return top
        ? `"${top.name}" has the largest exposure: ${pct(top.probability)} × ${money(top.cost)} = ${money(top.exposure)}. Reducing its probability or impact gives the biggest drop in expected cost. Spend on it only if the reduction is worth more than it costs (risk leverage > 1).`
        : 'This project has no risks recorded yet. Add some on the Risks tab.';
    }
    return null;
  })();
  return (
    <Card className="ai-panel">
      <div className="card-head">
        <div>
          <span className="ai-label">AI assistant (demo)</span>
          <h2>Ask about {project.name}</h2>
          <p className="muted small">Answers use this project's calculated numbers. The assistant never does the maths itself.</p>
        </div>
      </div>
      <div className="qa">
        <div className="row">
          {QUESTIONS.map((x) => (
            <button key={x} className="btn btn-ai q" aria-pressed={q === x} onClick={() => setQ(x)}>
              {x}
            </button>
          ))}
        </div>
        {answer && (
          <div className="explain" role="status" style={{ marginTop: 0 }}>
            <strong>{q}</strong>
            <p>{answer}</p>
          </div>
        )}
      </div>
    </Card>
  );
}
