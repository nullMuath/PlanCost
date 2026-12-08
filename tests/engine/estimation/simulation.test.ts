import { describe, expect, it } from 'vitest';
import { cumulativeCurve, mulberry32, percentile, simulate, triangular } from '../../../src/engine';

describe('simulation', () => {
  it('PRNG is repeatable', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('triangular stays in range and hits the mode', () => {
    expect(triangular(0, 0.85, 1, 1.35)).toBeCloseTo(0.85);
    expect(triangular(0.9999999, 0.85, 1, 1.35)).toBeCloseTo(1.35, 3);
    expect(triangular((1 - 0.85) / (1.35 - 0.85), 0.85, 1, 1.35)).toBeCloseTo(1);
  });
  it('percentile interpolates', () => {
    expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(percentile([0, 10], 0.25)).toBe(2.5);
  });
  it('P80 ≥ P50, same seed → same result, risks add cost', () => {
    const base = { baseEffort: 50, exponent: 1.05, rate: 8000, risks: [] };
    const a = simulate({ ...base, seed: 1 });
    const b = simulate({ ...base, seed: 1 });
    expect(a.p50).toBe(b.p50);
    expect(a.p80).toBeGreaterThan(a.p50);
    expect(a.costs).toHaveLength(2000);
    const withRisk = simulate({ ...base, seed: 1, risks: [{ name: 'r', probability: 1, cost: 100000 }] });
    expect(Math.abs(withRisk.p50 - a.p50 - 100000)).toBeLessThan(5000);
  });
  it('curve is monotonic', () => {
    const r = simulate({ baseEffort: 10, exponent: 1.1, rate: 1000, risks: [], runs: 500 });
    const c = cumulativeCurve(r.costs, 20);
    for (let i = 1; i < c.length; i++) expect(c[i].x).toBeGreaterThanOrEqual(c[i - 1].x);
  });
});
