import { describe, expect, it } from 'vitest';
import { allowedDowntime, availability, burnRate, errorBudget, parallel, serial, systemAvailability } from '../../../src/engine';

describe('availability', () => {
  it('MTBF / (MTBF + MTTR)', () => {
    expect(availability(999, 1).value).toBeCloseTo(0.999);
  });
  it('tiers in series with redundancy', () => {
    const r = systemAvailability([
      { name: 'LB', availability: 0.99, instances: 2 },
      { name: 'DB', availability: 0.995, instances: 1 },
    ]).value;
    expect(r.perTier[0]).toBeCloseTo(0.9999);
    expect(r.total).toBeCloseTo(0.9999 * 0.995);
    expect(serial([]).value).toBe(1);
    expect(parallel([0.5]).value).toBe(0.5);
  });
  it('rejects out-of-range availability', () => {
    expect(() => serial([1.2])).toThrow();
  });
});

describe('SLO', () => {
  it('error budget and burn rate', () => {
    expect(errorBudget(0.999)).toBeCloseTo(0.001);
    expect(burnRate(0.002, 0.999).value).toBeCloseTo(2);
    expect(allowedDowntime(0.99, 1).value).toBeCloseTo(14.4);
    expect(() => burnRate(0.1, 1)).toThrow();
  });
});
