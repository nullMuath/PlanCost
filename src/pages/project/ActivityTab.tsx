import { plannedLocAt, realityCheck, type ProjectEstimate, type ProjectInput } from '../../engine';
import type { GithubView } from '../../github/tracking';
import { ChartCard, KpiCard } from '../../components/ui';
import { TimeSeriesChart, type Series } from '../../components/charts/TimeSeriesChart';
import { WeeklyBars } from '../../components/charts/WeeklyBars';
import { num, pct } from '../../components/format';

interface Props {
  project: ProjectInput;
  estimate: ProjectEstimate;
  view: GithubView;
}

const MONTH_MS = 30.44 * 86_400_000;
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function ActivityTab({ project, estimate, view }: Props) {
  const { tracking, timeline, settings } = view;
  const start = new Date(settings.startDate).getTime();
  const asOf = new Date(tracking.asOf).getTime();
  const fc = tracking.forecast;
  const ip = tracking.completion.value.issues;
  const lastBurn = tracking.burnUp[tracking.burnUp.length - 1];

  // Burn-up with the Monte Carlo projection.
  const burnSeries: Series[] = [
    { label: 'Total issues', color: '#9aa1ad', points: [{ t: start, y: 0 }, ...tracking.burnUp.map((p) => ({ t: new Date(p.date).getTime(), y: p.total }))] },
    { label: 'Closed issues', color: '#1d5bd8', points: [{ t: start, y: 0 }, ...tracking.burnUp.map((p) => ({ t: new Date(p.date).getTime(), y: p.closed }))] },
  ];
  if (fc && lastBurn && fc.remaining > 0) {
    burnSeries.push(
      { label: 'Projection (P50)', color: '#d9690b', points: [{ t: asOf, y: lastBurn.closed }, { t: new Date(fc.dateP50).getTime(), y: lastBurn.total }], dashed: true },
      { label: 'Projection (P85)', color: '#a34f05', points: [{ t: asOf, y: lastBurn.closed }, { t: new Date(fc.dateP85).getTime(), y: lastBurn.total }], dashed: true },
    );
  }
  const deadlineT = start + project.deadline * MONTH_MS;
  const burnMarkers = [
    { t: asOf, label: 'Now', color: '#1d5bd8' },
    { t: deadlineT, label: 'Deadline', color: '#b42318' },
    ...(fc && fc.remaining > 0
      ? [
          { t: new Date(fc.dateP50).getTime(), label: 'P50', color: '#d9690b', dashed: true },
          { t: new Date(fc.dateP85).getTime(), label: 'P85', color: '#a34f05', dashed: true },
        ]
      : []),
  ];

  // Code growth: actual vs planned.
  const planEnd = start + estimate.duration * MONTH_MS;
  const plannedPoints = Array.from({ length: 41 }, (_, i) => {
    const month = (estimate.duration * i) / 40;
    return { t: start + month * MONTH_MS, y: plannedLocAt(month, estimate.loc.value, timeline.phases) };
  });
  const actualPoints = [{ t: start, y: 0 }, ...tracking.growth.map((g) => ({ t: Math.min(new Date(g.date).getTime(), asOf), y: g.loc }))];

  const eva = timeline.eva;
  const reality = realityCheck({
    actualLoc: tracking.size.value.loc,
    estimatedLoc: estimate.loc.value,
    actualPersonMonths: tracking.cost.value.personMonths,
    assumedProductivity: project.locProductivity,
    percentComplete: tracking.completion.value.fraction,
    spi: eva.spi,
    cpi: eva.cpi,
  });
  const r = reality.value;

  return (
    <>
      <ChartCard
        title="Burn-up"
        subtitle={`Issues over time. ${ip.closed} of ${ip.total} closed; the dashed lines project the rest from past weekly throughput.`}
        steps={[
          ...tracking.completion.steps,
          {
            label: 'Throughput forecast',
            formula: 'repeat 2,000×: draw a past week\'s closed count until remaining = 0',
            substituted: fc ? `remaining ${fc.remaining} issues, ${tracking.weeks.length} weeks of history → P50 ${num(fc.weeksP50, 0)} wk, P85 ${num(fc.weeksP85, 0)} wk` : 'no closed issues yet: no forecast',
            result: fc?.weeksP85 ?? 0,
            unit: 'weeks (P85)',
          },
        ]}
        explain={{ topic: 'burnup', context: { closed: ip.closed, total: ip.total, p50: fc ? fmtDate(fc.dateP50) : 'unknown', p85: fc ? fmtDate(fc.dateP85) : 'unknown' } }}
      >
        <TimeSeriesChart series={burnSeries} markers={burnMarkers} yLabel="Issues" ariaLabel={`Burn-up: ${ip.closed} of ${ip.total} issues closed. P50 finish ${fc ? fmtDate(fc.dateP50) : 'unknown'}, P85 ${fc ? fmtDate(fc.dateP85) : 'unknown'}.`} />
        {fc ? (
          <p className="small muted" style={{ marginTop: 6 }}>
            {fc.remaining === 0 ? 'All issues are closed.' : `Remaining ${fc.remaining} issues: 50% chance done by ${fmtDate(fc.dateP50)}, 85% chance by ${fmtDate(fc.dateP85)}.`}
          </p>
        ) : (
          <p className="notice" style={{ marginTop: 6 }}>
            No issues closed yet, so there is no throughput to forecast from.
          </p>
        )}
      </ChartCard>

      <div className="grid grid-2">
        <ChartCard
          title="Code growth"
          subtitle="Actual lines of code vs the plan (estimated size spread over the phases)."
          steps={tracking.size.steps}
          explain={{ topic: 'growth', context: { actual: tracking.size.value.loc, planned: plannedLocAt(Math.min(tracking.elapsed.value, estimate.duration), estimate.loc.value, timeline.phases), estimated: estimate.loc.value } }}
        >
          <TimeSeriesChart
            series={[
              { label: 'Planned LOC', color: '#9aa1ad', points: plannedPoints, dashed: true },
              { label: 'Actual LOC', color: '#1d5bd8', points: actualPoints },
            ]}
            markers={[
              { t: asOf, label: 'Now', color: '#1d5bd8' },
              { t: planEnd, label: 'Plan end', color: '#5f6776', dashed: true },
            ]}
            yLabel="Lines of code"
            formatY={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0))}
            ariaLabel={`Code growth: ${num(tracking.size.value.loc, 0)} actual lines vs ${num(estimate.loc.value, 0)} estimated in total.`}
          />
          <p className="small muted" style={{ marginTop: 6 }}>
            Approximate: {tracking.size.value.method === 'code-frequency' ? 'weekly additions minus deletions' : 'language bytes ÷ 40'}, which also counts generated files.
            {settings.excludedLanguages.length > 0 && ` Not counted: ${settings.excludedLanguages.join(', ')}.`}
          </p>
        </ChartCard>
        <ChartCard
          title="Weekly activity"
          subtitle={`${tracking.weeks.length} weeks since the start date.`}
          steps={tracking.cost.steps}
          explain={{ topic: 'weekly', context: { commits: tracking.weeks.reduce((a, w) => a + w.commits, 0), prs: tracking.weeks.reduce((a, w) => a + w.mergedPulls, 0), peak: Math.max(0, ...tracking.weeks.map((w) => w.contributors)) } }}
        >
          <WeeklyBars weeks={tracking.weeks} />
        </ChartCard>
      </div>

      <ChartCard
        title="Estimate vs reality"
        subtitle="What the repository says about the assumptions behind the estimate."
        steps={reality.steps}
        explain={{ topic: 'reality', context: { verdict: r.verdict } }}
      >
        <div className="grid grid-4">
          <KpiCard label="Size so far" value={`${num(r.actualLoc / 1000, 1)} KLOC`} sub={`of ${num(r.estimatedLoc / 1000, 1)} KLOC estimated (${pct(r.sizeRatio)})`} />
          <KpiCard
            label="Productivity"
            value={r.actualProductivity > 0 ? `${num(r.actualProductivity, 0)} LOC/PM` : '—'}
            sub={`estimate assumed ${num(r.assumedProductivity, 0)} LOC/PM`}
          />
          <KpiCard label="SPI (schedule)" value={Number.isFinite(eva.spi) ? num(eva.spi, 2) : '—'} sub={eva.spi >= 1 ? 'at or ahead of plan' : 'behind plan'} />
          <KpiCard label="CPI (cost)" value={Number.isFinite(eva.cpi) ? num(eva.cpi, 2) : '—'} sub={eva.cpi >= 1 ? 'under budget' : 'over budget'} />
        </div>
        <p style={{ marginTop: 14 }}>
          <strong>Verdict: </strong>
          {r.verdict}
        </p>
        <p className="small muted" style={{ marginTop: 6 }}>
          Effort so far ≈ {num(tracking.cost.value.personMonths, 1)} person-months ({tracking.cost.value.contributorWeeks} contributor-weeks × {settings.hoursPerWeek} h). This is an approximation: GitHub does not record hours.
        </p>
      </ChartCard>
    </>
  );
}
