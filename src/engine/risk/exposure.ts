import { fmt, requireNonNegative, requirePositive, requireProbability, step, traced, type Traced } from '../formulaTrace';

export interface Risk {
  id: string;
  name: string;
  probability: number;
  cost: number;
}

/** Risk exposure RE = P × C. */
export function riskExposure(probability: number, cost: number): Traced<number> {
  requireProbability('Probability', probability);
  requireNonNegative('Cost', cost);
  const re = probability * cost;
  return traced(re, [step('Risk exposure', 'RE = P × C', `${fmt(probability)} × ${fmt(cost, 0)}`, re, '$')]);
}

/** Risk leverage = (RE_before − RE_after) / cost of reduction. */
export function riskLeverage(reBefore: number, reAfter: number, reductionCost: number): Traced<number> {
  requirePositive('Cost of reduction', reductionCost);
  const v = (reBefore - reAfter) / reductionCost;
  return traced(v, [step('Leverage', 'RL = (RE_before − RE_after) / cost', `(${fmt(reBefore, 0)} − ${fmt(reAfter, 0)}) / ${fmt(reductionCost, 0)}`, v)]);
}

export function registerTotals(risks: Risk[]): { rows: (Risk & { exposure: number })[]; total: number } {
  const rows = risks.map((r) => ({ ...r, exposure: riskExposure(r.probability, r.cost).value }));
  rows.sort((a, b) => b.exposure - a.exposure);
  return { rows, total: rows.reduce((a, r) => a + r.exposure, 0) };
}
