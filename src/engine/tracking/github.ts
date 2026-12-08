/**
 * Progress metrics from a GitHub repository snapshot. Pure functions only:
 * the snapshot is fetched elsewhere (src/github) or loaded from a fixture.
 */
import { HOURS_PER_PERSON_MONTH } from '../../config/app';
import { fmt, step, traced, type Step, type Traced } from '../formulaTrace';
import { mulberry32, percentile } from '../estimation/simulation';
import type { Phase, PhaseId } from '../planning/phases';

// ---------- snapshot shape (a trimmed copy of GitHub's REST responses) ----------

export interface RepoMeta {
  fullName: string;
  createdAt: string;
  defaultBranch: string;
  visibility: 'public' | 'private' | 'internal';
  htmlUrl?: string;
}

export interface CommitInfo {
  date: string;
  author: string;
}

export interface IssueInfo {
  number: number;
  title?: string;
  createdAt: string;
  closedAt: string | null;
  state: 'open' | 'closed';
  labels: string[];
  milestone: string | null;
}

export interface RepoSnapshot {
  repo: RepoMeta;
  /** Bytes of code per language. */
  languages: Record<string, number>;
  /** [unix week start (s), additions, deletions (negative)] as returned by /stats/code_frequency. */
  codeFrequency: [number, number, number][];
  commits: CommitInfo[];
  /** Issues only (pull requests removed). */
  issues: IssueInfo[];
  /** Merge timestamps of merged pull requests. */
  mergedPulls: string[];
  /** When the snapshot was taken (ISO). Metrics are computed "as of" this moment. */
  fetchedAt: string;
}

// ---------- helpers ----------

export const DAYS_PER_MONTH = 30.44;
export const BYTES_PER_LINE = 40;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

const t = (iso: string) => new Date(iso).getTime();

/** Elapsed months = (as-of − start) / 30.44 days. Never negative. */
export function elapsedMonths(startIso: string, asOfIso: string): Traced<number> {
  const days = Math.max(0, (t(asOfIso) - t(startIso)) / DAY_MS);
  const v = days / DAYS_PER_MONTH;
  return traced(v, [step('Elapsed', 'months = days since start / 30.44', `${fmt(days, 1)} / 30.44`, v, 'months')]);
}

// ---------- size ----------

export interface SizeOptions {
  excludedLanguages?: string[];
}

export interface ActualSize {
  loc: number;
  method: 'code-frequency' | 'language-bytes';
  /** Share of code bytes in counted (not excluded) languages. */
  includedShare: number;
}

function includedShare(languages: Record<string, number>, excluded: string[] = []): number {
  const total = Object.values(languages).reduce((a, b) => a + b, 0);
  if (total === 0) return 1;
  const ex = new Set(excluded.map((l) => l.toLowerCase()));
  const kept = Object.entries(languages)
    .filter(([l]) => !ex.has(l.toLowerCase()))
    .reduce((a, [, b]) => a + b, 0);
  return kept / total;
}

/**
 * Approximate actual size. Preferred: cumulative (additions − deletions) from
 * weekly code frequency, scaled by the share of bytes in counted languages.
 * Fallback: Σ language bytes / 40 bytes per line. Both include generated and
 * vendored files that GitHub does not filter, so treat the result as approximate.
 */
export function actualLoc(s: RepoSnapshot, { excludedLanguages = [] }: SizeOptions = {}): Traced<ActualSize> {
  const share = includedShare(s.languages, excludedLanguages);
  if (s.codeFrequency.length > 0) {
    const adds = s.codeFrequency.reduce((a, w) => a + w[1], 0);
    const dels = s.codeFrequency.reduce((a, w) => a + Math.abs(w[2]), 0);
    const loc = Math.max(0, adds - dels) * share;
    return traced({ loc, method: 'code-frequency', includedShare: share }, [
      step('Net lines', 'Σ additions − Σ deletions', `${fmt(adds, 0)} − ${fmt(dels, 0)}`, adds - dels, 'lines'),
      step('Counted languages', 'LOC = net × share of counted bytes', `${fmt(adds - dels, 0)} × ${fmt(share, 3)}`, loc, 'LOC'),
    ]);
  }
  const ex = new Set(excludedLanguages.map((l) => l.toLowerCase()));
  const bytes = Object.entries(s.languages)
    .filter(([l]) => !ex.has(l.toLowerCase()))
    .reduce((a, [, b]) => a + b, 0);
  const loc = bytes / BYTES_PER_LINE;
  return traced({ loc, method: 'language-bytes', includedShare: share }, [
    step('LOC from bytes', 'LOC = Σ bytes / 40', `${fmt(bytes, 0)} / ${BYTES_PER_LINE}`, loc, 'LOC'),
  ]);
}

