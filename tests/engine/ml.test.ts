import { describe, expect, it } from 'vitest';
import { COST_DRIVERS, EFFORT_MODEL, analogyEffort, driverVector, featureValue, mlEffort, mlFeatures } from '../../src/engine';

describe('trained effort model file', () => {
  it('has one weight per feature and one reference row per project', () => {
    expect(Object.keys(EFFORT_MODEL.weights)).toEqual(EFFORT_MODEL.features);
    expect(EFFORT_MODEL.features.slice(0, 16)).toEqual(['lnKLOC', ...COST_DRIVERS.map((d) => `ln${d.id}`)]);
    expect(EFFORT_MODEL.reference).toHaveLength(EFFORT_MODEL.projects);
    expect(EFFORT_MODEL.scaler.mean).toHaveLength(16);
    expect(EFFORT_MODEL.reference.every((p) => p.kloc > 0 && p.effort > 0 && p.multipliers.length === 15)).toBe(true);
  });
  it('reports the external test on unseen projects', () => {
    const ext = EFFORT_MODEL.evaluation.external;
    expect(ext?.projects).toBeGreaterThan(0);
    for (const m of [ext!.ridge, ext!.knn, ext!.cocomo]) expect(m.pred25).toBeGreaterThanOrEqual(0);
  });
  it('reports the three accuracy results', () => {
    for (const m of [EFFORT_MODEL.evaluation.ridge, EFFORT_MODEL.evaluation.knn, EFFORT_MODEL.evaluation.cocomo]) {
      expect(m.mmre).toBeGreaterThan(0);
      expect(m.pred25).toBeGreaterThanOrEqual(0);
      expect(m.pred25).toBeLessThanOrEqual(1);
    }
  });
});

describe('machine learning estimate', () => {
  it('applies the learned equation', () => {
    const w = EFFORT_MODEL.weights;
    const r = mlEffort(20, { RELY: 'H', ACAP: 'VH' }, 'organic');
    const expected = Math.exp(EFFORT_MODEL.intercept + w.lnKLOC * Math.log(20) + w.lnRELY * Math.log(1.15) + w.lnACAP * Math.log(0.71));
    expect(r.value.effort).toBeCloseTo(expected, 8);
    expect(r.value.a).toBeCloseTo(Math.exp(EFFORT_MODEL.intercept), 10);
    expect(r.value.b).toBe(w.lnKLOC);
    expect(r.steps.at(-1)?.result).toBeCloseTo(expected, 8);
  });
  it('gives each mode its own a and b', () => {
    const w = EFFORT_MODEL.weights;
    const r = mlEffort(20, {}, 'embedded').value;
    expect(r.a).toBeCloseTo(Math.exp(EFFORT_MODEL.intercept + (w.embedded ?? 0)), 10);
    expect(r.b).toBeCloseTo(w.lnKLOC + (w['embedded*lnKLOC'] ?? 0), 10);
    expect(r.effort).toBeCloseTo(r.a * 20 ** r.b, 6);
  });
  it('builds the mode columns', () => {
    const ems = driverVector({});
    expect(featureValue('semidetached', 10, ems, 'semidetached')).toBe(1);
    expect(featureValue('semidetached', 10, ems, 'organic')).toBe(0);
    expect(featureValue('embedded*lnKLOC', 10, ems, 'embedded')).toBeCloseTo(Math.log(10), 12);
    expect(() => featureValue('colour', 10, ems, 'organic')).toThrow(RangeError);
  });
  it('grows with size', () => {
    expect(mlEffort(50, {}).value.effort).toBeGreaterThan(mlEffort(10, {}).value.effort);
  });
  it('builds features from ratings', () => {
    expect(driverVector({ CPLX: 'XH' })[2]).toBe(1.65);
    expect(mlFeatures(Math.E, driverVector({}))).toEqual([1, ...Array(15).fill(0)]);
  });
  it('rejects a bad size', () => {
    expect(() => mlEffort(0, {})).toThrow(RangeError);
    expect(() => analogyEffort(-1, {})).toThrow(RangeError);
  });
});

describe('estimation by analogy', () => {
  it('returns the k closest projects in order', () => {
    const r = analogyEffort(30, { RELY: 'H' }).value;
    expect(r.neighbours).toHaveLength(EFFORT_MODEL.k);
    const d = r.neighbours.map((n) => n.distance);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    expect(r.productivity).toBeCloseTo(r.neighbours.reduce((s, n) => s + n.effort / n.kloc, 0) / r.neighbours.length, 10);
    expect(r.effort).toBeCloseTo(r.productivity * 30, 10);
  });
  it('finds a reference project as its own nearest neighbour', () => {
    const p = EFFORT_MODEL.reference[0];
    const ratings: Record<string, 'VL' | 'L' | 'N' | 'H' | 'VH' | 'XH'> = {};
    COST_DRIVERS.forEach((d, i) => {
      const hit = Object.entries(d.multipliers).find(([, m]) => Math.abs(m - p.multipliers[i]) < 1e-9);
      if (hit) ratings[d.id] = hit[0] as 'VL';
    });
    if (Object.keys(ratings).length === 15) {
      expect(analogyEffort(p.kloc, ratings).value.neighbours[0].distance).toBeCloseTo(0, 6);
    }
  });
});
