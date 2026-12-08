import { fmt, requireNonNegative, requirePositive, step, traced, type Traced } from '../formulaTrace';

/** Brooks: communication channels = n(n − 1) / 2. */
export function communicationChannels(n: number): Traced<number> {
  requireNonNegative('Team size', n);
  if (!Number.isInteger(n)) throw new RangeError('Team size must be a whole number');
  const c = (n * (n - 1)) / 2;
  return traced(c, [step('Channels', 'C = n(n − 1) / 2', `${n} × (${n} − 1) / 2`, c)]);
}

/** Average team size = Effort / Duration. */
export function teamSize(effort: number, duration: number): Traced<number> {
  requirePositive('Effort', effort);
  requirePositive('Duration', duration);
  const n = effort / duration;
  return traced(n, [step('Team size', 'N = E / T', `${fmt(effort)} / ${fmt(duration)}`, n, 'people')]);
}