/** Cumulative LOC at the end of each code-frequency week (same scaling as actualLoc). */
export function codeGrowthSeries(s: RepoSnapshot, opts: SizeOptions = {}): { date: string; loc: number }[] {
  const share = includedShare(s.languages, opts.excludedLanguages);
  let sum = 0;
  return [...s.codeFrequency]
    .sort((a, b) => a[0] - b[0])
    .map(([week, add, del]) => {
      sum += add - Math.abs(del);
      return { date: new Date(week * 1000 + WEEK_MS).toISOString(), loc: Math.max(0, sum) * share };
    });
}

// ---------- issues and % complete ----------

export const SIZE_LABEL_POINTS: Record<string, number> = { XS: 1, S: 2, M: 3, L: 5, XL: 8 };

/** Points from a size label (size:XS…XL) or a story-point label (sp:3, points: 5, 3 points). */
export function labelPoints(labels: string[]): number | null {
  for (const raw of labels) {
    const l = raw.trim();
    const size = l.match(/^size\s*[:/=-]\s*(XS|S|M|L|XL)$/i);
    if (size) return SIZE_LABEL_POINTS[size[1].toUpperCase()];
    const sp = l.match(/^(?:sp|points?|story[\s-]?points?|estimate)\s*[:=]?\s*(\d+(?:\.\d+)?)$/i) ?? l.match(/^(\d+(?:\.\d+)?)\s*(?:sp|pts?|points?)$/i);
    if (sp) return Number(sp[1]);
  }
  return null;
}

export type CompletionMethod = 'auto' | 'issues' | 'milestones' | 'size';
export type ResolvedMethod = Exclude<CompletionMethod, 'auto'>;

export const MIN_ISSUES_FOR_ISSUE_METHOD = 10;
export const SIZE_METHOD_CAP = 0.95;

export interface IssueProgress {
  total: number;
  closed: number;
  totalPoints: number;
  closedPoints: number;
  weighted: boolean;
  fraction: number;
}

/**
 * Closed / total issues. When some issues carry size or story-point labels the
 * counts are weighted by points; unlabelled issues get the average labelled weight.
 */
export function issueProgress(issues: IssueInfo[]): IssueProgress {
  const pts = issues.map((i) => labelPoints(i.labels));
  const labelled = pts.filter((p): p is number => p !== null);
  const weighted = labelled.length > 0;
  const fallback = weighted ? labelled.reduce((a, b) => a + b, 0) / labelled.length : 1;
  let totalPoints = 0;
  let closedPoints = 0;
  issues.forEach((i, k) => {
    const w = pts[k] ?? fallback;
    totalPoints += w;
    if (i.state === 'closed') closedPoints += w;
  });
  const closed = issues.filter((i) => i.state === 'closed').length;
  return {
    total: issues.length,
    closed,
    totalPoints,
    closedPoints,
    weighted,
    fraction: totalPoints > 0 ? closedPoints / totalPoints : 0,
  };
}

export interface MilestoneProgress {
  name: string;
  total: number;
  closed: number;
  fraction: number;
}

export function milestoneProgress(issues: IssueInfo[]): MilestoneProgress[] {
  const map = new Map<string, { total: number; closed: number }>();
  for (const i of issues) {
    if (!i.milestone) continue;
    const m = map.get(i.milestone) ?? { total: 0, closed: 0 };
    m.total += 1;
    if (i.state === 'closed') m.closed += 1;
    map.set(i.milestone, m);
  }
  return [...map.entries()].map(([name, m]) => ({ name, ...m, fraction: m.closed / m.total }));
}

export interface CompletionInput {
  method: CompletionMethod;
  issues: IssueInfo[];
  actualLoc: number;
  estimatedLoc: number;
  /** The team marked the project finished. */
  finished?: boolean;
}

export interface CompletionResult {
  fraction: number;
  method: ResolvedMethod;
  /** Why a different method than requested was used (if any). */
  fallbackReason?: string;
  issues: IssueProgress;
  milestones: MilestoneProgress[];
}

/**
 * % complete. Default ("auto"): Issues when the repo has ≥ 10 issues, otherwise Size.
 * Size = actual KLOC / estimated KLOC, capped at 95% until marked finished.
 */
