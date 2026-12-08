import { requireNonNegative } from '../formulaTrace';

export interface TcoOption {
  name: string;
  upfront: number;
  /** Recurring cost per year. */
  annual: number;
}

export interface TcoResult {
  name: string;
  /** Cumulative cost at year 0..N. */
  cumulative: number[];
  total: number;
}

/** Cumulative total cost of ownership over N years. */
export function totalCostOfOwnership(options: TcoOption[], years: number): { results: TcoResult[]; cheapest: string } {
  if (!(Number.isInteger(years) && years >= 1)) throw new RangeError('Years must be ≥ 1');
  const results = options.map((o) => {
    requireNonNegative('Upfront', o.upfront);
    requireNonNegative('Annual', o.annual);
    const cumulative = Array.from({ length: years + 1 }, (_, y) => o.upfront + o.annual * y);
    return { name: o.name, cumulative, total: cumulative[years] };
  });
  const cheapest = results.reduce((a, b) => (b.total < a.total ? b : a)).name;
  return { results, cheapest };
}
