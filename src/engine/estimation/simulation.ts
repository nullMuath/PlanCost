import { SIMULATION_RUNS } from '../../config/app';

/** Mulberry32: tiny seeded PRNG so simulations are repeatable. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sample a triangular(min, mode, max) distribution from u ∈ [0,1). */
export function triangular(u: number, min: number, mode: number, max: number): number {
  const fc = (mode - min) / (max - min);
  return u < fc
    ? min + Math.sqrt(u * (max - min) * (mode - min))
    : max - Math.sqrt((1 - u) * (max - min) * (max - mode));
}

export function uniform(u: number, min: number, max: number): number {
  return min + u * (max - min);
}

/** Percentile (0–1) of a sorted ascending array, linear interpolation. */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export interface SimRisk {
  name: string;
  probability: number;
  cost: number;
}

export interface SimulationInput {
  /** Point estimate of effort (PM). */
  baseEffort: number;
  /** Size exponent b (from the COCOMO mode). */
  exponent: number;
  rate: number;
  risks: SimRisk[];
  runs?: number;
  seed?: number;
  size?: [number, number, number];
  ratingNoise?: [number, number];
}

export interface SimulationResult {
  /** Sorted total costs, ascending. */
  costs: number[];
  efforts: number[];
  p10: number;
  p50: number;
  p80: number;
  p90: number;
  mean: number;
  effortP50: number;
  effortP80: number;
}

/**
 * Monte Carlo: size factor ~ triangular(0.85, 1.0, 1.35) applied as factor^b,
 * rating noise ~ uniform(0.90, 1.12), each risk occurs with its probability.
 */
export function simulate({
  baseEffort,
  exponent,
  rate,
  risks,
  runs = SIMULATION_RUNS,
  seed = 42,
  size = [0.85, 1.0, 1.35],
  ratingNoise = [0.9, 1.12],
}: SimulationInput): SimulationResult {
  const rnd = mulberry32(seed);
  const costs: number[] = [];
  const efforts: number[] = [];
  for (let i = 0; i < runs; i++) {
    const sizeFactor = triangular(rnd(), size[0], size[1], size[2]);
    const noise = uniform(rnd(), ratingNoise[0], ratingNoise[1]);
    const effort = baseEffort * Math.pow(sizeFactor, exponent) * noise;
    let cost = effort * rate;
    for (const r of risks) if (rnd() < r.probability) cost += r.cost;
    costs.push(cost);
    efforts.push(effort);
  }
  costs.sort((a, b) => a - b);
  efforts.sort((a, b) => a - b);
  return {
    costs,
    efforts,
    p10: percentile(costs, 0.1),
    p50: percentile(costs, 0.5),
    p80: percentile(costs, 0.8),
    p90: percentile(costs, 0.9),
    mean: costs.reduce((a, b) => a + b, 0) / costs.length,
    effortP50: percentile(efforts, 0.5),
    effortP80: percentile(efforts, 0.8),
  };
}

/** Down-sample the sorted curve to n points: [{x: cost, y: cumulative probability}]. */
export function cumulativeCurve(sorted: number[], n = 80): { x: number; y: number }[] {
  if (sorted.length === 0) return [];
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const p = i / (n - 1);
    out.push({ x: percentile(sorted, p), y: p });
  }
  return out;
}
