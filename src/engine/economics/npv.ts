import { fmt, requireNonNegative, step, traced, type Traced } from '../formulaTrace';

/** NPV = −C0 + Σ CF_t / (1 + r)^t, t = 1..n. */
export function npv(initialCost: number, cashFlows: number[], rate: number): Traced<number> {
  requireNonNegative('Initial cost', initialCost);
  if (!(rate > -1)) throw new RangeError('Discount rate must be greater than −100%');
  const discounted = cashFlows.map((cf, i) => cf / Math.pow(1 + rate, i + 1));
  const value = -initialCost + discounted.reduce((a, b) => a + b, 0);
  return traced(value, [
    ...cashFlows.map((cf, i) =>
      step(`Year ${i + 1}`, 'CF_t / (1 + r)^t', `${fmt(cf, 0)} / (1 + ${fmt(rate, 3)})^${i + 1}`, discounted[i], '$'),
    ),
    step('NPV', 'NPV = −C0 + Σ discounted', `−${fmt(initialCost, 0)} + ${discounted.map((d) => fmt(d, 0)).join(' + ')}`, value, '$'),
  ]);
}

/**
 * Payback: the first period where cumulative cash flow ≥ 0.
 * flows[0] is period 0 (usually −C0). Returns null when never paid back.
 * `fractional` interpolates within the period.
 */
export function payback(flows: number[]): { period: number | null; fractional: number | null; cumulative: number[] } {
  const cumulative: number[] = [];
  let sum = 0;
  let period: number | null = null;
  let fractional: number | null = null;
  flows.forEach((f, t) => {
    const prev = sum;
    sum += f;
    cumulative.push(sum);
    if (period === null && sum >= 0) {
      period = t;
      fractional = t === 0 || f === 0 ? t : t - 1 + -prev / f;
    }
  });
  return { period, fractional, cumulative };
}
