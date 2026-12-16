import { useState } from 'react';
import { FP_TYPES, FP_TYPE_NAMES, LOC_PER_FP, COCOMO_MODE_LABELS, COST_DRIVERS, COCOMO2_DRIVERS, SCALE_FACTORS, RATING_LABELS, cocomo2Multiplier, driverMultiplier, scaleFactorWeight, developmentTime, EFFORT_MODEL, INTERMEDIATE_A, BASIC_COEFFICIENTS, type ProjectEstimate, type ProjectInput } from '../../engine';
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
  const [view, setView] = useState<'result' | 'size' | 'models' | 'ml' | 'panel'>('result');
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
          { id: 'ml', label: say('Machine learning') },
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
                  <td>{say('COCOMO II Post-Architecture (E {0})', num(estimate.postArchitecture.value.exponent, 4))}</td>
                  <td className="num">{say('{0} PM', num(estimate.postArchitecture.value.effort, 1))}</td>
                  <td className="num">{say('{0} mo', num(estimate.postArchitecture.value.tdev, 1))}</td>
                  <td className="num">{num(estimate.postArchitecture.value.staff, 1)}</td>
                  <td className="num">{money(estimate.postArchitecture.value.effort * project.rate, true)}</td>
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
          <div className="card-head">
            <div>
              <h2>{say('COCOMO II Post-Architecture step by step')}</h2>
              <p className="muted small">{say('Same {0} KLOC as COCOMO I. Ratings are carried over from the COCOMO I drivers; scale factors start from the {1} mode.', num(estimate.kloc, 2), tr(COCOMO_MODE_LABELS[project.mode]).toLowerCase())}</p>
            </div>
          </div>
          <div className="grid grid-2">
            <div>
              <h3>{say('Scale factors')}</h3>
              <ul className="small" style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>
                {SCALE_FACTORS.map((f) => {
                  const r = estimate.scaleFactors[f.id] ?? 'N';
                  return (
                    <li key={f.id}>
                      {tr(f.name)} ({f.id}): {tr(RATING_LABELS[r])} {arrow()} {ltr(String(scaleFactorWeight(f.id, r)))}
                    </li>
                  );
                })}
              </ul>
              <h3 style={{ marginTop: 12 }}>{say('Effort multipliers (not Nominal)')}</h3>
              <ul className="small" style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>
                {Object.entries(estimate.drivers2).filter(([, r]) => r !== 'N').map(([id, r]) => (
                  <li key={id}>
                    {tr(COCOMO2_DRIVERS.find((d) => d.id === id)?.name ?? id)} ({id}): {tr(RATING_LABELS[r])} {arrow()} {ltr(`× ${cocomo2Multiplier(id, r)}`)}
                  </li>
                ))}
              </ul>
            </div>
            <FormulaPanel steps={estimate.postArchitecture.steps} />
          </div>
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
                  <td>{say('TDEV = 3.67 × PM^F (post-architecture)')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      )}
      {view === 'ml' && <MlView project={project} estimate={estimate} />}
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

/** a and b of the learned equation for each mode (organic is the reference level). */
function learnedModes() {
  const w = EFFORT_MODEL.weights;
  return (['organic', 'semidetached', 'embedded'] as const).map((mode) => ({
    mode,
    a: Math.exp(EFFORT_MODEL.intercept + (mode === 'organic' ? 0 : w[mode] ?? 0)),
    b: (w.lnKLOC ?? 0) + (mode === 'organic' ? 0 : w[`${mode}*lnKLOC`] ?? 0),
  }));
}