export function percentComplete(input: CompletionInput): Traced<CompletionResult> {
  const ip = issueProgress(input.issues);
  const ms = milestoneProgress(input.issues);
  let method: ResolvedMethod;
  let fallbackReason: string | undefined;
  if (input.method === 'auto') {
    method = ip.total >= MIN_ISSUES_FOR_ISSUE_METHOD ? 'issues' : 'size';
    if (method === 'size') fallbackReason = `Fewer than ${MIN_ISSUES_FOR_ISSUE_METHOD} issues, so size is used.`;
  } else method = input.method;
  if (method === 'issues' && ip.total === 0) {
    method = 'size';
    fallbackReason = 'No issues yet, so size is used.';
  }
  if (method === 'milestones' && ms.length === 0) {
    method = ip.total > 0 ? 'issues' : 'size';
    fallbackReason = 'No milestones found.';
  }

  const steps: Step[] = [];
  let fraction: number;
  if (input.finished) {
    fraction = 1;
    steps.push(step('% complete', 'Marked finished by the team', '100%', 1));
  } else if (method === 'issues') {
    fraction = ip.fraction;
    steps.push(
      ip.weighted
        ? step('% complete', 'Σ closed points / Σ points', `${fmt(ip.closedPoints, 1)} / ${fmt(ip.totalPoints, 1)}`, fraction)
        : step('% complete', 'closed issues / all issues', `${ip.closed} / ${ip.total}`, fraction),
    );
  } else if (method === 'milestones') {
    const total = ms.reduce((a, m) => a + m.total, 0);
    fraction = ms.reduce((a, m) => a + m.total * m.fraction, 0) / total;
    steps.push(
      step('% complete', 'Σ (issues in milestone × milestone done) / Σ issues', ms.map((m) => `${m.total}×${fmt(m.fraction, 2)}`).join(' + ') + ` / ${total}`, fraction),
    );
  } else {
    const raw = input.estimatedLoc > 0 ? input.actualLoc / input.estimatedLoc : 0;
    fraction = Math.min(SIZE_METHOD_CAP, raw);
    steps.push(step('% complete', 'min(95%, actual KLOC / estimated KLOC)', `min(0.95, ${fmt(input.actualLoc / 1000, 2)} / ${fmt(input.estimatedLoc / 1000, 2)})`, fraction));
  }
  return traced({ fraction, method, fallbackReason, issues: ip, milestones: ms }, steps);
}

// ---------- weekly activity ----------

export interface WeekBucket {
  /** Week start (ISO). */
  start: string;
  commits: number;
  contributors: number;
  authors: string[];
  mergedPulls: number;
  opened: number;
  closed: number;
}

/** 7-day buckets from the start date up to the snapshot time. */
export function weeklyActivity(s: RepoSnapshot, startIso: string): WeekBucket[] {
  const start = t(startIso);
  const end = t(s.fetchedAt);
  const n = Math.max(1, Math.ceil((end - start) / WEEK_MS));
  const buckets = Array.from({ length: n }, (_, i) => ({
    start: new Date(start + i * WEEK_MS).toISOString(),
    commits: 0,
    authorSet: new Set<string>(),
    mergedPulls: 0,
    opened: 0,
    closed: 0,
  }));
  const idx = (iso: string) => {
    const k = Math.floor((t(iso) - start) / WEEK_MS);
    return k >= 0 && k < n ? k : -1;
  };
  for (const c of s.commits) {
    const k = idx(c.date);
    if (k >= 0) {
      buckets[k].commits += 1;
      buckets[k].authorSet.add(c.author);
    }
  }
  for (const m of s.mergedPulls) {
    const k = idx(m);
    if (k >= 0) buckets[k].mergedPulls += 1;
  }
  for (const i of s.issues) {
    const a = idx(i.createdAt);
    if (a >= 0) buckets[a].opened += 1;
    if (i.closedAt) {
      const b = idx(i.closedAt);
      if (b >= 0) buckets[b].closed += 1;
    }
  }
  return buckets.map(({ authorSet, ...b }) => ({ ...b, authors: [...authorSet].sort(), contributors: authorSet.size }));
}

/**
 * Approximate actual cost: Σ weeks (active contributors × hours per contributor
 * per week × rate / 160). Real hours are not in GitHub, so this is an estimate.
 */
