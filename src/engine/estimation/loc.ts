import { fmt, requirePositive, step, traced, type Traced } from '../formulaTrace';

export interface LocInput {
  /** Estimated lines of code. */
  loc: number;
  /** Productivity in LOC per person-month. */
  productivity: number;
  /** Labour rate per person-month. */
  rate: number;
}

export interface LocResult {
  effort: number; // person-months
  costPerLoc: number;
  cost: number;
}

/** LOC-based estimate: Effort = LOC / productivity, Cost = Effort × rate. */
export function estimateFromLoc({ loc, productivity, rate }: LocInput): Traced<LocResult> {
  requirePositive('LOC', loc);
  requirePositive('Productivity', productivity);
  requirePositive('Rate', rate);
  const effort = loc / productivity;
  const costPerLoc = rate / productivity;
  const cost = effort * rate;
  return traced({ effort, costPerLoc, cost }, [
    step('Effort', 'Effort = LOC / productivity', `${fmt(loc, 0)} / ${fmt(productivity)}`, effort, 'PM'),
    step('Cost per LOC', 'Cost/LOC = rate / productivity', `${fmt(rate)} / ${fmt(productivity)}`, costPerLoc, '$/LOC'),
    step('Cost', 'Cost = Effort × rate', `${fmt(effort)} × ${fmt(rate)}`, cost, '$'),
  ]);
}
