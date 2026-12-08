import { fmt, requirePositive, step, traced, type Traced } from '../formulaTrace';

export type Feasibility = 'On track' | 'Compressed' | 'Impossible';

/** Shortest schedule considered achievable, as a share of nominal. */
export const IMPOSSIBLE_RATIO = 0.75;

export interface CompressionResult {
  effort: number;
  extraEffortPercent: number;
  feasibility: Feasibility;
  ratio: number;
}

/**
 * Software equation: compressing the schedule from T_nominal to t multiplies
 * effort by (T_nominal / t)^4. Schedules at or beyond nominal keep nominal effort.
 */
export function compressSchedule(nominalEffort: number, nominalDuration: number, target: number): Traced<CompressionResult> {
  requirePositive('Nominal effort', nominalEffort);
  requirePositive('Nominal duration', nominalDuration);
  requirePositive('Target duration', target);
  const ratio = target / nominalDuration;
  const compressed = target < nominalDuration;
  const factor = compressed ? Math.pow(nominalDuration / target, 4) : 1;
  const effort = nominalEffort * factor;
  const feasibility: Feasibility = !compressed ? 'On track' : ratio >= IMPOSSIBLE_RATIO ? 'Compressed' : 'Impossible';
  return traced({ effort, extraEffortPercent: (factor - 1) * 100, feasibility, ratio }, [
    step('Schedule ratio', 'r = t / T_nom', `${fmt(target)} / ${fmt(nominalDuration)}`, ratio),
    step(
      'Effort',
      'E = E_nom × (T_nom / t)^4',
      compressed
        ? `${fmt(nominalEffort)} × (${fmt(nominalDuration)} / ${fmt(target)})^4`
        : `${fmt(nominalEffort)} × 1 (not compressed)`,
      effort,
      'PM',
    ),
  ]);
}

export interface CompressionPoint {
  t: number;
  effort: number;
  feasibility: Feasibility;
}

/** Points of the effort-vs-duration curve between two durations. */
export function compressionCurve(
  nominalEffort: number,
  nominalDuration: number,
  from: number,
  to: number,
  n = 60,
): CompressionPoint[] {
  const pts: CompressionPoint[] = [];
  for (let i = 0; i < n; i++) {
    const t = from + ((to - from) * i) / (n - 1);
    const r = compressSchedule(nominalEffort, nominalDuration, t).value;
    pts.push({ t, effort: r.effort, feasibility: r.feasibility });
  }
  return pts;
}