export function approximateCost(weeks: WeekBucket[], hoursPerWeek: number, rate: number, hoursPerPm = HOURS_PER_PERSON_MONTH): Traced<{ cost: number; personMonths: number; contributorWeeks: number }> {
  const contributorWeeks = weeks.reduce((a, w) => a + w.contributors, 0);
  const personMonths = (contributorWeeks * hoursPerWeek) / hoursPerPm;
  const cost = personMonths * rate;
  return traced({ cost, personMonths, contributorWeeks }, [
    step('Person-months', 'PM = Σ active contributors × h/week / 160', `${contributorWeeks} × ${fmt(hoursPerWeek)} / ${hoursPerPm}`, personMonths, 'PM'),
    step('Actual cost (approx.)', 'AC = PM × rate', `${fmt(personMonths, 2)} × ${fmt(rate, 0)}`, cost, '$'),
  ]);
}

// ---------- burn-up and throughput forecast ----------

export interface BurnUpPoint {
  date: string;
  total: number;
  closed: number;
}

export function burnUp(s: RepoSnapshot, startIso: string): BurnUpPoint[] {
  const weeks = weeklyActivity(s, startIso);
  const start = t(startIso);
  // Issues created before the start date count from the beginning.
  const before = s.issues.filter((i) => t(i.createdAt) < start);
  let total = before.length;
  let closed = before.filter((i) => i.closedAt && t(i.closedAt) < start).length;
  return weeks.map((w, i) => {
    total += w.opened;
    closed += w.closed;
    const end = i === weeks.length - 1 ? s.fetchedAt : new Date(t(w.start) + WEEK_MS).toISOString();
    return { date: end, total, closed };
  });
}

export interface ThroughputForecast {
  remaining: number;
  weeksP50: number;
  weeksP85: number;
  dateP50: string;
  dateP85: string;
  /** Sorted simulated weeks-to-done (for charts). */
  samples: number[];
}

/**
 * Monte Carlo throughput forecast: each simulated week draws a past week's
 * closed-issue count at random (with replacement) until the remaining issues
 * are done. Returns null when there is no throughput history to sample.
 */
export function throughputForecast(
  weeklyClosed: number[],
  remaining: number,
  asOfIso: string,
  { runs = 2000, seed = 7, maxWeeks = 520 } = {},
): ThroughputForecast | null {
  if (remaining <= 0) {
    return { remaining: 0, weeksP50: 0, weeksP85: 0, dateP50: asOfIso, dateP85: asOfIso, samples: [0] };
  }
  if (weeklyClosed.length === 0 || weeklyClosed.every((w) => w <= 0)) return null;
  const rnd = mulberry32(seed);
  const samples: number[] = [];
  for (let r = 0; r < runs; r++) {
    let left = remaining;
    let weeks = 0;
    while (left > 0 && weeks < maxWeeks) {
      left -= weeklyClosed[Math.floor(rnd() * weeklyClosed.length)];
      weeks += 1;
    }
    samples.push(weeks);
  }
  samples.sort((a, b) => a - b);
  const weeksP50 = percentile(samples, 0.5);
  const weeksP85 = percentile(samples, 0.85);
  const at = (w: number) => new Date(t(asOfIso) + w * WEEK_MS).toISOString();
  return { remaining, weeksP50, weeksP85, dateP50: at(weeksP50), dateP85: at(weeksP85), samples };
}

// ---------- planned code growth ----------

/** Share of the code written in each phase: coding and testing carry most of the growth. */
export const CODE_GROWTH_BY_PHASE: Record<PhaseId, number> = {
  requirements: 0,
  design: 0.1,
  coding: 0.6,
  testing: 0.25,
  deployment: 0.05,
};

/** Planned LOC at month m: estimated LOC spread across the phases (linear inside each phase). */
export function plannedLocAt(month: number, estimatedLoc: number, phases: Phase[], growth = CODE_GROWTH_BY_PHASE): number {
  let loc = 0;
  for (const p of phases) {
    const share = growth[p.id] ?? 0;
    const len = p.end - p.start;
    if (month >= p.end) loc += share;
    else if (month > p.start && len > 0) loc += share * ((month - p.start) / len);
  }
  return loc * estimatedLoc;
}

// ---------- reality check ----------

export interface RealityCheck {
  actualLoc: number;
  estimatedLoc: number;
  sizeRatio: number;
  actualPersonMonths: number;
  actualProductivity: number;
  assumedProductivity: number;
  productivityRatio: number;
  verdict: string;
}

