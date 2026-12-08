import { describe, expect, it } from 'vitest';
import {
  actualLoc,
  approximateCost,
  burnUp,
  codeGrowthSeries,
  computeGithubTracking,
  elapsedMonths,
  issueProgress,
  labelPoints,
  milestoneProgress,
  percentComplete,
  plannedLocAt,
  progressEarnedValue,
  realityCheck,
  splitPhases,
  throughputForecast,
  weeklyActivity,
  type IssueInfo,
  type RepoSnapshot,
} from '../../../src/engine';
import demo from '../../../src/data/fixtures/github-demo.json';

const fixture = demo as unknown as RepoSnapshot;

const issue = (n: number, state: 'open' | 'closed', labels: string[] = [], milestone: string | null = null): IssueInfo => ({
  number: n,
  createdAt: '2026-01-01T00:00:00Z',
  closedAt: state === 'closed' ? '2026-01-10T00:00:00Z' : null,
  state,
  labels,
  milestone,
});

const tiny: RepoSnapshot = {
  repo: { fullName: 'o/r', createdAt: '2026-01-05T00:00:00Z', defaultBranch: 'main', visibility: 'public' },
  languages: { TypeScript: 8000, JSON: 2000 },
  codeFrequency: [
    [Date.parse('2026-01-04T00:00:00Z') / 1000, 1000, -200],
    [Date.parse('2026-01-11T00:00:00Z') / 1000, 500, -300],
  ],
  commits: [
    { date: '2026-01-05T10:00:00Z', author: 'a' },
    { date: '2026-01-06T10:00:00Z', author: 'b' },
    { date: '2026-01-07T10:00:00Z', author: 'a' },
    { date: '2026-01-13T10:00:00Z', author: 'a' },
  ],
  issues: [
    { ...issue(1, 'closed'), createdAt: '2026-01-05T00:00:00Z', closedAt: '2026-01-08T00:00:00Z' },
    { ...issue(2, 'closed'), createdAt: '2026-01-05T00:00:00Z', closedAt: '2026-01-14T00:00:00Z' },
    { ...issue(3, 'open'), createdAt: '2026-01-12T00:00:00Z' },
  ],
  mergedPulls: ['2026-01-07T00:00:00Z', '2026-01-14T00:00:00Z', '2026-01-15T00:00:00Z'],
  fetchedAt: '2026-01-19T00:00:00Z',
};

describe('elapsed months', () => {
  it('uses 30.44 days per month and never goes negative', () => {
    expect(elapsedMonths('2026-01-01T00:00:00Z', '2026-03-02T10:33:36Z').value).toBeCloseTo(60.44 / 30.44, 3);
    expect(elapsedMonths('2026-05-01T00:00:00Z', '2026-01-01T00:00:00Z').value).toBe(0);
  });
});

describe('actual size', () => {
  it('sums additions minus deletions from code frequency', () => {
    expect(actualLoc(tiny).value).toMatchObject({ loc: 1000, method: 'code-frequency', includedShare: 1 });
  });
  it('scales by the share of counted languages', () => {
    expect(actualLoc(tiny, { excludedLanguages: ['json'] }).value.loc).toBeCloseTo(800);
  });
  it('falls back to language bytes / 40', () => {
    const r = actualLoc({ ...tiny, codeFrequency: [] }, { excludedLanguages: ['JSON'] }).value;
    expect(r.method).toBe('language-bytes');
    expect(r.loc).toBe(200);
  });
  it('builds a cumulative growth series', () => {
    expect(codeGrowthSeries(tiny).map((p) => p.loc)).toEqual([800, 1000]);
  });
  it('matches the fixture totals', () => {
    const net = fixture.codeFrequency.reduce((a, w) => a + w[1] + w[2], 0);
    expect(actualLoc(fixture).value.loc).toBe(net);
  });
});

