import { useMemo } from 'react';
import { FP_TYPES, type FpType, type ProjectEstimate } from '../../engine';
import type { StoredProject } from '../../data/store';
import { ForecastFan } from '../../components/charts/ForecastFan';
import { Timeline } from '../../components/charts/Timeline';
import { ChartCard, KpiCard } from '../../components/ui';
import { money, num, pct, people } from '../../components/format';
import { attention, verdict } from '../../components/verdict';
import { businessReturn, health, isStarted, waysOut, type Health } from '../../report/report';
import type { TabId } from './tabs';
import { getLang, list, mark, say, tr } from '../../i18n';

const PART_NAMES: Record<FpType, string> = {
  EI: mark('Things people enter or change'),
  EO: mark('Reports and messages'),
  EQ: mark('Searches and views'),
  ILF: mark('Kinds of data it keeps'),
  EIF: mark('Other systems it uses'),
};
const HEALTH_TABS: Record<Health['id'], TabId> = { time: 'plan', cost: 'progress', risk: 'risks', estimate: 'estimate' };

/** The project on one page: the answer and what to do, then time, money, scope, risk and return. */
export function OverviewTab({ project, estimate, onOpen }: { project: StoredProject; estimate: ProjectEstimate; onOpen: (tab: TabId) => void }) {
  const v = verdict(project, estimate);
  const todo = attention(project, estimate);
  const ways = useMemo(() => waysOut(project, estimate), [project, estimate, getLang()]);
  const gain = businessReturn(project, estimate);
  const started = isStarted(estimate);
  /** The work fits, but a small delay would break the deadline. */
  const close = !started && v.tone === 'good';
  const { timeline: t, riskRegister: risks, budget } = estimate;
  const { p50, p80 } = estimate.simulation;
  const pace = [
    { label: say('Time used'), value: t.elapsed / estimate.duration, note: say('{0} of {1} months', num(t.elapsed), num(estimate.duration)), color: 'var(--chart-grey)' },
    { label: say('Work done'), value: t.eva.percentComplete, note: say('worth {0}', money(t.eva.ev, true)), color: 'var(--chart-1)' },
    { label: say('Money spent'), value: t.eva.ac / budget, note: say('{0} of {1}', money(t.eva.ac, true), money(budget, true)), color: 'var(--forecast)' },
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
              <p style={{ marginTop: 10, fontWeight: 640 }}>
                {close && `${say('There is little slack: a {0} chance of meeting the deadline.', pct(estimate.deadlineProbability.value.probability))} `}
                {close
                  ? ways.length > 1 ? say('Either of these would give the plan a better chance:') : say('This would give the plan a better chance:')
                  : ways.length > 1 ? say('Either of these would give the plan a fair chance:') : say('This would give the plan a fair chance:')}
              </p>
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
            <h2>{say('What to do next')}</h2>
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

      <div className="vitals" role="group" aria-label={say('Project health')}>
        {health(project, estimate).map((h) => (
          <button key={h.area} type="button" className={h.tone} onClick={() => onOpen(HEALTH_TABS[h.id])}>
            <span>{h.area}</span>
            <b>{h.word}</b>
            <small>{h.detail}</small>
          </button>
        ))}
      </div>

      <ChartCard
        title={started ? say('Plan against reality: {0}', tr(t.status.label).toLowerCase()) : say('The plan')}
        subtitle={started ? say('Good when the work done is ahead of the time used and the money spent.') : say('{0} phases over {1} months. Work has not started.', t.phases.length, num(estimate.duration))}
        explain={{
          topic: 'timeline',
          context: { plan: t.plannedDuration, elapsed: t.elapsed, done: t.doneMonths, status: t.status.label, forecast: Number.isFinite(t.forecastFinish) ? t.forecastFinish : say('unknown'), deadline: t.deadline },
        }}
        steps={[
          {
            label: say('Forecast finish'),
            formula: say('plan ÷ SPI, where SPI = earned value ÷ planned value'),
            substituted: t.eva.spi > 0 && started ? `${num(t.plannedDuration)} ÷ ${num(t.eva.spi, 2)}` : say('no work is finished yet, so the plan is used'),
            result: t.forecastFinish,
            unit: say('months'),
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
                  {most > 1 && <u style={{ insetInlineStart: `${100 / most}%` }} />}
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
          title={say('Where the cost may land')}
          subtitle={say('The dots follow 2,000 simulated totals: the denser, the more likely. Colour runs from today to the finish.')}
          explain={{ topic: 'scurve', context: { p50, p80 } }}
          steps={[
            {
              label: say('Simulation'),
              formula: say('cost = E × size^b × noise × rate + Σ risks that occur'),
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
          <KpiCard label={say('Most likely cost')} value={money(p50, true)} sub={say('80% sure under {0}', money(p80, true))} />
          <KpiCard label={say('Duration')} value={say('{0} months', num(estimate.duration))} sub={say('Deadline in {0} months', num(project.deadline))} />
          <KpiCard label={say('Team')} value={people(estimate.team)} sub={say('Average over the project')} />
          <KpiCard label={say('Effort')} value={say('{0} PM', num(estimate.final.value.effort))} sub={say('Person-months. Methods agree {0}', pct(estimate.final.value.agreement))} />
        </div>
      </div>

      <div className="grid grid-2" style={{ gap: 20, alignItems: 'start' }}>
        <section className="card">
          <h2>{say('What is being built')}</h2>
          <p className="muted">
            {say('{0} function points, about {1} thousand lines of {2}.', num(estimate.fp.value.fp, 0), num(estimate.kloc, 1), tr(project.language))}</p>
          <ul className="parts">
            {FP_TYPES.filter((type) => project.counts[type] > 0).map((type) => {
              const part = project.parts?.[type];
              const items = Array.isArray(part?.items) ? part.items : [];
              const note = items.length ? items.length > 4 ? say('{0} and {1} more', list(items.slice(0, 4)), items.length - 4) : list(items) : project.evidence?.[type];
              return (
                <li key={type}>
                  <span className="n num">{project.counts[type]}</span>
                  <strong>{part?.label ?? tr(PART_NAMES[type])}</strong>
                  {note && <p>{note}</p>}
                </li>
              );
            })}
          </ul>
          <button type="button" className="btn btn-sm card-link" onClick={() => onOpen('estimate')}>{say('See how it was sized')}</button>
        </section>

        <div className="side">
          <section className="card">
            <h2>{say('Biggest risks')}</h2>
            {risks.rows.length === 0 ? (
              <p className="muted">{say('None are recorded yet, so the cost range is too optimistic.')}</p>
            ) : (
              <>
                <p className="muted">
                  {risks.rows.length === 1 ? say('One risk is recorded, worth {0} on average.', money(risks.total, true)) : say('{0} risks are recorded, worth {1} on average.', risks.rows.length, money(risks.total, true))}</p>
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
                        {say('{0} likely, {1} if it happens', pct(r.probability), money(r.cost, true))}</small>
                    </li>
                  ))}
                </ol>
              </>
            )}
            <button type="button" className="btn btn-sm card-link" onClick={() => onOpen('risks')}>
              {risks.rows.length ? say('Open risks') : say('Add risks')}
            </button>
          </section>

          <section className="card">
            <h2>{say('Is it worth it?')}</h2>
            {gain ? (
              <>
                <p className="muted">{gain.npv >= 0 ? say('Brings in {0} a year and costs {1} a year to run. Over {2} years it pays off.', money(annualBenefit, true), money(annualOperating, true), years) : say('Brings in {0} a year and costs {1} a year to run. Over {2} years it loses money.', money(annualBenefit, true), money(annualOperating, true), years)}</p>
                <div className="figures" style={{ marginTop: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))' }}>
                  <KpiCard label={say('Value today')} value={money(gain.npv, true)} sub={say('NPV')} />
                  <KpiCard label={say('Return')} value={pct(gain.roi / 100)} sub={say('ROI')} />
                  <KpiCard label={say('Pays back in')} value={gain.payback.fractional === null ? say('Never') : say('{0} yrs', num(gain.payback.fractional))} sub={say('After delivery')} />
                </div>
              </>
            ) : (
              <p className="muted">{say('Enter what the project earns or saves each year to see whether it pays off.')}</p>
            )}
            <button type="button" className="btn btn-sm card-link" onClick={() => onOpen('economics')}>
              {gain ? say('Open economics') : say('Enter benefit')}
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
