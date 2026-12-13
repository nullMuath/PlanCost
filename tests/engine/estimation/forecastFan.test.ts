import { describe, expect, it } from 'vitest';
import { computeProject, costAtProbability, fanRange } from '../../../src/engine';
import { SAMPLE_PROJECTS } from '../../../src/data/sampleProjects';

describe('forecast fan', () => {
  const curve = [
    { x: 100, y: 0 },
    { x: 200, y: 0.5 },
    { x: 400, y: 1 },
  ];
  it('interpolates cost between points of the curve', () => {
    expect(costAtProbability(curve, 0.25)).toBeCloseTo(150);
    expect(costAtProbability(curve, 0.75)).toBeCloseTo(300);
  });
  it('stays inside the curve at the ends', () => {
    expect(costAtProbability(curve, 0)).toBe(100);
    expect(costAtProbability(curve, 1)).toBe(400);
  });
  it('keeps P10 < P50 < P80 < P90 for every sample project', () => {
    for (const p of SAMPLE_PROJECTS) {
      const { simulation } = computeProject(p);
      const r = fanRange(simulation);
      expect(r.mid).toBe(simulation.p50);
      expect(r.high).toBe(simulation.p80);
      expect(r.low).toBeLessThan(r.mid);
      expect(r.mid).toBeLessThan(r.high);
      expect(r.high).toBeLessThan(r.top);
    }
  });
});
