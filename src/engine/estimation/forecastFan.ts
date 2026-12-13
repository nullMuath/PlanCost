/** Cost range at the end of a project, read from the simulated cumulative curve. */
export interface FanRange {
  /** P10 */
  low: number;
  /** P50 */
  mid: number;
  /** P80 */
  high: number;
  /** P90 */
  top: number;
}

/** Cost at cumulative probability p (0–1), linear interpolation between curve points. */
export function costAtProbability(curve: { x: number; y: number }[], p: number): number {
  if (curve.length === 0) return NaN;
  if (p <= curve[0].y) return curve[0].x;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (p <= b.y) return b.y === a.y ? b.x : a.x + ((b.x - a.x) * (p - a.y)) / (b.y - a.y);
  }
  return curve[curve.length - 1].x;
}

/** The P10 / P50 / P80 / P90 costs that form the forecast fan. */
export function fanRange(simulation: { p50: number; p80: number; curve: { x: number; y: number }[] }): FanRange {
  return {
    low: costAtProbability(simulation.curve, 0.1),
    mid: simulation.p50,
    high: simulation.p80,
    top: costAtProbability(simulation.curve, 0.9),
  };
}