describe('labels and % complete', () => {
  it('reads size and story-point labels', () => {
    expect(labelPoints(['size:XS'])).toBe(1);
    expect(labelPoints(['bug', 'Size: XL'])).toBe(8);
    expect(labelPoints(['sp:3'])).toBe(3);
    expect(labelPoints(['points: 5'])).toBe(5);
    expect(labelPoints(['2 points'])).toBe(2);
    expect(labelPoints(['enhancement'])).toBeNull();
  });
  it('counts plain issues when there are no labels', () => {
    const r = issueProgress([issue(1, 'closed'), issue(2, 'open'), issue(3, 'open'), issue(4, 'closed')]);
    expect(r.weighted).toBe(false);
    expect(r.fraction).toBe(0.5);
  });
  it('weights by points; unlabelled issues get the average weight', () => {
    const r = issueProgress([issue(1, 'closed', ['size:XL']), issue(2, 'open', ['size:XS']), issue(3, 'open')]);
    // weights 8, 1, avg 4.5 → closed 8 / 13.5
    expect(r.fraction).toBeCloseTo(8 / 13.5);
  });
  it('milestones weighted by issue count', () => {
    const issues = [issue(1, 'closed', [], 'A'), issue(2, 'open', [], 'A'), issue(3, 'closed', [], 'B'), issue(4, 'open')];
    expect(milestoneProgress(issues)).toEqual([
      { name: 'A', total: 2, closed: 1, fraction: 0.5 },
      { name: 'B', total: 1, closed: 1, fraction: 1 },
    ]);
    expect(percentComplete({ method: 'milestones', issues, actualLoc: 0, estimatedLoc: 1 }).value.fraction).toBeCloseTo(2 / 3);
  });
  it('auto picks issues with ≥ 10 issues, size otherwise', () => {
    const ten = Array.from({ length: 10 }, (_, i) => issue(i, i < 3 ? 'closed' : 'open'));
    expect(percentComplete({ method: 'auto', issues: ten, actualLoc: 0, estimatedLoc: 1 }).value).toMatchObject({ method: 'issues', fraction: 0.3 });
    const r = percentComplete({ method: 'auto', issues: ten.slice(0, 9), actualLoc: 500, estimatedLoc: 1000 }).value;
    expect(r.method).toBe('size');
    expect(r.fraction).toBe(0.5);
    expect(r.fallbackReason).toMatch(/Fewer than 10/);
  });
  it('size is capped at 95% until finished', () => {
    expect(percentComplete({ method: 'size', issues: [], actualLoc: 2000, estimatedLoc: 1000 }).value.fraction).toBe(0.95);
    expect(percentComplete({ method: 'size', issues: [], actualLoc: 2000, estimatedLoc: 1000, finished: true }).value.fraction).toBe(1);
  });
  it('falls back to size when there are no issues', () => {
    const r = percentComplete({ method: 'issues', issues: [], actualLoc: 100, estimatedLoc: 1000 }).value;
    expect(r.method).toBe('size');
    expect(r.fallbackReason).toMatch(/No issues/);
  });
  it('fixture: auto uses weighted issues', () => {
    const r = percentComplete({ method: 'auto', issues: fixture.issues, actualLoc: 0, estimatedLoc: 1 }).value;
    expect(r.method).toBe('issues');
    expect(r.issues.weighted).toBe(true);
    expect(r.issues.total).toBe(40);
    expect(r.fraction).toBeGreaterThan(0.4);
    expect(r.fraction).toBeLessThan(0.9);
  });
});

describe('weekly activity and cost', () => {
  it('buckets commits, contributors, PRs and issues by week', () => {
    const w = weeklyActivity(tiny, '2026-01-05T00:00:00Z');
    expect(w).toHaveLength(2);
    expect(w[0]).toMatchObject({ commits: 3, contributors: 2, mergedPulls: 1, opened: 2, closed: 1 });
    expect(w[1]).toMatchObject({ commits: 1, contributors: 1, mergedPulls: 2, opened: 1, closed: 1 });
  });
  it('approximate cost = Σ contributors × hours × rate / 160', () => {
    const w = weeklyActivity(tiny, '2026-01-05T00:00:00Z');
    const c = approximateCost(w, 20, 8000).value;
    expect(c.contributorWeeks).toBe(3);
    expect(c.personMonths).toBeCloseTo(60 / 160);
    expect(c.cost).toBeCloseTo(3000);
  });
  it('fixture has 15 weeks of activity', () => {
    const w = weeklyActivity(fixture, fixture.repo.createdAt);
    expect(w).toHaveLength(15);
    expect(w.reduce((a, b) => a + b.commits, 0)).toBe(fixture.commits.length);
    expect(Math.max(...w.map((b) => b.contributors))).toBe(4);
  });
});

