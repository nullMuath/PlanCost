import { describe, expect, it } from 'vitest';
import { littlesLaw, mm1, responseCurve, serversNeeded, utilization } from '../../../src/engine';

describe('capacity', () => {
  it('utilization law', () => {
    expect(utilization(50, 0.01).value).toBeCloseTo(0.5);
  });
  it("Little's law", () => {
    expect(littlesLaw(100, 0.2).value).toBeCloseTo(20);
  });
  it('M/M/1 with c servers and overload', () => {
    const r = mm1(16, 0.1, 2).value;
    expect(r.rho).toBeCloseTo(0.8);
    expect(r.responseTime).toBeCloseTo(0.5);
    const over = mm1(20, 0.1).value;
    expect(over.stable).toBe(false);
    expect(over.responseTime).toBe(Infinity);
  });
  it('servers needed', () => {
    expect(serversNeeded(100, 0.1, 0.7).value).toBe(15);
    expect(serversNeeded(7, 0.1, 0.7).value).toBe(1);
    expect(serversNeeded(0, 0.1, 0.7).value).toBe(1);
    expect(() => serversNeeded(1, 0.1, 1)).toThrow();
  });
  it('hockey-stick curve rises', () => {
    const c = responseCurve(0.1);
    expect(c[0].r).toBeCloseTo(0.1);
    expect(c[c.length - 1].r).toBeGreaterThan(3);
  });
});
