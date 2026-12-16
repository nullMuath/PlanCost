import { describe, expect, it } from 'vitest';
import {
  backfireLoc,
  cocomo2AppComposition,
  cocomo2PostArchitecture,
  mapCocomo1Drivers,
  cocomoBasic,
  cocomoIntermediate,
  complexityAdjustment,
  eafFromRatings,
  effortAdjustmentFactor,
  estimateFromFp,
  estimateFromLoc,
  evaluateRound,
  functionPoints,
  reconcile,
  reportComplexity,
  runDelphi,
  screenComplexity,
  spread,
  sumGsc,
} from '../../../src/engine';

describe('LOC', () => {
  it('computes effort, cost per LOC and cost', () => {
    const r = estimateFromLoc({ loc: 36000, productivity: 600, rate: 9000 });
    expect(r.value).toEqual({ effort: 60, costPerLoc: 15, cost: 540000 });
    expect(r.steps).toHaveLength(3);
    expect(r.steps[0].substituted).toContain('36,000');
  });
  it('rejects bad inputs', () => {
    expect(() => estimateFromLoc({ loc: 0, productivity: 600, rate: 1 })).toThrow(RangeError);
    expect(() => estimateFromLoc({ loc: 10, productivity: -1, rate: 1 })).toThrow(RangeError);
  });
});

describe('function points', () => {
  it('CAF spans 0.65–1.35', () => {
    expect(complexityAdjustment(0)).toBeCloseTo(0.65);
    expect(complexityAdjustment(70)).toBeCloseTo(1.35);
  });
  it('accepts 14 ratings or a sum', () => {
    expect(sumGsc(Array(14).fill(3))).toBe(42);
    expect(sumGsc(42)).toBe(42);
    expect(() => sumGsc([1, 2])).toThrow();
    expect(() => sumGsc(Array(14).fill(6))).toThrow();
    expect(() => sumGsc(71)).toThrow();
  });
  it('supports per-type complexity', () => {
    const r = functionPoints({
      counts: { EI: 1, EO: 1, EQ: 1, ILF: 1, EIF: 1 },
      complexity: { EI: 'complex', EO: 'simple', EQ: 'average', ILF: 'complex', EIF: 'simple' },
      gsc: 35,
    });
    expect(r.value.countTotal).toBe(6 + 4 + 4 + 15 + 5);
    expect(r.value.fp).toBeCloseTo(34);
  });
  it('backfires to LOC and rejects unknown languages', () => {
    expect(backfireLoc(100, 'Java').value).toBe(4600);
    expect(backfireLoc(10, 'X', { X: 7 }).value).toBe(70);
    expect(() => backfireLoc(10, 'Klingon')).toThrow();
  });
  it('FP-based effort', () => {
    const r = estimateFromFp(240, 8, 8000).value;
    expect(r.effort).toBe(30);
    expect(r.costPerFp).toBe(1000);
    expect(r.cost).toBe(240000);
  });
});

describe('COCOMO I', () => {
  it('Basic gives staff = E / T', () => {
    const r = cocomoBasic(32, 'organic').value;
    expect(r.staff).toBeCloseTo(r.effort / r.tdev);
    expect(r.effort).toBeCloseTo(2.4 * Math.pow(32, 1.05));
  });
  it('EAF multiplies ratings, nominal = 1', () => {
    expect(effortAdjustmentFactor([]).value).toBe(1);
    expect(eafFromRatings({ RELY: 'H', CPLX: 'VH' }).value).toBeCloseTo(1.15 * 1.3);
    expect(eafFromRatings({ ACAP: 'N' }).value).toBe(1);
    expect(() => eafFromRatings({ DATA: 'VL' })).toThrow();
    expect(() => eafFromRatings({ NOPE: 'N' })).toThrow();
  });
  it('Intermediate with EAF 1 equals a_i × KLOC^b', () => {
    expect(cocomoIntermediate(10, 'embedded', 1).value.effort).toBeCloseTo(2.8 * Math.pow(10, 1.2));
  });
});

describe('COCOMO II application composition', () => {
  it('classifies screens and reports', () => {
    expect(screenComplexity(2, 2)).toBe('simple');
    expect(screenComplexity(5, 5)).toBe('medium');
    expect(screenComplexity(9, 9)).toBe('difficult');
    expect(reportComplexity(1, 9)).toBe('medium');
    expect(reportComplexity(4, 1)).toBe('medium');
    expect(reportComplexity(3, 6)).toBe('medium');
  });
  it('counts 3GL components as 10', () => {
    const r = cocomo2AppComposition({ items: [{ kind: '3GL', complexity: 'medium', count: 2 }], reusePercent: 0, productivity: 'N' });
    expect(r.value.objectPoints).toBe(20);
    expect(r.value.effort).toBeCloseTo(20 / 13);
  });
  it('rejects bad reuse', () => {
    expect(() => cocomo2AppComposition({ items: [], reusePercent: 120, productivity: 'N' })).toThrow();
  });
});

