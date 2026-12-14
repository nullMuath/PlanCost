import { plannedLocAt, realityCheck, type ProjectEstimate, type ProjectInput } from '../../engine';
import type { GithubView } from '../../github/tracking';
import { ChartCard, KpiCard } from '../../components/ui';
import { TimeSeriesChart, type Series } from '../../components/charts/TimeSeriesChart';
import { WeeklyBars } from '../../components/charts/WeeklyBars';
import { num, pct } from '../../components/format';
import { locale, say, tr } from '../../i18n';

interface Props {
  project: ProjectInput;
  estimate: ProjectEstimate;
  view: GithubView;
}

const MONTH_MS = 30.44 * 86_400_000;
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: 'numeric' });

export function ActivityTab({ project, estimate, view }: Props) {
  const { tracking, timeline, settings } = view;
  const start = new Date(settings.startDate).getTime();
  const asOf = new Date(tracking.asOf).getTime();
  const fc = tracking.forecast;
  const ip = tracking.completion.value.issues;
  const lastBurn = tracking.burnUp[tracking.burnUp.length - 1];

  // Burn-up with the Monte Carlo projection.
  const burnSeries: Series[] = [
    { label: say('Total issues'), color: 'var(--chart-grey)', points: [{ t: start, y: 0 }, ...tracking.burnUp.map((p) => ({ t: new Date(p.date).getTime(), y: p.total }))] },
    { label: say('Closed issues'), color: 'var(--chart-1)', points: [{ t: start, y: 0 }, ...tracking.burnUp.map((p) => ({ t: new Date(p.date).getTime(), y: p.closed }))] },
  ];
  if (fc && lastBurn && fc.remaining > 0) {
    burnSeries.push(
      { label: say('Projection (P50)'), color: 'var(--forecast)', points: [{ t: asOf, y: lastBurn.closed }, { t: new Date(fc.dateP50).getTime(), y: lastBurn.total }], dashed: true },
      { label: say('Projection (P85)'), color: 'var(--maybe-text)', points: [{ t: asOf, y: lastBurn.closed }, { t: new Date(fc.dateP85).getTime(), y: lastBurn.total }], dashed: true },
    );
  }
  const deadlineT = start + project.deadline * MONTH_MS;
  const burnMarkers = [
    { t: asOf, label: say('Now'), color: 'var(--chart-1)' },
    { t: deadlineT, label: say('Deadline'), color: 'var(--bad)' },
    ...(fc && fc.remaining > 0
      ? [
          { t: new Date(fc.dateP50).getTime(), label: 'P50', color: 'var(--forecast)', dashed: true },
          { t: new Date(fc.dateP85).getTime(), label: 'P85', color: 'var(--maybe-text)', dashed: true },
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
        title={say('Burn-up')}
        subtitle={say('Issues over time. {0} of {1} closed; the dashed lines project the rest from past weekly throughput.', ip.closed, ip.total)}
        steps={[
          ...tracking.completion.steps,
          {
            label: say('Throughput forecast'),
            formula: say('repeat 2,000×: draw a past week\'s closed count until remaining = 0'),
            substituted: fc ? say('remaining {0} issues, {1} weeks of history → P50 {2} wk, P85 {3} wk', fc.remaining, tracking.weeks.length, num(fc.weeksP50, 0), num(fc.weeksP85, 0)) : say('no closed issues yet: no forecast'),
            result: fc?.weeksP85 ?? 0,
            unit: say('weeks (P85)'),
          },
        ]}
        explain={{ topic: 'burnup', context: { closed: ip.closed, total: ip.total, p50: fc ? fmtDate(fc.dateP50) : say('unknown'), p85: fc ? fmtDate(fc.dateP85) : say('unknown') } }}
      >
        <TimeSeriesChart series={burnSeries} markers={burnMarkers} yLabel={say('Issues')} ariaLabel={say('Burn-up: {0} of {1} issues closed. P50 finish {2}, P85 {3}.', ip.closed, ip.total, fc ? fmtDate(fc.dateP50) : say('unknown'), fc ? fmtDate(fc.dateP85) : say('unknown'))} />
        {fc ? (
          <p className="small muted" style={{ marginTop: 6 }}>
            {fc.remaining === 0 ? say('All issues are closed.') : say('Remaining {0} issues: 50% chance done by {1}, 85% chance by {2}.', fc.remaining, fmtDate(fc.dateP50), fmtDate(fc.dateP85))}
          </p>
        ) : (
          <p className="notice" style={{ marginTop: 6 }}>{say('No issues closed yet, so there is no throughput to forecast from.')}</p>
        )}
      </ChartCard>

      <div className="grid grid-2">
        <ChartCard
          title={say('Code growth')}
          subtitle={say('Actual lines of code vs the plan (estimated size spread over the phases).')}
          steps={tracking.size.steps}
          explain={{ topic: 'growth', context: { actual: tracking.size.value.loc, planned: plannedLocAt(Math.min(tracking.elapsed.value, estimate.duration), estimate.loc.value, timeline.phases), estimated: estimate.loc.value } }}
        >
          <TimeSeriesChart
            series={[
              { label: say('Planned LOC'), color: 'var(--chart-grey)', points: plannedPoints, dashed: true },
              { label: say('Actual LOC'), color: 'var(--chart-1)', points: actualPoints },
            ]}
            markers={[
              { t: asOf, label: say('Now'), color: 'var(--chart-1)' },
              { t: planEnd, label: say('Plan end'), color: 'var(--text-3)', dashed: true },
            ]}
            yLabel={say('Lines of code')}
            formatY={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0))}
            ariaLabel={say('Code growth: {0} actual lines vs {1} estimated in total.', num(tracking.size.value.loc, 0), num(estimate.loc.value, 0))}
          />
          <p className="small muted" style={{ marginTop: 6 }}>{say('Approximate: {0}, which also counts generated files.{1}', tracking.size.value.method === 'code-frequency' ? say('weekly additions minus deletions') : say('language bytes ÷ 40'), settings.excludedLanguages.length > 0 && say(' Not counted: {0}.', settings.excludedLanguages.join(', ')))}
          </p>
        </ChartCard>
        <ChartCard
          title={say('Weekly activity')}
          subtitle={say('{0} weeks since the start date.', tracking.weeks.length)}
          steps={tracking.cost.steps}
          explain={{ topic: 'weekly', context: { commits: tracking.weeks.reduce((a, w) => a + w.commits, 0), prs: tracking.weeks.reduce((a, w) => a + w.mergedPulls, 0), peak: Math.max(0, ...tracking.weeks.map((w) => w.contributors)) } }}
        >
          <WeeklyBars weeks={tracking.weeks} />
        </ChartCard>
      </div>

      <ChartCard
        title={say('Estimate vs reality')}
        subtitle={say('What the repository says about the assumptions behind the estimate.')}
        steps={reality.steps}
        explain={{ topic: 'reality', context: { verdict: r.verdict } }}
      >
        <div className="grid grid-4">
          <KpiCard label={say('Size so far')} value={say('{0} KLOC', num(r.actualLoc / 1000, 1))} sub={say('of {0} KLOC estimated ({1})', num(r.estimatedLoc / 1000, 1), pct(r.sizeRatio))} />
          <KpiCard
            label={say('Productivity')}
            value={r.actualProductivity > 0 ? say('{0} LOC/PM', num(r.actualProductivity, 0)) : '—'}
            sub={say('estimate assumed {0} LOC/PM', num(r.assumedProductivity, 0))}
          />
          <KpiCard label={say('SPI (schedule)')} value={Number.isFinite(eva.spi) ? num(eva.spi, 2) : '—'} sub={eva.spi >= 1 ? say('at or ahead of plan') : say('behind plan')} />
          <KpiCard label={say('CPI (cost)')} value={Number.isFinite(eva.cpi) ? num(eva.cpi, 2) : '—'} sub={eva.cpi >= 1 ? say('under budget') : say('over budget')} />
        </div>
        <p style={{ marginTop: 14 }}>
          <strong>{say('Verdict:')}{' '}</strong>
          {tr(r.verdict)}
        </p>
        <p className="small muted" style={{ marginTop: 6 }}>{say('Effort so far ≈ {0} person-months ({1} contributor-weeks × {2} h). This is an approximation: GitHub does not record hours.', num(tracking.cost.value.personMonths, 1), tracking.cost.value.contributorWeeks, settings.hoursPerWeek)}</p>
      </ChartCard>
    </>
  );
}
