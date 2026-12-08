import { fmt, requireNonNegative, requireProbability, step, traced, type Traced } from '../formulaTrace';

export interface Outcome {
  label: string;
  probability: number;
  cost: number;
}

export interface DecisionOption {
  name: string;
  outcomes: Outcome[];
}

/** Expected cost = Σ (path probability × path cost). Probabilities must sum to 1. */
export function expectedCost(option: DecisionOption): Traced<number> {
  const total = option.outcomes.reduce((a, o) => a + o.probability, 0);
  if (Math.abs(total - 1) > 1e-6) throw new RangeError(`Probabilities for "${option.name}" must sum to 1 (got ${fmt(total, 3)})`);
  option.outcomes.forEach((o) => {
    requireProbability('Probability', o.probability);
    requireNonNegative('Cost', o.cost);
  });
  const value = option.outcomes.reduce((a, o) => a + o.probability * o.cost, 0);
  return traced(value, [
    step(
      option.name,
      'E = Σ p × cost',
      option.outcomes.map((o) => `${fmt(o.probability)}×${fmt(o.cost, 0)}`).join(' + '),
      value,
      '$',
    ),
  ]);
}

/** Evaluate every option and pick the cheapest expected cost. */
export function decide(options: DecisionOption[]): { results: { name: string; expected: number }[]; best: string } {
  const results = options.map((o) => ({ name: o.name, expected: expectedCost(o).value }));
  const best = results.reduce((a, b) => (b.expected < a.expected ? b : a)).name;
  return { results, best };
}
