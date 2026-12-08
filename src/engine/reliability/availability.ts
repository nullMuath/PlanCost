import { fmt, requireNonNegative, requirePositive, requireProbability, step, traced, type Traced } from '../formulaTrace';

/** A = MTBF / (MTBF + MTTR). */
export function availability(mtbf: number, mttr: number): Traced<number> {
  requirePositive('MTBF', mtbf);
  requireNonNegative('MTTR', mttr);
  const a = mtbf / (mtbf + mttr);
  return traced(a, [step('Availability', 'A = MTBF / (MTBF + MTTR)', `${fmt(mtbf)} / (${fmt(mtbf)} + ${fmt(mttr)})`, a)]);
}

/** Components in series: A = Π Ai. */
export function serial(parts: number[]): Traced<number> {
  parts.forEach((p, i) => requireProbability(`A${i + 1}`, p));
  const a = parts.reduce((x, y) => x * y, 1);
  return traced(a, [step('Serial', 'A = Π Ai', parts.map((p) => fmt(p, 5)).join(' × '), a)]);
}

/** Redundant components in parallel: A = 1 − Π (1 − Ai). */
export function parallel(parts: number[]): Traced<number> {
  parts.forEach((p, i) => requireProbability(`A${i + 1}`, p));
  const a = 1 - parts.reduce((x, y) => x * (1 - y), 1);
  return traced(a, [step('Parallel', 'A = 1 − Π (1 − Ai)', `1 − ${parts.map((p) => `(1 − ${fmt(p, 5)})`).join(' × ')}`, a)]);
}

export interface Tier {
  name: string;
  /** Availability of one instance. */
  availability: number;
  /** Number of redundant instances (1 = no redundancy). */
  instances: number;
}

/** Tiers in series, each tier made of identical instances in parallel. */
export function systemAvailability(tiers: Tier[]): Traced<{ total: number; perTier: number[] }> {
  const perTier = tiers.map((t) => {
    if (!(Number.isInteger(t.instances) && t.instances >= 1)) throw new RangeError('Instances must be ≥ 1');
    return parallel(Array(t.instances).fill(t.availability)).value;
  });
  const total = serial(perTier).value;
  return traced({ total, perTier }, [
    ...tiers.map((t, i) =>
      step(
        t.name,
        t.instances > 1 ? 'A = 1 − (1 − a)^n' : 'A = a',
        t.instances > 1 ? `1 − (1 − ${fmt(t.availability, 5)})^${t.instances}` : fmt(t.availability, 5),
        perTier[i],
      ),
    ),
    step('System', 'A = Π tiers', perTier.map((p) => fmt(p, 6)).join(' × '), total),
  ]);
}
