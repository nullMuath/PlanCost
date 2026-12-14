import { useState } from 'react';
import { FP_TYPES, FP_TYPE_NAMES, LOC_PER_FP, COCOMO_MODE_LABELS, COST_DRIVERS, RATING_LABELS, driverMultiplier, type ProjectEstimate, type ProjectInput } from '../../engine';
import { AiLabel, Card, ChartCard, FormulaPanel, Segmented } from '../../components/ui';
import { SCurve } from '../../components/charts/SCurve';
import { Bars } from '../../components/charts/Bars';
import { RangeBars } from '../../components/charts/RangeBars';
import { PERSONAS } from '../../ai/mockProvider';
import { money, num, pct } from '../../components/format';
import { useChangedView } from '../../components/uiState';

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
        label="Estimate view"
        value={view}
        onChange={setView}
        options={[
          { id: 'result', label: 'Result' },
          { id: 'size', label: 'Size' },
          { id: 'models', label: 'Models' },
          { id: 'panel', label: 'Expert panel' },
        ]}
      />
      {view === 'result' && <Result project={project} estimate={estimate} />}
      {view === 'size' && (<>
      <ChartCard title="Function points" subtitle="Average complexity weights. Counts come from the requirements." steps={estimate.fp.steps}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th className="num">Count</th>
                <th className="num">Weight</th>
                <th className="num">Subtotal</th>
                <th>Where it came from</th>
              </tr>
            </thead>
            <tbody>
              {FP_TYPES.map((t) => (
                <tr key={t} data-field="counts">
                  <td>
                    <strong>{t}</strong> <span className="muted">{FP_TYPE_NAMES[t]}</span>
                  </td>
                  <td className="num">{project.counts[t]}</td>
                  <td className="num">{fp.weights[t]}</td>
                  <td className="num">{project.counts[t] * fp.weights[t]}</td>
                  <td className="muted small">{project.evidence?.[t] ?? 'Not recorded'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Count total</td>
                <td />
                <td />
                <td className="num">{fp.countTotal}</td>
                <td className="small muted">
                  ΣFi {fp.sumFi} → CAF {num(fp.caf, 2)} → <strong>{num(fp.fp, 1)} FP</strong>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </ChartCard>

      <Card>
        <div className="card-head">
          <div>
            <h2>From function points to code size and object points</h2>
            <p className="muted small">Each step with your numbers.</p>
          </div>
        </div>
        <div className="grid grid-3">
          <div>
            <h3>1. Function points</h3>
            <FormulaPanel steps={estimate.fp.steps.slice(-1)} />
          </div>
          <div>
            <h3>2. Lines of code ({project.language}, {LOC_PER_FP[project.language]} LOC/FP)</h3>
            <FormulaPanel steps={estimate.loc.steps} />
          </div>
          <div>
            <h3>3. Object points (early-stage view)</h3>
            <FormulaPanel steps={estimate.appComposition.steps} />
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>
          Object points mapped from counts: inputs → medium screens, inquiries → simple screens, outputs → medium reports, one 3GL component per three internal files. Reuse {project.reusePercent}%, productivity rating {project.icase}.
        </p>
      </Card>

      </>)}
      {view === 'models' && (
      <div className="stack-lg">
        <Card>
          <h2>COCOMO I vs COCOMO II results</h2>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>Model</th>
                  <th className="num">Effort</th>
                  <th className="num">Duration</th>
                  <th className="num">Team</th>
                  <th className="num">Cost</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>COCOMO I Basic ({COCOMO_MODE_LABELS[project.mode]})</td>
                  <td className="num">{num(estimate.basic.value.effort, 1)} PM</td>
                  <td className="num">{num(estimate.basic.value.tdev, 1)} mo</td>
                  <td className="num">{num(estimate.basic.value.staff, 1)}</td>
                  <td className="num">{money(estimate.basic.value.effort * project.rate, true)}</td>
                </tr>
                <tr>
                  <td>COCOMO I Intermediate (EAF {num(estimate.eaf.value, 3)})</td>
                  <td className="num">{num(estimate.intermediate.value.effort, 1)} PM</td>
                  <td className="num">{num(estimate.intermediate.value.tdev, 1)} mo</td>
                  <td className="num">{num(estimate.intermediate.value.staff, 1)}</td>
                  <td className="num">{money(estimate.intermediate.value.effort * project.rate, true)}</td>
                </tr>
                <tr>
                  <td>COCOMO II Application Composition</td>
                  <td className="num">{num(estimate.appComposition.value.effort, 1)} PM</td>
                  <td className="num muted">n/a</td>
                  <td className="num muted">n/a</td>
                  <td className="num">{money(estimate.appComposition.value.effort * project.rate, true)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <h3 style={{ marginTop: 16 }}>Cost drivers used</h3>
          <ul className="small" data-field="drivers" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {Object.entries(project.drivers).map(([id, r]) => (
              <li key={id}>
                {COST_DRIVERS.find((d) => d.id === id)?.name} ({id}): {RATING_LABELS[r]} → × {driverMultiplier(id, r)}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2>How the two models differ</h2>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th />
                  <th>COCOMO I (1981)</th>
                  <th>COCOMO II (2000)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Size measure</td>
                  <td>KLOC</td>
                  <td>Object points, FP or KLOC by stage</td>
                </tr>
                <tr>
                  <td>Project types</td>
                  <td>Organic, semi-detached, embedded</td>
                  <td>Scale factors replace the three modes</td>
                </tr>
                <tr>
                  <td>Adjustments</td>
                  <td>15 cost drivers (EAF)</td>
                  <td>17 drivers + 5 scale factors (post-architecture)</td>
                </tr>
                <tr>
                  <td>Best used</td>
                  <td>When code size is known</td>
                  <td>Early prototyping (App. Composition) to late design</td>
                </tr>
                <tr>
                  <td>Reuse</td>
                  <td>Not modelled directly</td>
                  <td>Reuse % reduces new object points</td>
                </tr>
                <tr>
                  <td>Schedule</td>
                  <td>Tdev = c × E^d</td>
                  <td>Not given by App. Composition</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      )}
      {view === 'panel' && (
      <ChartCard
        title="Delphi panel rounds"
        subtitle={`${PERSONAS.length} simulated experts estimate each task (hours) independently; a task is accepted when the spread is ≤ 25%.`}
        steps={[]}
      >
        <p className="small" style={{ marginBottom: 8 }}>
          <AiLabel>Simulated experts</AiLabel>{' '}
          {PERSONAS.map((p) => `${p.name}, ${p.role.toLowerCase()}`).join('; ')}
        </p>
        {estimate.delphi.map((round, ri) => (
          <div key={ri} className="table-wrap" style={{ marginTop: ri ? 16 : 0 }}>
            <h3 style={{ marginBottom: 6 }}>
              Round {ri + 1}: {round.allAccepted ? 'all tasks accepted' : 'some tasks need another round'}
            </h3>
            <table>
              <thead>
                <tr>
                  <th>Task</th>
                  {PERSONAS.map((p) => (
                    <th key={p.name} className="num">
                      {p.name}
                    </th>
                  ))}
                  <th className="num">Mean</th>
                  <th className="num">Spread</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {round.tasks.map((t, ti) => (
                  <tr key={t.name}>
                    <td>{t.name}</td>
                    {round.inputs[ti].estimates.map((e, k) => (
                      <td key={k} className="num">
                        {e}
                      </td>
                    ))}
                    <td className="num">{num(t.mean, 0)}</td>
                    <td className="num">{pct(t.spread)}</td>
                    <td>{t.accepted ? '✓ Accepted' : '✗ Discuss again'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={PERSONAS.length + 1}>Panel effort</td>
                  <td className="num" colSpan={3}>
                    {num(round.totalHours, 0)} h = {num(round.effortPm, 1)} PM
                  </td>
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
        title="Methods compared"
        subtitle="Effort in person-months. The dashed line is the final estimate, the average of the solid bars."
        steps={estimate.final.steps}
        explain={{ topic: 'methods', context: { final: estimate.final.value.effort, agreement: estimate.final.value.agreement } }}
      >
        <div style={{ maxWidth: 760 }}>
          <Bars
            data={estimate.methods.map((m) => ({ label: m.method, value: m.effort, muted: !m.include, note: m.note }))}
            format={(v) => `${num(v)} PM`}
            reference={estimate.final.value.effort}
            referenceLabel="Final"
          />
        </div>
      </ChartCard>
      <div className="grid grid-2">
        <ChartCard
          title="Budget confidence"
          subtitle="How sure you can be of staying under each amount."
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
          <SCurve curve={curve} p50={p50} p80={p80} />
        </ChartCard>
        <ChartCard
          title="What moves the cost most"
          subtitle="Cost (Intermediate COCOMO) from each driver's best to worst rating."
          explain={{ topic: 'drivers', context: { top: estimate.costDrivers[0]?.name ?? '' } }}
          steps={estimate.eaf.steps}
        >
          <RangeBars data={estimate.costDrivers.map((d) => ({ label: d.name, low: d.low, high: d.high, current: d.current }))} format={(v) => money(v, true)} />
        </ChartCard>
      </div>
    </>
  );
}
