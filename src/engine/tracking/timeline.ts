import { DEFAULT_PHASE_SPLIT, splitPhases, type Phase, type PhaseId } from '../planning/phases';
import { progressEarnedValue, type ProgressResult } from './earnedValue';

export type TimelineStatusKind = 'not-started' | 'on-schedule' | 'behind' | 'ahead' | 'finished';

export interface TimelineStatus {
  kind: TimelineStatusKind;
  label: string;
}

export interface TimelineInput {
  plannedDuration: number;
  effort: number;
  bac: number;
  deadline: number;
  elapsed: number;
  /** 0–1 */
  percentComplete: number;
  actualCost: number;
  split?: Record<PhaseId, number>;
  /** Months of difference treated as "on schedule". */
  tolerance?: number;
}

export interface TimelineModel {
  phases: Phase[];
  plannedDuration: number;
  deadline: number;
  elapsed: number;
  /** Work done expressed in planned months: %complete × T_plan. */
  doneMonths: number;
  forecastFinish: number;
  /** Overrun zone between planned finish and forecast finish (null when none). */
  overrun: { from: number; to: number } | null;
  scaleEnd: number;
  status: TimelineStatus;
  eva: ProgressResult;
}

export function timelineStatus(elapsed: number, percentComplete: number, monthsBehind: number, tolerance = 0.1): TimelineStatus {
  if (percentComplete >= 1) return { kind: 'finished', label: 'Finished' };
  if (elapsed <= 0 && percentComplete <= 0) return { kind: 'not-started', label: 'Not started' };
  if (monthsBehind > tolerance) return { kind: 'behind', label: `${monthsBehind.toFixed(1)} months behind` };
  if (monthsBehind < -tolerance) return { kind: 'ahead', label: `${(-monthsBehind).toFixed(1)} months ahead` };
  return { kind: 'on-schedule', label: 'On schedule' };
}

/** Build everything the project timeline chart needs. */
export function buildTimeline(input: TimelineInput): TimelineModel {
  const { plannedDuration, effort, bac, deadline, elapsed, percentComplete, actualCost } = input;
  const phases = splitPhases(plannedDuration, effort, input.split ?? DEFAULT_PHASE_SPLIT);
  const eva = progressEarnedValue({ bac, plannedDuration, elapsed, percentComplete, actualCost }).value;
  const started = elapsed > 0 || percentComplete > 0;
  const forecastFinish = started ? eva.forecastFinish : plannedDuration;
  const overrun = forecastFinish > plannedDuration + 1e-9 ? { from: plannedDuration, to: forecastFinish } : null;
  const rawEnd = Math.max(plannedDuration, deadline, Math.min(forecastFinish, plannedDuration * 3), elapsed);
  const scaleEnd = Math.ceil(rawEnd * 1.08);
  return {
    phases,
    plannedDuration,
    deadline,
    elapsed,
    doneMonths: percentComplete * plannedDuration,
    forecastFinish,
    overrun,
    scaleEnd,
    status: timelineStatus(elapsed, percentComplete, eva.monthsBehind, input.tolerance),
    eva,
  };
}
