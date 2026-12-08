import { describe, expect, it } from 'vitest';
import { registerTotals, riskExposure, riskLeverage } from '../../../src/engine';

describe('risk', () => {
  it('exposure, leverage and register totals', () => {
    expect(riskExposure(0.5, 1000).value).toBe(500);
    expect(riskLeverage(20000, 5000, 3000).value).toBe(5);
    const r = registerTotals([
      { id: '1', name: 'a', probability: 0.1, cost: 1000 },
      { id: '2', name: 'b', probability: 0.5, cost: 1000 },
    ]);
    expect(r.total).toBe(600);
    expect(r.rows[0].id).toBe('2');
    expect(() => riskExposure(2, 1)).toThrow();
  });
});
