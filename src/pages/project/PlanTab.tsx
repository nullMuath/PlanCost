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
import { arrow, say, sayx, tr } from '../../i18n';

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
        label={say('Plan view')}
        value={view}
        onChange={setView}
        options={[
          { id: 'deadline', label: say('Deadline') },
          { id: 'schedule', label: say('Schedule') },
          { id: 'team', label: say('Team size') },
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
            <Slider label={say('Deadline to test')} value={deadline} min={1} max={Math.ceil(Math.max(to * 1.2, project.deadline))} step={0.5} onChange={setDeadline} display={(v) => say('{0} months', v)} />
          </div>
          <button className="btn btn-primary" disabled={deadline === project.deadline} onClick={() => toast(say('Deadline saved'), updateProject(project.id, { deadline }))}>{say('Save as the deadline')}</button>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          {r.value.feasibility === 'On track'
            ? say('No compression needed: the work takes about {0} months.', num(nominal))
            : r.value.feasibility === 'Compressed'
              ? say('Possible with {0}% more effort ({1} person-months instead of {2}).', num(r.value.extraEffortPercent, 0), num(r.value.effort, 0), num(E, 0))
              : say('Below {0} of the {1} months the work needs. No amount of people makes this realistic.', pct(IMPOSSIBLE_RATIO), num(nominal))}
        </p>
      </section>
      <div className="grid grid-2">
        <ChartCard
          title={say('What a shorter schedule costs')}
          subtitle={say('The normal schedule is {0} months. Shorter costs more effort.', num(nominal))}
          steps={r.steps}
          explain={{ topic: 'compression', context: { nominal, deadline, feasibility: r.value.feasibility } }}
          extra={<StatusBadge tone={feasibilityTone(r.value.feasibility)}>{tr(r.value.feasibility)}</StatusBadge>}
        >
          <LineCurve
            points={curve.map((c) => ({ x: c.t, y: c.effort }))}
            marker={{ x: Math.min(Math.max(deadline, from), to), y: r.value.effort, label: r.value.feasibility === 'Impossible' ? say('{0} mo, not realistic', num(deadline)) : say('{0} mo, {1} PM', num(deadline), num(r.value.effort, 0)) }}
            zones={[{ from, to: Math.max(from, nominal * IMPOSSIBLE_RATIO), label: say('Impossible zone'), color: 'color-mix(in srgb, var(--bad) 12%, transparent)' }]}
            xLabel={say('Schedule (months)')}
            yLabel={say('Effort (PM)')}
            yMax={E * 3.2}
            ariaLabel={r.value.feasibility === 'Impossible' ? say('Effort versus schedule. At {0} months: {1}', num(deadline), tr(r.value.feasibility)) : say('Effort versus schedule. At {0} months: {1}, {2} person-months', num(deadline), tr(r.value.feasibility), num(r.value.effort, 0))}
          />
        </ChartCard>
        <ChartCard title={say('Chance of meeting it (PERT)')} subtitle={say('Each critical task: O = 0.8 × plan, M = plan, P = 1.6 × plan.')} steps={chance.steps}>
          <Gauge value={p.probability} label={say('Finish by month {0}', deadline)} />
          <p className="small muted num" style={{ textAlign: 'center' }}>{say('Expected {0} months, σ {1}.', num(p.expected), num(p.sigma, 2))}</p>
        </ChartCard>
      </div>
    </>
  );
}

function ScheduleView({ project, estimate }: Props) {
  const p = estimate.deadlineProbability.value;
  const critical = estimate.cpm.tasks.filter((t) => t.critical).map((t) => tr(t.name));
  return (
    <ChartCard
      title={say('Schedule (Gantt) with critical path')}
      subtitle={say('Months from start. Critical path: {0}.', critical.join(` ${arrow()} `))}
      explain={{ topic: 'gantt', context: { duration: estimate.cpm.duration, probability: p.probability * 100 } }}
    >
      <Gantt tasks={estimate.cpm.tasks} deadline={project.deadline} />
      <div className="legend">
        <span>{sayx('{0} Critical (no slack)', <i style={{ background: 'var(--chart-1)' }} />)}</span>
        <span>{sayx('{0} Has slack', <i style={{ background: 'var(--chart-grey)' }} />)}</span>
        <span>{sayx('{0} Slack available', <i style={{ background: 'var(--track)' }} />)}</span>
        <span>{sayx('{0} Deadline', <i style={{ background: 'var(--bad)' }} />)}</span>
      </div>
      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table>
          <thead>
            <tr>
              <th>{say('Task')}</th>
              <th className="num">{say('Duration')}</th>
              <th className="num">{say('ES')}</th>
              <th className="num">{say('EF')}</th>
              <th className="num">{say('LS')}</th>
              <th className="num">{say('LF')}</th>
              <th className="num">{say('Slack')}</th>
            </tr>
          </thead>
          <tbody>
            {estimate.cpm.tasks.map((t) => (
              <tr key={t.id}>
                <td>
                  {t.critical ? <strong>{tr(t.name)}</strong> : tr(t.name)}
                  {t.critical && <span className="muted small">{' '}{say('(critical)')}</span>}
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
      title={say('Team size and communication')}
      subtitle={say('Nominal team ≈ {0}. Every pair of people is a channel.', nominalTeam)}
      steps={channels.steps}
      explain={{ topic: 'team', context: { n: team, channels: channels.value } }}
    >
      <NetworkGraph n={team} />
      <Slider label={say('Team size')} value={team} min={1} max={Math.max(20, nominalTeam * 2)} onChange={setTeam} display={(v) => v === 1 ? say('1 person, no channels') : v === 2 ? say('2 people, 1 channel') : say('{0} people, {1} channels', v, communicationChannels(v).value)} />
    </ChartCard>
  );
}