describe('burn-up and forecast', () => {
  it('burn-up accumulates opened and closed', () => {
    expect(burnUp(tiny, '2026-01-05T00:00:00Z').map((p) => [p.total, p.closed])).toEqual([
      [2, 1],
      [3, 2],
    ]);
  });
  it('forecast is deterministic and P85 ≥ P50', () => {
    const a = throughputForecast([2, 3, 0, 4, 1], 20, '2026-01-01T00:00:00Z')!;
    const b = throughputForecast([2, 3, 0, 4, 1], 20, '2026-01-01T00:00:00Z')!;
    expect(a.weeksP50).toBe(b.weeksP50);
    expect(a.weeksP85).toBeGreaterThanOrEqual(a.weeksP50);
    expect(a.weeksP50).toBeGreaterThanOrEqual(20 / 4);
    expect(a.samples).toHaveLength(2000);
  });
  it('constant throughput gives an exact answer', () => {
    const r = throughputForecast([5, 5, 5], 20, '2026-01-01T00:00:00Z')!;
    expect(r.weeksP50).toBe(4);
    expect(r.dateP50).toBe('2026-01-29T00:00:00.000Z');
  });
  it('no history → null; nothing left → 0 weeks', () => {
    expect(throughputForecast([0, 0], 5, '2026-01-01T00:00:00Z')).toBeNull();
    expect(throughputForecast([], 5, '2026-01-01T00:00:00Z')).toBeNull();
    expect(throughputForecast([1], 0, '2026-01-01T00:00:00Z')!.weeksP50).toBe(0);
  });
});

describe('planned code growth', () => {
  const phases = splitPhases(10, 100);
  it('is 0 at the start, all at the end, mostly in coding/testing', () => {
    expect(plannedLocAt(0, 1000, phases)).toBe(0);
    expect(plannedLocAt(10, 1000, phases)).toBeCloseTo(1000);
    expect(plannedLocAt(4, 1000, phases)).toBeCloseTo(100); // end of design
    expect(plannedLocAt(6, 1000, phases)).toBeCloseTo(700); // end of coding
  });
});

describe('reality check', () => {
  it('computes productivity ratio and a verdict', () => {
    const r = realityCheck({ actualLoc: 6000, estimatedLoc: 20000, actualPersonMonths: 20, assumedProductivity: 400, percentComplete: 0.3, spi: 0.8, cpi: 0.9 }).value;
    expect(r.actualProductivity).toBe(300);
    expect(r.productivityRatio).toBe(0.75);
    expect(r.verdict).toMatch(/Behind the plan/);
    expect(r.verdict).toMatch(/slower/);
  });
});

describe('fixture feeds the earned-value engine', () => {
  it('end to end', () => {
    const tr = computeGithubTracking(fixture, { startDate: fixture.repo.createdAt, method: 'auto', hoursPerWeek: 20, excludedLanguages: ['JSON', 'Markdown'] }, { estimatedLoc: 20000, rate: 8000 });
    expect(tr.elapsed.value).toBeCloseTo(102.125 / 30.44, 2);
    expect(tr.weeks).toHaveLength(15);
    expect(tr.forecast).not.toBeNull();
    expect(tr.forecast!.weeksP85).toBeGreaterThanOrEqual(tr.forecast!.weeksP50);
    const eva = progressEarnedValue({ bac: 400000, plannedDuration: 8, elapsed: tr.elapsed.value, percentComplete: tr.completion.value.fraction, actualCost: tr.cost.value.cost }).value;
    expect(eva.spi).toBeGreaterThan(0);
    expect(eva.forecastFinish).toBeCloseTo(8 / eva.spi);
  });
});
