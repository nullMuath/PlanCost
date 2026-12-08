import { describe, expect, it } from 'vitest';
import { computeProject } from '../../src/engine';
import { SAMPLE_PROJECTS } from '../../src/data/sampleProjects';

describe('project pipeline', () => {
  for (const p of SAMPLE_PROJECTS) {
    it(`computes ${p.name}`, () => {
      const e = computeProject(p);
      expect(e.final.value.effort).toBeGreaterThan(0);
      expect(e.simulation.p80).toBeGreaterThan(e.simulation.p50);
      expect(e.cpm.duration).toBeCloseTo(e.duration);
      expect(e.costDrivers).toHaveLength(5);
      expect(e.methods.find((m) => m.method.startsWith('COCOMO II'))!.include).toBe(false);
      if (process.env.SHOW) console.log(p.name, {
        fp: e.fp.value.fp.toFixed(0), kloc: e.kloc.toFixed(1),
        methods: e.methods.map((m) => `${m.method}:${m.effort.toFixed(1)}`).join(' | '),
        effort: e.final.value.effort.toFixed(1), dur: e.duration.toFixed(1), team: e.team.toFixed(1),
        p50: e.simulation.p50.toFixed(0), p80: e.simulation.p80.toFixed(0), feas: e.feasibility,
        status: e.timeline.status.label, prob: e.deadlineProbability.value.probability.toFixed(2),
        delphiRounds: e.delphi.length,
      });
    });
  }
});
