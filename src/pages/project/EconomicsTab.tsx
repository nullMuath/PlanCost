import { useState } from 'react';
import { decide, expectedCost, totalCostOfOwnership, type DecisionOption, type ProjectEstimate } from '../../engine';
import { updateProject, type StoredProject } from '../../data/store';
import { ChartCard, Segmented } from '../../components/ui';
import { toast, useChangedView } from '../../components/uiState';
import { NpvWidget } from '../../components/widgets';
import { DecisionTreeChart } from '../../components/charts/DecisionTreeChart';
import { money } from '../../components/format';

interface Props {
  project: StoredProject;
  estimate: ProjectEstimate;
}

const round = (v: number) => Math.round(v / 1000) * 1000;

/** Illustrative build / buy / reuse options scaled from the project's own estimate. */
export function decisionOptions(p50: number, p80: number): DecisionOption[] {
  return [
    {
      name: 'Build',
      outcomes: [
        { label: 'Goes as estimated', probability: 0.3, cost: round(p50) },
        { label: 'Harder than expected', probability: 0.7, cost: round(p80) },
      ],
    },
    {
      name: 'Buy',
      outcomes: [
        { label: 'Fits with small changes', probability: 0.6, cost: round(p50 * 0.7) },
        { label: 'Needs heavy customisation', probability: 0.4, cost: round(p50 * 1.15) },
      ],
    },
    {
      name: 'Reuse',
      outcomes: [
        { label: 'Components fit', probability: 0.5, cost: round(p50 * 0.6) },
        { label: 'Major rework', probability: 0.5, cost: round(p50 * 1.25) },
      ],
    },
  ];
}

export function EconomicsTab({ project, estimate }: Props) {
  const [view, setView] = useState<'return' | 'options' | 'ownership'>('return');
  useChangedView<typeof view>('economics', { economics: 'return' }, setView);
  const { p50, p80 } = estimate.simulation;
  const options = decisionOptions(p50, p80);
  const d = decide(options);
  const tco = totalCostOfOwnership(
    [
      { name: 'Build', upfront: round(p50), annual: project.economics.annualOperating },
      { name: 'Buy (licence)', upfront: round(p50 * 0.35), annual: round(p50 * 0.18) },
    ],
    project.economics.years,
  );
  return (
    <>
      <Segmented
        label="Economics view"
        value={view}
        onChange={setView}
        options={[
          { id: 'return', label: 'Is it worth it?' },
          { id: 'options', label: 'Build, buy or reuse' },
          { id: 'ownership', label: 'Cost over time' },
        ]}
      />
      {view === 'return' && (
      <div data-field="economics">
      <NpvWidget
        key={project.updatedAt}
        onSave={(economics) => toast('Economics saved', updateProject(project.id, { economics }))}
        initialCost={p50}
        annualBenefit={project.economics.annualBenefit}
        annualOperating={project.economics.annualOperating}
        years={project.economics.years}
        rate={project.economics.discountRate}
      />
      </div>
      )}
      {view === 'options' && (
      <ChartCard
        title="Build, buy or reuse?"
        subtitle="Expected cost = Σ probability × cost for each option (illustrative figures scaled from the estimate)."
        steps={options.flatMap((o) => expectedCost(o).steps)}
        explain={{ topic: 'decision', context: { best: d.best } }}
      >
        <DecisionTreeChart options={options} expected={d.results.map((r) => r.expected)} best={d.best} />
      </ChartCard>
      )}
      {view === 'ownership' && (
      <ChartCard title="Total cost of ownership" subtitle={`Cumulative cost over ${project.economics.years} years.`}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Option</th>
                {tco.results[0].cumulative.map((_, y) => (
                  <th key={y} className="num">
                    Year {y}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tco.results.map((r) => (
                <tr key={r.name}>
                  <td>
                    {r.name}
                    {r.name === tco.cheapest && <span className="muted small"> (cheapest)</span>}
                  </td>
                  {r.cumulative.map((v, y) => (
                    <td key={y} className="num">
                      {money(v, true)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
      )}
    </>
  );
}