describe('COCOMO II post-architecture', () => {
  it('matches the nominal 100 KSLOC case', () => {
    const r = cocomo2PostArchitecture({ ksloc: 100, scaleFactors: {}, drivers: {} });
    expect(r.value.sumSf).toBeCloseTo(18.97, 2);
    expect(r.value.exponent).toBeCloseTo(1.0997, 4);
    expect(r.value.eaf).toBe(1);
    expect(r.value.effort).toBeCloseTo(2.94 * Math.pow(100, 1.0997), 6);
    expect(r.value.effort).toBeCloseTo(465.3, 1);
    expect(r.value.scheduleExponent).toBeCloseTo(0.28 + 0.2 * 0.1897, 6);
    expect(r.value.tdev).toBeCloseTo(3.67 * Math.pow(r.value.effort, r.value.scheduleExponent), 6);
    expect(r.value.staff).toBeCloseTo(r.value.effort / r.value.tdev, 6);
    expect(r.steps.map((s) => s.label)).toEqual(['Scale factors', 'Size exponent', 'Effort multipliers', 'Effort', 'Schedule exponent', 'Duration', 'Team']);
  });
  it('uses scale factors and effort multipliers', () => {
    const r = cocomo2PostArchitecture({ ksloc: 10, scaleFactors: { PREC: 'XH', FLEX: 'XH', RESL: 'XH', TEAM: 'XH', PMAT: 'XH' }, drivers: { RELY: 'H', ACAP: 'VH' } });
    expect(r.value.exponent).toBeCloseTo(0.91, 6);
    expect(r.value.eaf).toBeCloseTo(1.1 * 0.71, 6);
    expect(r.value.effort).toBeCloseTo(2.94 * Math.pow(10, 0.91) * 1.1 * 0.71, 6);
  });
  it('stretches the schedule for a compressed SCED', () => {
    const base = cocomo2PostArchitecture({ ksloc: 20, scaleFactors: {}, drivers: {} }).value;
    const fast = cocomo2PostArchitecture({ ksloc: 20, scaleFactors: {}, drivers: { SCED: 'VL' } }).value;
    expect(fast.effort).toBeCloseTo(base.effort * 1.43, 6);
    expect(fast.tdev).toBeCloseTo(base.tdev * 0.75, 6);
  });
  it('carries COCOMO I ratings over', () => {
    expect(mapCocomo1Drivers({ RELY: 'H', AEXP: 'VL', VEXP: 'H', LEXP: 'L', VIRT: 'L', TURN: 'H', MODP: 'H', TOOL: 'VH' })).toEqual({
      RELY: 'H', APEX: 'VL', PLEX: 'H', LTEX: 'L', PVOL: 'L', TOOL: 'VH',
    });
    expect(mapCocomo1Drivers({ DATA: 'VL' })).toEqual({ DATA: 'L' });
  });
  it('rejects bad inputs', () => {
    expect(() => cocomo2PostArchitecture({ ksloc: 0, scaleFactors: {}, drivers: {} })).toThrow(RangeError);
    expect(() => cocomo2PostArchitecture({ ksloc: 5, scaleFactors: { XXXX: 'N' }, drivers: { RUSE: 'VL' } })).toThrow(RangeError);
  });
});

describe('Delphi', () => {
  it('spread and acceptance', () => {
    expect(spread([80, 100])).toBeCloseTo(0.2);
    const r = evaluateRound([
      { name: 'A', estimates: [80, 100, 90] },
      { name: 'B', estimates: [40, 100] },
    ]).value;
    expect(r.tasks[0].accepted).toBe(true);
    expect(r.tasks[1].accepted).toBe(false);
    expect(r.totalHours).toBeCloseTo(90 + 70);
    expect(r.effortPm).toBeCloseTo(160 / 160);
  });
  it('converges in later rounds', () => {
    const rounds = runDelphi([{ name: 'A', estimates: [40, 100, 160] }]);
    expect(rounds.length).toBeGreaterThan(1);
    expect(rounds[rounds.length - 1].allAccepted).toBe(true);
  });
});

describe('reconcile', () => {
  it('averages included methods and reports agreement', () => {
    const r = reconcile([
      { method: 'a', effort: 10, include: true },
      { method: 'b', effort: 20, include: true },
      { method: 'c', effort: 999, include: false },
    ]).value;
    expect(r.effort).toBe(15);
    expect(r.agreement).toBe(0.5);
  });
  it('needs at least one method', () => {
    expect(() => reconcile([{ method: 'x', effort: 3, include: false }])).toThrow();
  });
});
