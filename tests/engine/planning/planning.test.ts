import { describe, expect, it } from 'vitest';
import {
  communicationChannels,
  compressSchedule,
  compressionCurve,
  criticalPath,
  normalCdf,
  pathProbability,
  pert,
  splitPhases,
  teamSize,
} from '../../../src/engine';

describe('PERT', () => {
  it('normal CDF', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1)).toBeCloseTo(0.1587, 3);
  });
  it('path probability', () => {
    const r = pathProbability(
      [
        { optimistic: 2, mostLikely: 4, pessimistic: 12 },
        { optimistic: 1, mostLikely: 2, pessimistic: 3 },
      ],
      7,
    ).value;
    expect(r.expected).toBeCloseTo(7);
    expect(r.probability).toBeCloseTo(0.5);
  });
  it('rejects O > M', () => {
    expect(() => pert({ optimistic: 5, mostLikely: 4, pessimistic: 6 })).toThrow();
  });
});

describe('critical path', () => {
  const tasks = [
    { id: 'A', name: 'A', duration: 3, dependsOn: [] },
    { id: 'B', name: 'B', duration: 2, dependsOn: ['A'] },
    { id: 'C', name: 'C', duration: 4, dependsOn: ['A'] },
    { id: 'D', name: 'D', duration: 1, dependsOn: ['B', 'C'] },
  ];
  it('forward and backward pass', () => {
    const r = criticalPath(tasks);
    expect(r.duration).toBe(8);
    expect(r.criticalPath).toEqual(['A', 'C', 'D']);
    const b = r.tasks.find((t) => t.id === 'B')!;
    expect([b.es, b.ef, b.ls, b.lf, b.slack]).toEqual([3, 5, 5, 7, 2]);
  });
  it('detects cycles and unknown deps', () => {
    expect(() => criticalPath([{ id: 'A', name: 'A', duration: 1, dependsOn: ['A'] }])).toThrow(/cycle/);
    expect(() => criticalPath([{ id: 'A', name: 'A', duration: 1, dependsOn: ['Z'] }])).toThrow(/unknown/);
  });
});

describe('team', () => {
  it('channels and size', () => {
    expect(communicationChannels(1).value).toBe(0);
    expect(() => communicationChannels(2.5)).toThrow();
    expect(teamSize(60, 12).value).toBe(5);
  });
});

describe('phases', () => {
  it('40-20-40 split', () => {
    const p = splitPhases(10, 100);
    expect(p.map((x) => x.end)).toEqual([1, 4, 6, 9, 10].map((v) => expect.closeTo(v, 9)));
    expect(p[1].effort).toBeCloseTo(30);
  });
  it('rejects shares not summing to 1', () => {
    expect(() => splitPhases(10, 10, { requirements: 0.5, design: 0.5, coding: 0.5, testing: 0, deployment: 0 })).toThrow();
  });
});

describe('schedule compression', () => {
  it('feasibility bands', () => {
    expect(compressSchedule(100, 10, 12).value.feasibility).toBe('On track');
    expect(compressSchedule(100, 10, 10).value.feasibility).toBe('On track');
    const c = compressSchedule(100, 10, 8).value;
    expect(c.feasibility).toBe('Compressed');
    expect(c.effort).toBeCloseTo(100 * Math.pow(10 / 8, 4));
    expect(compressSchedule(100, 10, 7.4).value.feasibility).toBe('Impossible');
  });
  it('curve covers the range', () => {
    const pts = compressionCurve(100, 10, 5, 15, 11);
    expect(pts[0].t).toBe(5);
    expect(pts[10].t).toBe(15);
    expect(pts[0].effort).toBeCloseTo(1600);
  });
});