function MlView({ project, estimate }: Props) {
  const ml = estimate.ml.value;
  const an = estimate.analogy.value;
  const ev = EFFORT_MODEL.evaluation;
  const mlDuration = developmentTime(project.mode, ml.effort);
  const rows = [
    { name: say('Ridge regression (ML)'), m: ev.ridge },
    { name: say('Nearest projects, k = {0}', EFFORT_MODEL.k), m: ev.knn },
    { name: say('Intermediate COCOMO (Boehm constants)'), m: ev.cocomo },
  ];
  return (
    <div className="stack-lg">
      <Card>
        <div className="card-head">
          <div>
            <h2>{say('Machine learning estimate')}</h2>
            <p className="muted small">{say('Learned from {0} real projects in the {1} dataset. Uses the same {2} KLOC and cost drivers as COCOMO I.', EFFORT_MODEL.projects, 'COCOMO81', num(estimate.kloc, 2))}</p>
          </div>
        </div>
        <div className="grid grid-2">
          <div className="table-wrap">
            <table>
              <tbody>
                <tr><td>{say('Effort')}</td><td className="num"><strong>{say('{0} PM', num(ml.effort, 1))}</strong></td></tr>
                <tr><td>{say('Duration ({0} schedule equation)', tr(COCOMO_MODE_LABELS[project.mode]).toLowerCase())}</td><td className="num">{say('{0} mo', num(mlDuration, 1))}</td></tr>
                <tr><td>{say('Team')}</td><td className="num">{num(ml.effort / mlDuration, 1)}</td></tr>
                <tr><td>{say('Cost')}</td><td className="num">{money(ml.effort * project.rate, true)}</td></tr>
                <tr><td>{say('COCOMO I Intermediate for comparison')}</td><td className="num">{say('{0} PM', num(estimate.intermediate.value.effort, 1))}</td></tr>
              </tbody>
            </table>
          </div>
          <FormulaPanel steps={estimate.ml.steps} />
        </div>
        <h3 style={{ marginTop: 16 }}>{say('What the model learned')}</h3>
        <p className="small muted">{say('Each mode gets its own a and b, the same shape as COCOMO, but learned from the data.')}</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{say('Mode')}</th><th className="num">{say('Learned a')}</th><th className="num">{say('Learned b')}</th><th className="num">{say('Boehm a')}</th><th className="num">{say('Boehm b')}</th></tr></thead>
            <tbody>
              {learnedModes().map((r) => (
                <tr key={r.mode}><td>{tr(COCOMO_MODE_LABELS[r.mode])}</td><td className="num">{num(r.a, 2)}</td><td className="num">{num(r.b, 3)}</td><td className="num">{num(INTERMEDIATE_A[r.mode], 1)}</td><td className="num">{num(BASIC_COEFFICIENTS[r.mode].b, 2)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">{say('A driver weight of 1 means the driver counts exactly as in COCOMO; below 1 the data says it matters less, above 1 more.')}</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{say('Cost driver')}</th><th className="num">{say('Weight')}</th></tr></thead>
            <tbody>
              {COST_DRIVERS.map((d) => (
                <tr key={d.id}><td>{`${tr(d.name)} (${d.id})`}</td><td className="num">{num(EFFORT_MODEL.weights[`ln${d.id}`] ?? 0, 3)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <h2>{say('Most similar real projects')}</h2>
        <p className="muted small">{say('The {0} projects closest to yours in size and cost drivers, with the effort they really took.', EFFORT_MODEL.k)}</p>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead>
              <tr>
                <th>{say('Project')}</th>
                <th className="num">{say('KLOC')}</th>
                <th className="num">{say('Actual effort')}</th>
                <th className="num">{say('PM per KLOC')}</th>
                <th className="num">{say('Distance')}</th>
              </tr>
            </thead>
            <tbody>
              {an.neighbours.map((n) => (
                <tr key={n.id}>
                  <td>{say('COCOMO81 project #{0}', n.id)}{n.mode ? ` (${tr(n.mode)})` : ''}</td>
                  <td className="num">{num(n.kloc, 1)}</td>
                  <td className="num">{say('{0} PM', num(n.effort, 1))}</td>
                  <td className="num">{num(n.productivity, 2)}</td>
                  <td className="num">{num(n.distance, 2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>{say('Analogy estimate for your project')}</td>
                <td className="num" colSpan={2}>{say('{0} PM', num(an.effort, 1))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <FormulaPanel steps={estimate.analogy.steps} />
      </Card>
      <Card>
        <h2>{say('How accurate is each method')}</h2>
        <p className="muted small">{say('Leave-one-out test: the two machine learning models predict each of the {0} projects without having seen it. Boehm fitted his COCOMO constants to these same projects, so the COCOMO row is not an unseen test and flatters COCOMO. Lower MMRE is better; higher PRED(25) is better.', EFFORT_MODEL.projects)}</p>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead>
              <tr>
                <th>{say('Method')}</th>
                <th className="num">MMRE</th>
                <th className="num">MdMRE</th>
                <th className="num">PRED(25)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td className="num">{pct(r.m.mmre)}</td>
                  <td className="num">{pct(r.m.mdmre)}</td>
                  <td className="num">{pct(r.m.pred25)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {ev.external && (
          <>
            <h3 style={{ marginTop: 16 }}>{say('Test on {0} unseen projects ({1})', ev.external.projects, ev.external.dataset)}</h3>
            <p className="muted small">{say("Here neither the trained model nor Boehm's constants have seen the projects, so this is the fair comparison.")}</p>
            <div className="table-wrap" style={{ marginTop: 8 }}>
              <table>
                <thead>
                  <tr>
                    <th>{say('Method')}</th>
                    <th className="num">MMRE</th>
                    <th className="num">MdMRE</th>
                    <th className="num">PRED(25)</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { name: say('Ridge regression (ML)'), m: ev.external.ridge },
                    { name: say('Nearest projects, k = {0}', EFFORT_MODEL.k), m: ev.external.knn },
                    { name: say('Intermediate COCOMO (Boehm constants)'), m: ev.external.cocomo },
                  ].map((r) => (
                    <tr key={r.name}>
                      <td>{r.name}</td>
                      <td className="num">{pct(r.m.mmre)}</td>
                      <td className="num">{pct(r.m.mdmre)}</td>
                      <td className="num">{pct(r.m.pred25)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="small muted" style={{ marginTop: 8 }}>{say('Trained with {0} by ml/train.py. Ridge penalty λ = {1}.', 'NumPy', EFFORT_MODEL.lambda)}</p>
      </Card>
    </div>
  );
}
