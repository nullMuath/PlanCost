import { useMemo } from 'react';
import { FP_TYPES, type FpType, type ProjectEstimate } from '../../engine';
import type { StoredProject } from '../../data/store';
import { ForecastFan } from '../../components/charts/ForecastFan';
import { Timeline } from '../../components/charts/Timeline';
import { ChartCard, KpiCard } from '../../components/ui';
import { money, num, pct, people } from '../../components/format';
import { attention, verdict } from '../../components/verdict';
import { businessReturn, health, isStarted, waysOut } from '../../report/report';
import type { TabId } from './tabs';

const PART_NAMES: Record<FpType, string> = {
  EI: 'Things people enter or change',
  EO: 'Reports and messages',
  EQ: 'Searches and views',
  ILF: 'Kinds of data it keeps',
  EIF: 'Other systems it uses',
};
const HEALTH_TABS: Record<string, TabId> = { Time: 'plan', Cost: 'progress', Risk: 'risks', Estimate: 'estimate' };

/** The project on one page: the answer and what to do, then time, money, scope, risk and return. */
export function OverviewTab({ project, estimate, onOpen }: { project: StoredProject; estimate: ProjectEstimate; onOpen: (tab: TabId) => void }) {
  const v = verdict(project, estimate);
  const todo = attention(project, estimate);
  const ways = useMemo(() => waysOut(project, estimate), [project, estimate]);
  const gain = businessReturn(project, estimate);
  const started = isStarted(estimate);
  /** The work fits, but a small delay would break the deadline. */
  const close = !started && v.tone === 'good';
  const { timeline: t, riskRegister: risks, budget } = estimate;
  const { p50, p80 } = estimate.simulation;
  const pace = [
    { label: 'Time used', value: t.elapsed / estimate.duration, note: `${num(t.elapsed)} of ${num(estimate.duration)} months`, color: 'var(--chart-grey)' },
    { label: 'Work done', value: t.eva.percentComplete, note: `worth ${money(t.eva.ev, true)}`, color: 'var(--chart-1)' },
    { label: 'Money spent', value: t.eva.ac / budget, note: `${money(t.eva.ac, true)} of ${money(budget, true)}`, color: 'var(--forecast)' },
  ];
  const most = Math.max(1, ...pace.map((b) => b.value));
  const { annualBenefit, annualOperating, years } = project.economics;

  return (
    <>
      <div className="brief">
        <div className={`verdict ${v.tone}`}>
          <p className="big">{v.headline}</p>
          <p className="muted" style={{ maxWidth: '62ch' }}>
            {v.detail}
          </p>
          {ways.length > 0 && (!started || v.tone !== 'good') && (
            <>
              <p style={{ marginTop: 10, fontWeight: 640 }}>{close && `There is little slack: a ${pct(estimate.deadlineProbability.value.probability)} chance of meeting the deadline. `}
                {ways.length > 1 ? 'Either of these' : 'This'} would give the plan {close ? 'a better' : 'a fair'} chance:</p>
              <ul className="ways" style={{ marginTop: 0 }}>
                {ways.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        {todo.length > 0 && (
          <section className="next">
            <h2>What to do next</h2>
            <ul className="attention">
              {todo.map((a) => (
                <li key={a.text}>
                  <button type="button" onClick={() => onOpen(a.tab)}>
                    <span className={`status-dot ${a.tone}`} aria-hidden="true" />
                    <span>{a.text}</span>
                    <b>{a.action}</b>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="vitals" role="group" aria-label="Project health">
        {health(project, estimate).map((h) => (
          <button key={h.area} type="button" className={h.tone} onClick={() => onOpen(HEALTH_TABS[h.area])}>
            <span>{h.area}</span>
            <b>{h.word}</b>
            <small>{h.detail}</small>
          </button>
        ))}
      </div>

      <ChartCard
        title={started ? `Plan against reality: ${t.status.label.toLowerCase()}` : 'The plan'}
        subtitle={started ? 'Good when the work done is ahead of the time used and the money spent.' : `${t.phases.length} phases over ${num(estimate.duration)} months. Work has not started.`}
        explain={{
          topic: 'timeline',
          context: { plan: t.plannedDuration, elapsed: t.elapsed, done: t.doneMonths, status: t.status.label, forecast: Number.isFinite(t.forecastFinish) ? t.forecastFinish : 'unknown', deadline: t.deadline },
        }}
        steps={[
          {
            label: 'Forecast finish',
            formula: 'plan ÷ SPI, where SPI = earned value ÷ planned value',
            substituted: t.eva.spi > 0 && started ? `${num(t.plannedDuration)} ÷ ${num(t.eva.spi, 2)}` : 'no work is finished yet, so the plan is used',
            result: t.forecastFinish,
            unit: 'months',
          },
        ]}
      >
        {started && (
          <div className="pace">
            {pace.map((b) => (
              <div key={b.label}>
                <span>{b.label}</span>
                <div className="bar">
                  <i style={{ width: `${(b.value / most) * 100}%`, background: b.color }} />
                  {most > 1 && <u style={{ left: `${100 / most}%` }} />}
                </div>
                <strong className="num">{pct(b.value)}</strong>
                <small>{b.note}</small>
              </div>
            ))}
          </div>
        )}
        <Timeline model={t} />
      </ChartCard>

      <div className="summary">
        <ChartCard
          title="Where the cost may land"
          subtitle="The dots follow 2,000 simulated totals: the denser, the more likely. Colour runs from today to the finish."
          explain={{ topic: 'scurve', context: { p50, p80 } }}
          steps={[
            {
              label: 'Simulation',
              formula: 'cost = E × size^b × noise × rate + Σ risks that occur',
              substituted: `E ${num(estimate.final.value.effort)} PM, size ~ tri(0.85, 1, 1.35), noise ~ U(0.90, 1.12), rate ${money(project.rate)}`,
              result: p50,
              unit: '$ (P50)',
            },
          ]}
        >
          <ForecastFan
            simulation={estimate.simulation}
            duration={estimate.duration}
            deadline={project.deadline}
            spent={started ? { elapsed: project.progress.elapsed, cost: project.progress.actualCost } : undefined}
            height={300}
          />
        </ChartCard>
        <div className="figures">
          <KpiCard label="Most likely cost" value={money(p50, true)} sub={`80% sure under ${money(p80, true)}`} />
          <KpiCard label="Duration" value={`${num(estimate.duration)} months`} sub={`Deadline in ${num(project.deadline)} months`} />
          <KpiCard label="Team" value={people(estimate.team)} sub="Average over the project" />
          <KpiCard label="Effort" value={`${num(estimate.final.value.effort)} PM`} sub={`Person-months. Methods agree ${pct(estimate.final.value.agreement)}`} />
        </div>
      </div>

      <div className="grid grid-2" style={{ gap: 20, alignItems: 'start' }}>
        <section className="card">
          <h2>What is being built</h2>
          <p className="muted">
            {num(estimate.fp.value.fp, 0)} function points, about {num(estimate.kloc, 1)} thousand lines of {project.language}.
          </p>
          <ul className="parts">
            {FP_TYPES.filter((type) => project.counts[type] > 0).map((type) => {
              const part = project.parts?.[type];
              const items = Array.isArray(part?.items) ? part.items : [];
              const note = items.length ? `${items.slice(0, 4).join(', ')}${items.length > 4 ? ` and ${items.length - 4} more` : ''}` : project.evidence?.[type];
              return (
                <li key={type}>
                  <span className="n num">{project.counts[type]}</span>
                  <strong>{part?.label ?? PART_NAMES[type]}</strong>
                  {note && <p>{note}</p>}
                </li>
              );
            })}
          </ul>
          <button type="button" className="btn btn-sm card-link" onClick={() => onOpen('estimate')}>
            See how it was sized
          </button>
        </section>

        <div className="side">
          <section className="card">
            <h2>Biggest risks</h2>
            {risks.rows.length === 0 ? (
              <p className="muted">None are recorded yet, so the cost range is too optimistic.</p>
            ) : (
              <>
                <p className="muted">
                  {risks.rows.length === 1 ? 'One risk is' : `${risks.rows.length} risks are`} recorded, worth {money(risks.total, true)} on average.
                </p>
                <ol className="top-risks">
                  {risks.rows.slice(0, 3).map((r) => (
                    <li key={r.id}>
                      <div className="line">
                        <span>{r.name}</span>
                        <strong className="num">{money(r.exposure, true)}</strong>
                      </div>
                      <div className="bar">
                        <i style={{ width: `${risks.rows[0].exposure > 0 ? (r.exposure / risks.rows[0].exposure) * 100 : 0}%` }} />
                      </div>
                      <small className="muted">
                        {pct(r.probability)} likely, {money(r.cost, true)} if it happens
                      </small>
                    </li>
                  ))}
                </ol>
              </>
            )}
            <button type="button" className="btn btn-sm card-link" onClick={() => onOpen('risks')}>
              {risks.rows.length ? 'Open risks' : 'Add risks'}
            </button>
          </section>

          <section className="card">
            <h2>Is it worth it?</h2>
            {gain ? (
              <>
                <p className="muted">
                  Brings in {money(annualBenefit, true)} a year and costs {money(annualOperating, true)} a year to run. Over {years} years it {gain.npv >= 0 ? 'pays off' : 'loses money'}.
                </p>
                <div className="figures" style={{ marginTop: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))' }}>
                  <KpiCard label="Value today" value={money(gain.npv, true)} sub="NPV" />
                  <KpiCard label="Return" value={`${num(gain.roi, 0)}%`} sub="ROI" />
                  <KpiCard label="Pays back in" value={gain.payback.fractional === null ? 'Never' : `${num(gain.payback.fractional)} yrs`} sub="After delivery" />
                </div>
              </>
            ) : (
              <p className="muted">Enter what the project earns or saves each year to see whether it pays off.</p>
            )}
            <button type="button" className="btn btn-sm card-link" onClick={() => onOpen('economics')}>
              {gain ? 'Open economics' : 'Enter benefit'}
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
