import { useState } from 'react';
import { FP_TYPES, FP_TYPE_NAMES, LOC_PER_FP, COCOMO_MODE_LABELS, COST_DRIVERS, RATING_LABELS, driverMultiplier, type ProjectEstimate, type ProjectInput } from '../../engine';
import { AiLabel, Card, ChartCard, FormulaPanel, Segmented } from '../../components/ui';
import { SCurve } from '../../components/charts/SCurve';
import { Bars } from '../../components/charts/Bars';
import { RangeBars } from '../../components/charts/RangeBars';
import { PERSONAS } from '../../ai/mockProvider';
import { money, num, pct } from '../../components/format';
import { useChangedView } from '../../components/uiState';
import { arrow, getLang, list, ltr, say, sayx, tr } from '../../i18n';

interface Props {
  project: ProjectInput;
  estimate: ProjectEstimate;
}

export function EstimateTab({ project, estimate }: Props) {
  const [view, setView] = useState<'result' | 'size' | 'models' | 'panel'>('result');
  useChangedView<typeof view>('estimate', { counts: 'size', drivers: 'models', setup: 'result' }, setView);
  const fp = estimate.fp.value;
  return (
    <>
      <Segmented
        label={say('Estimate view')}
        value={view}
        onChange={setView}
        options={[
          { id: 'result', label: say('Result') },
          { id: 'size', label: say('Size') },
          { id: 'models', label: say('Models') },
          { id: 'panel', label: say('Expert panel') },
        ]}
      />
      {view === 'result' && <Result project={project} estimate={estimate} />}
      {view === 'size' && (<>
      <ChartCard title={say('Function points')} subtitle={say('Average complexity weights. Counts come from the requirements.')} steps={estimate.fp.steps}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{say('Type')}</th>
                <th className="num">{say('Count')}</th>
                <th className="num">{say('Weight')}</th>
                <th className="num">{say('Subtotal')}</th>
                <th>{say('Where it came from')}</th>
              </tr>
            </thead>
            <tbody>
              {FP_TYPES.map((t) => (
                <tr key={t} data-field="counts">
                  <td>
                    <strong>{t}</strong> <span className="muted">{tr(FP_TYPE_NAMES[t])}</span>
                  </td>
                  <td className="num">{project.counts[t]}</td>
                  <td className="num">{fp.weights[t]}</td>
                  <td className="num">{project.counts[t] * fp.weights[t]}</td>
                  <td className="muted small">{project.evidence?.[t] ?? say('Not recorded')}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>{say('Count total')}</td>
                <td />
                <td />
                <td className="num">{fp.countTotal}</td>
                <td className="small muted">{sayx('ΣFi {0} → CAF {1} → {2}', fp.sumFi, num(fp.caf, 2), <strong>{say('{0} FP', num(fp.fp, 1))}</strong>)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </ChartCard>

      <Card>
        <div className="card-head">
          <div>
            <h2>{say('From function points to code size and object points')}</h2>
            <p className="muted small">{say('Each step with your numbers.')}</p>
          </div>
        </div>
        <div className="grid grid-3">
          <div>
            <h3>{say('1. Function points')}</h3>
            <FormulaPanel steps={estimate.fp.steps.slice(-1)} />
          </div>
          <div>
            <h3>{say('2. Lines of code ({0}, {1} LOC/FP)', tr(project.language), LOC_PER_FP[project.language])}</h3>
            <FormulaPanel steps={estimate.loc.steps} />
          </div>
          <div>
            <h3>{say('3. Object points (early-stage view)')}</h3>
            <FormulaPanel steps={estimate.appComposition.steps} />
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>{say('Object points mapped from counts: inputs → medium screens, inquiries → simple screens, outputs → medium reports, one 3GL component per three internal files. Reuse {0}%, productivity rating {1}.', project.reusePercent, project.icase)}</p>
      </Card>

      </>)}
      {view === 'models' && (
      <div className="stack-lg">
        <Card>
          <h2>{say('COCOMO I vs COCOMO II results')}</h2>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>{say('Model')}</th>
                  <th className="num">{say('Effort')}</th>
                  <th className="num">{say('Duration')}</th>
                  <th className="num">{say('Team')}</th>
                  <th className="num">{say('Cost')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{say('COCOMO I Basic ({0})', tr(COCOMO_MODE_LABELS[project.mode]))}</td>
                  <td className="num">{say('{0} PM', num(estimate.basic.value.effort, 1))}</td>
                  <td className="num">{say('{0} mo', num(estimate.basic.value.tdev, 1))}</td>
                  <td className="num">{num(estimate.basic.value.staff, 1)}</td>
                  <td className="num">{money(estimate.basic.value.effort * project.rate, true)}</td>
                </tr>
                <tr>
                  <td>{say('COCOMO I Intermediate (EAF {0})', num(estimate.eaf.value, 3))}</td>
                  <td className="num">{say('{0} PM', num(estimate.intermediate.value.effort, 1))}</td>
                  <td className="num">{say('{0} mo', num(estimate.intermediate.value.tdev, 1))}</td>
                  <td className="num">{num(estimate.intermediate.value.staff, 1)}</td>
                  <td className="num">{money(estimate.intermediate.value.effort * project.rate, true)}</td>
                </tr>
                <tr>
                  <td>{say('COCOMO II Application Composition')}</td>
                  <td className="num">{say('{0} PM', num(estimate.appComposition.value.effort, 1))}</td>
                  <td className="num muted">{say('n/a')}</td>
                  <td className="num muted">{say('n/a')}</td>
                  <td className="num">{money(estimate.appComposition.value.effort * project.rate, true)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <h3 style={{ marginTop: 16 }}>{say('Cost drivers used')}</h3>
          <ul className="small" data-field="drivers" style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>
            {Object.entries(project.drivers).map(([id, r]) => (
              <li key={id}>
                {tr(COST_DRIVERS.find((d) => d.id === id)?.name ?? id)} ({id}): {tr(RATING_LABELS[r])} {arrow()} {ltr(`× ${driverMultiplier(id, r)}`)}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2>{say('How the two models differ')}</h2>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th />
                  <th>{say('COCOMO I (1981)')}</th>
                  <th>{say('COCOMO II (2000)')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{say('Size measure')}</td>
                  <td>{say('KLOC')}</td>
                  <td>{say('Object points, FP or KLOC by stage')}</td>
                </tr>
                <tr>
                  <td>{say('Project types')}</td>
                  <td>{say('Organic, semi-detached, embedded')}</td>
                  <td>{say('Scale factors replace the three modes')}</td>
                </tr>
                <tr>
                  <td>{say('Adjustments')}</td>
                  <td>{say('15 cost drivers (EAF)')}</td>
                  <td>{say('17 drivers + 5 scale factors (post-architecture)')}</td>
                </tr>
                <tr>
                  <td>{say('Best used')}</td>
                  <td>{say('When code size is known')}</td>
                  <td>{say('Early prototyping (App. Composition) to late design')}</td>
                </tr>
                <tr>
                  <td>{say('Reuse')}</td>
                  <td>{say('Not modelled directly')}</td>
                  <td>{say('Reuse % reduces new object points')}</td>
                </tr>
                <tr>
                  <td>{say('Schedule')}</td>
                  <td>{say('Tdev = c × E^d')}</td>
                  <td>{say('Not given by App. Composition')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      )}
      {view === 'panel' && (
      <ChartCard
        title={say('Delphi panel rounds')}
        subtitle={say('{0} simulated experts estimate each task (hours) independently; a task is accepted when the spread is ≤ 25%.', PERSONAS.length)}
        steps={[]}
      >
        <p className="small" style={{ marginBottom: 8 }}>
          <AiLabel>{say('Simulated experts')}</AiLabel>{' '}
          {PERSONAS.map((p) => list([tr(p.name), tr(p.role).toLowerCase()])).join(getLang() === 'ar' ? '؛ ' : '; ')}
        </p>
        {estimate.delphi.map((round, ri) => (
          <div key={ri} className="table-wrap" style={{ marginTop: ri ? 16 : 0 }}>
            <h3 style={{ marginBottom: 6 }}>{say('Round {0}: {1}', ri + 1, round.allAccepted ? say('all tasks accepted') : say('some tasks need another round'))}
            </h3>
            <table>
              <thead>
                <tr>
                  <th>{say('Task')}</th>
                  {PERSONAS.map((p) => (
                    <th key={p.name} className="num">
                      {tr(p.name)}
                    </th>
                  ))}
                  <th className="num">{say('Mean')}</th>
                  <th className="num">{say('Spread')}</th>
                  <th>{say('Result')}</th>
                </tr>
              </thead>
              <tbody>
                {round.tasks.map((t, ti) => (
                  <tr key={t.name}>
                    <td>{tr(t.name)}</td>
                    {round.inputs[ti].estimates.map((e, k) => (
                      <td key={k} className="num">
                        {e}
                      </td>
                    ))}
                    <td className="num">{num(t.mean, 0)}</td>
                    <td className="num">{pct(t.spread)}</td>
                    <td>{t.accepted ? say('✓ Accepted') : say('✗ Discuss again')}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={PERSONAS.length + 1}>{say('Panel effort')}</td>
                  <td className="num" colSpan={3}>
                    {say('{0} h = {1} PM', num(round.totalHours, 0), num(round.effortPm, 1))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ))}
      </ChartCard>
      )}
    </>
  );
}

function Result({ project, estimate }: Props) {
  const { p50, p80, curve } = estimate.simulation;
  return (
    <>
      <ChartCard
        title={say('Methods compared')}
        subtitle={say('Effort in person-months. The dashed line is the final estimate, the average of the solid bars.')}
        steps={estimate.final.steps}
        explain={{ topic: 'methods', context: { final: estimate.final.value.effort, agreement: estimate.final.value.agreement } }}
      >
        <div style={{ maxWidth: 760 }}>
          <Bars
            data={estimate.methods.map((m) => ({ label: m.method, value: m.effort, muted: !m.include, note: m.note }))}
            format={(v) => say('{0} PM', num(v))}
            reference={estimate.final.value.effort}
            referenceLabel={say('Final estimate')}
          />
        </div>
      </ChartCard>
      <div className="grid grid-2">
        <ChartCard
          title={say('Budget confidence')}
          subtitle={say('How sure you can be of staying under each amount.')}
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
          <SCurve curve={curve} p50={p50} p80={p80} />
        </ChartCard>
        <ChartCard
          title={say('What moves the cost most')}
          subtitle={say('Cost (Intermediate COCOMO) from each driver\'s best to worst rating.')}
          explain={{ topic: 'drivers', context: { top: estimate.costDrivers[0]?.name ?? '' } }}
          steps={estimate.eaf.steps}
        >
          <RangeBars data={estimate.costDrivers.map((d) => ({ label: d.name, low: d.low, high: d.high, current: d.current }))} format={(v) => money(v, true)} />
        </ChartCard>
      </div>
    </>
  );
}