export function realityCheck(input: {
  actualLoc: number;
  estimatedLoc: number;
  actualPersonMonths: number;
  assumedProductivity: number;
  percentComplete: number;
  spi: number;
  cpi: number;
}): Traced<RealityCheck> {
  const sizeRatio = input.estimatedLoc > 0 ? input.actualLoc / input.estimatedLoc : 0;
  const actualProductivity = input.actualPersonMonths > 0 ? input.actualLoc / input.actualPersonMonths : 0;
  const productivityRatio = input.assumedProductivity > 0 ? actualProductivity / input.assumedProductivity : 0;
  const parts: string[] = [];
  if (!Number.isFinite(input.spi) || input.spi === 0) parts.push('Too early to judge the schedule.');
  else if (input.spi >= 1.05) parts.push('Ahead of the plan.');
  else if (input.spi >= 0.95) parts.push('On the plan.');
  else parts.push(`Behind the plan: work is getting done at ${Math.round(input.spi * 100)}% of the planned pace.`);
  if (Number.isFinite(input.cpi) && input.cpi > 0) {
    if (input.cpi < 0.95) parts.push(`Spending more than planned for the work done (CPI ${input.cpi.toFixed(2)}).`);
    else if (input.cpi > 1.05) parts.push(`Spending less than planned for the work done (CPI ${input.cpi.toFixed(2)}).`);
  }
  if (actualProductivity > 0) {
    if (productivityRatio < 0.8) parts.push(`Code is being written slower than the estimate assumed (${Math.round(productivityRatio * 100)}% of the assumed rate); the estimate may be optimistic.`);
    else if (productivityRatio > 1.25) parts.push(`Code is being written faster than assumed (${Math.round(productivityRatio * 100)}% of the assumed rate).`);
    else parts.push('Productivity is close to what the estimate assumed.');
  }
  if (input.percentComplete > 0.2 && sizeRatio > input.percentComplete * 1.5) parts.push('The code base is growing faster than the work completed: the system may be bigger than estimated.');
  return traced(
    {
      actualLoc: input.actualLoc,
      estimatedLoc: input.estimatedLoc,
      sizeRatio,
      actualPersonMonths: input.actualPersonMonths,
      actualProductivity,
      assumedProductivity: input.assumedProductivity,
      productivityRatio,
      verdict: parts.join(' '),
    },
    [
      step('Size so far', 'actual KLOC / estimated KLOC', `${fmt(input.actualLoc / 1000, 2)} / ${fmt(input.estimatedLoc / 1000, 2)}`, sizeRatio),
      step('Actual productivity', 'LOC / person-months so far', `${fmt(input.actualLoc, 0)} / ${fmt(input.actualPersonMonths, 2)}`, actualProductivity, 'LOC/PM'),
      step('vs assumed', 'actual / assumed productivity', `${fmt(actualProductivity, 0)} / ${fmt(input.assumedProductivity, 0)}`, productivityRatio),
    ],
  );
}

// ---------- everything for one project ----------

export interface GithubTrackingSettings {
  startDate: string;
  method: CompletionMethod;
  hoursPerWeek: number;
  excludedLanguages: string[];
  finished?: boolean;
}

export interface GithubTrackingPlan {
  estimatedLoc: number;
  rate: number;
}

export interface GithubTracking {
  asOf: string;
  elapsed: Traced<number>;
  size: Traced<ActualSize>;
  completion: Traced<CompletionResult>;
  weeks: WeekBucket[];
  cost: ReturnType<typeof approximateCost>;
  burnUp: BurnUpPoint[];
  forecast: ThroughputForecast | null;
  growth: { date: string; loc: number }[];
}

/** Compute every GitHub-based progress input. Feed elapsed, completion and cost into the earned-value engine. */
export function computeGithubTracking(s: RepoSnapshot, settings: GithubTrackingSettings, plan: GithubTrackingPlan): GithubTracking {
  const asOf = s.fetchedAt;
  const size = actualLoc(s, { excludedLanguages: settings.excludedLanguages });
  const completion = percentComplete({
    method: settings.method,
    issues: s.issues,
    actualLoc: size.value.loc,
    estimatedLoc: plan.estimatedLoc,
    finished: settings.finished,
  });
  const weeks = weeklyActivity(s, settings.startDate);
  const ip = completion.value.issues;
  const remaining = ip.total - ip.closed;
  return {
    asOf,
    elapsed: elapsedMonths(settings.startDate, asOf),
    size,
    completion,
    weeks,
    cost: approximateCost(weeks, settings.hoursPerWeek, plan.rate),
    burnUp: burnUp(s, settings.startDate),
    forecast: throughputForecast(weeks.map((w) => w.closed), remaining, asOf),
    growth: codeGrowthSeries(s, { excludedLanguages: settings.excludedLanguages }),
  };
}
