import { useMemo, useState } from 'react';
import { IMPOSSIBLE_RATIO, communicationChannels, compressSchedule, compressionCurve, pathProbability, type ProjectEstimate } from '../../engine';
import { updateProject, type StoredProject } from '../../data/store';
import { ChartCard, Segmented, Slider, StatusBadge, feasibilityTone } from '../../components/ui';
import { LineCurve } from '../../components/charts/LineCurve';
import { toast, useChangedView } from '../../components/uiState';
import { Gantt } from '../../components/charts/Gantt';
import { Gauge } from '../../components/charts/Gauge';
import { NetworkGraph } from '../../components/charts/NetworkGraph';
import { num, pct } from '../../components/format';

interface Props {
  project: StoredProject;
  estimate: ProjectEstimate;
}

type View = 'deadline' | 'schedule' | 'team';

export function PlanTab({ project, estimate }: Props) {
  const [view, setView] = useState<View>('deadline');
  useChangedView<View>('plan', { deadline: 'deadline' }, setView);
  return (
    <>
      <Segmented
        label="Plan view"
        value={view}
        onChange={setView}
        options={[
          { id: 'deadline', label: 'Deadline' },
          { id: 'schedule', label: 'Schedule' },
          { id: 'team', label: 'Team size' },
        ]}
      />
      {view === 'deadline' && <DeadlineView key={project.deadline} project={project} estimate={estimate} />}
      {view === 'schedule' && <ScheduleView project={project} estimate={estimate} />}
      {view === 'team' && <TeamView project={project} estimate={estimate} />}
    </>
  );
}

/** Move the deadline and see what it costs and how likely it is. */
function DeadlineView({ project, estimate }: Props) {
  const nominal = estimate.duration;
  const E = estimate.final.value.effort;
  const [deadline, setDeadline] = useState(project.deadline);
  const r = compressSchedule(E, nominal, deadline);
  const critical = estimate.pertTasks.filter((t) => estimate.cpm.criticalPath.includes(t.id));
  const chance = pathProbability(critical, deadline);
  const p = chance.value;
  const from = Math.max(0.5, Math.min(nominal * 0.5, project.deadline * 0.9));
  const to = nominal * 1.4;
  const curve = useMemo(() => compressionCurve(E, nominal, from, to, 70), [E, nominal, from, to]);
  return (
    <>
      <section className="card" data-field="deadline">
        <div className="row" style={{ gap: 24, alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 300px' }}>
            <Slider label="Deadline to test" value={deadline} min={1} max={Math.ceil(Math.max(to * 1.2, project.deadline))} step={0.5} onChange={setDeadline} display={(v) => `${v} months`} />
          </div>
          <button className="btn btn-primary" disabled={deadline === project.deadline} onClick={() => toast('Deadline saved', updateProject(project.id, { deadline }))}>
            Save as the deadline
          </button>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          {r.value.feasibility === 'On track'
            ? `No compression needed: the work takes about ${num(nominal)} months.`
            : r.value.feasibility === 'Compressed'
              ? `Possible with ${num(r.value.extraEffortPercent, 0)}% more effort (${num(r.value.effort, 0)} person-months instead of ${num(E, 0)}).`
              : `Below ${pct(IMPOSSIBLE_RATIO)} of the ${num(nominal)} months the work needs. No amount of people makes this realistic.`}
        </p>
      </section>
      <div className="grid grid-2">
        <ChartCard
          title="What a shorter schedule costs"
          subtitle={`The normal schedule is ${num(nominal)} months. Shorter costs more effort.`}
          steps={r.steps}
          explain={{ topic: 'compression', context: { nominal, deadline, feasibility: r.value.feasibility } }}
          extra={<StatusBadge tone={feasibilityTone(r.value.feasibility)}>{r.value.feasibility}</StatusBadge>}
        >
          <LineCurve
            points={curve.map((c) => ({ x: c.t, y: c.effort }))}
            marker={{ x: Math.min(Math.max(deadline, from), to), y: r.value.effort, label: r.value.feasibility === 'Impossible' ? `${num(deadline)} mo, not realistic` : `${num(deadline)} mo, ${num(r.value.effort, 0)} PM` }}
            zones={[{ from, to: Math.max(from, nominal * IMPOSSIBLE_RATIO), label: 'Impossible zone', color: 'color-mix(in srgb, var(--bad) 12%, transparent)' }]}
            xLabel="Schedule (months)"
            yLabel="Effort (PM)"
            yMax={E * 3.2}
            ariaLabel={`Effort versus schedule. At ${num(deadline)} months: ${r.value.feasibility}${r.value.feasibility === 'Impossible' ? '' : `, ${num(r.value.effort, 0)} person-months`}`}
          />
        </ChartCard>
        <ChartCard title="Chance of meeting it (PERT)" subtitle="Each critical task: O = 0.8 × plan, M = plan, P = 1.6 × plan." steps={chance.steps}>
          <Gauge value={p.probability} label={`Finish by month ${deadline}`} />
          <p className="small muted num" style={{ textAlign: 'center' }}>
            Expected {num(p.expected)} months, σ {num(p.sigma, 2)}.
          </p>
        </ChartCard>
      </div>
    </>
  );
}

function ScheduleView({ project, estimate }: Props) {
  const p = estimate.deadlineProbability.value;
  const critical = estimate.cpm.tasks.filter((t) => t.critical).map((t) => t.name);
  return (
    <ChartCard
      title="Schedule (Gantt) with critical path"
      subtitle={`Months from start. Critical path: ${critical.join(' → ')}.`}
      explain={{ topic: 'gantt', context: { duration: estimate.cpm.duration, probability: p.probability * 100 } }}
    >
      <Gantt tasks={estimate.cpm.tasks} deadline={project.deadline} />
      <div className="legend">
        <span><i style={{ background: 'var(--chart-1)' }} /> Critical (no slack)</span>
        <span><i style={{ background: 'var(--chart-grey)' }} /> Has slack</span>
        <span><i style={{ background: 'var(--track)' }} /> Slack available</span>
        <span><i style={{ background: 'var(--bad)' }} /> Deadline</span>
      </div>
      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table>
          <thead>
            <tr>
              <th>Task</th>
              <th className="num">Duration</th>
              <th className="num">ES</th>
              <th className="num">EF</th>
              <th className="num">LS</th>
              <th className="num">LF</th>
              <th className="num">Slack</th>
            </tr>
          </thead>
          <tbody>
            {estimate.cpm.tasks.map((t) => (
              <tr key={t.id}>
                <td>
                  {t.critical ? <strong>{t.name}</strong> : t.name}
                  {t.critical && <span className="muted small"> (critical)</span>}
                </td>
                {[t.duration, t.es, t.ef, t.ls, t.lf, t.slack].map((v, i) => (
                  <td key={i} className="num">
                    {num(v, 2)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}

function TeamView({ estimate }: Props) {
  const nominalTeam = Math.max(1, Math.round(estimate.team));
  const [team, setTeam] = useState(nominalTeam);
  const channels = communicationChannels(team);
  return (
    <ChartCard
      title="Team size and communication"
      subtitle={`Nominal team ≈ ${nominalTeam}. Every pair of people is a channel.`}
      steps={channels.steps}
      explain={{ topic: 'team', context: { n: team, channels: channels.value } }}
    >
      <NetworkGraph n={team} />
      <Slider label="Team size" value={team} min={1} max={Math.max(20, nominalTeam * 2)} onChange={setTeam} display={(v) => `${v} people, ${communicationChannels(v).value} channels`} />
    </ChartCard>
  );
}
