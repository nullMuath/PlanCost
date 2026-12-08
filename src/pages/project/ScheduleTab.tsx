import { useState } from 'react';
import { communicationChannels, type ProjectEstimate, type ProjectInput } from '../../engine';
import { ChartCard, Slider } from '../../components/ui';
import { Gantt } from '../../components/charts/Gantt';
import { Gauge } from '../../components/charts/Gauge';
import { NetworkGraph } from '../../components/charts/NetworkGraph';
import { num, pct } from '../../components/format';

interface Props {
  project: ProjectInput;
  estimate: ProjectEstimate;
}

export function ScheduleTab({ project, estimate }: Props) {
  const nominalTeam = Math.max(1, Math.round(estimate.team));
  const [team, setTeam] = useState(nominalTeam);
  const channels = communicationChannels(team);
  const p = estimate.deadlineProbability.value;
  const critical = estimate.cpm.tasks.filter((t) => t.critical).map((t) => t.name);
  return (
    <>
      <ChartCard
        title="Schedule (Gantt) with critical path"
        subtitle={`Months from start. Critical path: ${critical.join(' → ')}.`}
        explain={{ topic: 'gantt', context: { duration: estimate.cpm.duration, probability: p.probability * 100 } }}
      >
        <Gantt tasks={estimate.cpm.tasks} deadline={project.deadline} />
        <div className="legend">
          <span><i style={{ background: '#1d5bd8' }} /> Critical (no slack)</span>
          <span><i style={{ background: '#9aa1ad' }} /> Has slack</span>
          <span><i style={{ background: '#dfe3e9' }} /> Slack available</span>
          <span><i style={{ background: '#b42318' }} /> Deadline</span>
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
                    {t.critical && <span className="muted small"> · critical</span>}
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
      <div className="grid grid-2">
        <ChartCard
          title="Chance of meeting the deadline (PERT)"
          subtitle="Each critical task: O = 0.8 × plan, M = plan, P = 1.6 × plan."
          steps={estimate.deadlineProbability.steps}
        >
          <Gauge value={p.probability} label={`P(finish ≤ month ${project.deadline})`} />
          <p className="small muted num" style={{ textAlign: 'center' }}>
            Expected {num(p.expected, 1)} months, σ {num(p.sigma, 2)}. Chance: {pct(p.probability)}.
          </p>
        </ChartCard>
        <ChartCard
          title="Team size and communication"
          subtitle={`Nominal team ≈ ${nominalTeam}. Every pair of people is a channel.`}
          steps={channels.steps}
          explain={{ topic: 'team', context: { n: team, channels: channels.value } }}
        >
          <NetworkGraph n={team} />
          <Slider label="Team size" value={team} min={1} max={Math.max(20, nominalTeam * 2)} onChange={setTeam} display={(v) => `${v} people · ${communicationChannels(v).value} channels`} />
        </ChartCard>
      </div>
    </>
  );
}
