import { fmt, requireNonNegative, requirePositive, requireProbability, step, traced, type Traced } from '../formulaTrace';

export const MINUTES_PER_DAY = 24 * 60;

/** Allowed downtime = (1 − SLO) × window (in minutes). */
export function allowedDowntime(slo: number, windowDays: number): Traced<number> {
  requireProbability('SLO', slo);
  requirePositive('Window', windowDays);
  const minutes = (1 - slo) * windowDays * MINUTES_PER_DAY;
  return traced(minutes, [
    step('Allowed downtime', 'D = (1 − SLO) × window', `(1 − ${fmt(slo, 5)}) × ${fmt(windowDays)} d × 1440 min/d`, minutes, 'min'),
  ]);
}

/** Error budget = 1 − SLO. */
export function errorBudget(slo: number): number {
  requireProbability('SLO', slo);
  return 1 - slo;
}

/** Burn rate = observed error rate / (1 − SLO). 1 = budget lasts exactly the window. */
export function burnRate(observedErrorRate: number, slo: number): Traced<number> {
  requireNonNegative('Error rate', observedErrorRate);
  const budget = errorBudget(slo);
  if (budget === 0) throw new RangeError('SLO of 100% leaves no error budget');
  const r = observedErrorRate / budget;
  return traced(r, [step('Burn rate', 'B = error rate / (1 − SLO)', `${fmt(observedErrorRate, 5)} / ${fmt(budget, 5)}`, r)]);
}
