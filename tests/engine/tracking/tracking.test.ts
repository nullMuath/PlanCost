import { describe, expect, it } from 'vitest';
import { buildTimeline, earnedValue, progressEarnedValue, timelineStatus } from '../../../src/engine';

describe('earned value', () => {
  it('CSI = CPI × SPI', () => {
    const r = earnedValue({ bac: 100, pv: 50, ev: 40, ac: 60 }).value;
    expect(r.csi).toBeCloseTo((40 / 60) * 0.8);
    expect(r.percentScheduled).toBe(0.5);
    expect(r.percentComplete).toBe(0.4);
  });
  it('from progress: linear PV, forecast finish, months behind', () => {
    const r = progressEarnedValue({ bac: 140000, plannedDuration: 14, elapsed: 5, percentComplete: 0.28, actualCost: 50000 }).value;
    expect(r.pv).toBeCloseTo(50000);
    expect(r.ev).toBeCloseTo(39200);
    expect(r.spi).toBeCloseTo(0.784);
    expect(r.forecastFinish).toBeCloseTo(14 / 0.784);
    expect(r.monthsBehind).toBeCloseTo(1.08);
  });
  it('PV caps at BAC after the planned end', () => {
    expect(progressEarnedValue({ bac: 100, plannedDuration: 10, elapsed: 20, percentComplete: 0.5, actualCost: 0 }).value.pv).toBe(100);
  });
});

describe('timeline', () => {
  it('status labels', () => {
    expect(timelineStatus(0, 0, 0).label).toBe('Not started');
    expect(timelineStatus(5, 1, -2).label).toBe('Finished');
    expect(timelineStatus(5, 0.28, 1.08).label).toBe('1.1 months behind');
    expect(timelineStatus(6, 0.8, -0.6).label).toBe('0.6 months ahead');
    expect(timelineStatus(5, 0.5, 0.05).label).toBe('On schedule');
  });
  it('builds phases, overrun zone and scale', () => {
    const t = buildTimeline({ plannedDuration: 14, effort: 100, bac: 800000, deadline: 18, elapsed: 5, percentComplete: 0.28, actualCost: 560000 });
    expect(t.phases).toHaveLength(5);
    expect(t.phases[4].end).toBeCloseTo(14);
    expect(t.doneMonths).toBeCloseTo(3.92);
    expect(t.overrun).not.toBeNull();
    expect(t.overrun!.to).toBeCloseTo(t.forecastFinish);
    expect(t.scaleEnd).toBeGreaterThanOrEqual(18);
  });
  it('not started has no overrun', () => {
    const t = buildTimeline({ plannedDuration: 12, effort: 50, bac: 1, deadline: 12, elapsed: 0, percentComplete: 0, actualCost: 0 });
    expect(t.status.kind).toBe('not-started');
    expect(t.overrun).toBeNull();
    expect(t.forecastFinish).toBe(12);
  });
});
