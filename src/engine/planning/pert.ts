import { fmt, requireNonNegative, step, traced, type Traced } from '../formulaTrace';

export interface PertEstimate {
  optimistic: number;
  mostLikely: number;
  pessimistic: number;
}

export interface PertResult {
  te: number;
  sigma: number;
  variance: number;
}

/** te = (O + 4M + P) / 6, σ = (P − O) / 6. */
export function pert({ optimistic: o, mostLikely: m, pessimistic: p }: PertEstimate): Traced<PertResult> {
  requireNonNegative('O', o);
  requireNonNegative('M', m);
  requireNonNegative('P', p);
  if (!(o <= m && m <= p)) throw new RangeError('Need O ≤ M ≤ P');
  const te = (o + 4 * m + p) / 6;
  const sigma = (p - o) / 6;
  return traced({ te, sigma, variance: sigma * sigma }, [
    step('Expected time', 'te = (O + 4M + P) / 6', `(${fmt(o)} + 4×${fmt(m)} + ${fmt(p)}) / 6`, te),
    step('Std deviation', 'σ = (P − O) / 6', `(${fmt(p)} − ${fmt(o)}) / 6`, sigma),
  ]);
}

/** Abramowitz–Stegun approximation of erf (max error ~1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

/** Standard normal cumulative distribution Φ(z). */
export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

export interface PathProbabilityResult {
  expected: number;
  variance: number;
  sigma: number;
  z: number;
  probability: number;
}

/** Probability that a path of PERT tasks finishes by the deadline D. */
export function pathProbability(tasks: PertEstimate[], deadline: number): Traced<PathProbabilityResult> {
  const rs = tasks.map((t) => pert(t).value);
  const expected = rs.reduce((a, r) => a + r.te, 0);
  const variance = rs.reduce((a, r) => a + r.variance, 0);
  const sigma = Math.sqrt(variance);
  const z = sigma === 0 ? (deadline >= expected ? Infinity : -Infinity) : (deadline - expected) / sigma;
  const probability = normalCdf(z);
  return traced({ expected, variance, sigma, z, probability }, [
    step('Path length', 'Σte', rs.map((r) => fmt(r.te)).join(' + '), expected),
    step('Path variance', 'Σσ²', rs.map((r) => fmt(r.variance, 3)).join(' + '), variance),
    step('z-score', 'z = (D − Σte) / √Σσ²', `(${fmt(deadline)} − ${fmt(expected)}) / ${fmt(sigma, 3)}`, z),
    step('Probability', 'P = Φ(z)', `Φ(${fmt(z)})`, probability),
  ]);
}
