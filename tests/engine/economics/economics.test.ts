import { describe, expect, it } from 'vitest';
import { decide, expectedCost, npv, payback, roi, totalCostOfOwnership } from '../../../src/engine';

describe('economics', () => {
  it('NPV at 0% equals the plain sum', () => {
    expect(npv(100, [50, 60], 0).value).toBe(10);
  });
  it('ROI', () => {
    expect(roi([150], [100]).value).toBe(50);
    expect(() => roi([1], [0])).toThrow();
  });
  it('payback period with interpolation', () => {
    const r = payback([-100, 40, 40, 40]);
    expect(r.period).toBe(3);
    expect(r.fractional).toBeCloseTo(2.5);
    expect(r.cumulative).toEqual([-100, -60, -20, 20]);
    expect(payback([-100, 10]).period).toBeNull();
  });
  it('decision tree picks the cheapest option', () => {
    const r = decide([
      { name: 'Build', outcomes: [{ label: 'ok', probability: 1, cost: 400 }] },
      { name: 'Buy', outcomes: [{ label: 'a', probability: 0.5, cost: 200 }, { label: 'b', probability: 0.5, cost: 500 }] },
    ]);
    expect(r.best).toBe('Buy');
    expect(r.results[1].expected).toBe(350);
    expect(() => expectedCost({ name: 'x', outcomes: [{ label: 'a', probability: 0.4, cost: 1 }] })).toThrow();
  });
  it('total cost of ownership', () => {
    const r = totalCostOfOwnership(
      [
        { name: 'Build', upfront: 100, annual: 10 },
        { name: 'Buy', upfront: 20, annual: 40 },
      ],
      3,
    );
    expect(r.results[0].cumulative).toEqual([100, 110, 120, 130]);
    expect(r.results[1].total).toBe(140);
    expect(r.cheapest).toBe('Build');
  });
});
