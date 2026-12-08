import { HOURS_PER_PERSON_MONTH, DELPHI_SPREAD_THRESHOLD } from '../../config/app';
import { fmt, step, traced, type Traced } from '../formulaTrace';

export interface DelphiTask {
  name: string;
  /** One estimate (hours) per expert. */
  estimates: number[];
}

export interface DelphiTaskResult {
  name: string;
  min: number;
  max: number;
  mean: number;
  spread: number;
  accepted: boolean;
}

/** Spread = (max − min) / max. */
export function spread(estimates: number[]): number {
  if (estimates.length === 0) throw new RangeError('No estimates');
  const max = Math.max(...estimates);
  const min = Math.min(...estimates);
  return max === 0 ? 0 : (max - min) / max;
}

export function evaluateTask(task: DelphiTask, threshold = DELPHI_SPREAD_THRESHOLD): DelphiTaskResult {
  const min = Math.min(...task.estimates);
  const max = Math.max(...task.estimates);
  const mean = task.estimates.reduce((a, b) => a + b, 0) / task.estimates.length;
  const s = spread(task.estimates);
  return { name: task.name, min, max, mean, spread: s, accepted: s <= threshold + 1e-12 };
}

export interface DelphiRoundResult {
  /** The estimates the experts gave in this round. */
  inputs: DelphiTask[];
  tasks: DelphiTaskResult[];
  allAccepted: boolean;
  totalHours: number;
  effortPm: number;
}

/** Evaluate one round. Panel effort = Σ task means (hours) / hours per PM. */
export function evaluateRound(
  tasks: DelphiTask[],
  threshold = DELPHI_SPREAD_THRESHOLD,
  hoursPerPm = HOURS_PER_PERSON_MONTH,
): Traced<DelphiRoundResult> {
  const results = tasks.map((t) => evaluateTask(t, threshold));
  const totalHours = results.reduce((a, r) => a + r.mean, 0);
  const effortPm = totalHours / hoursPerPm;
  return traced(
    { inputs: tasks, tasks: results, allAccepted: results.every((r) => r.accepted), totalHours, effortPm },
    [
      step('Total hours', 'H = Σ task means', results.map((r) => fmt(r.mean, 1)).join(' + ') || '0', totalHours, 'h'),
      step('Panel effort', 'E = H / hours per PM', `${fmt(totalHours, 1)} / ${hoursPerPm}`, effortPm, 'PM'),
    ],
  );
}

/**
 * Move each expert's estimate part of the way toward the group mean, as
 * happens after experts see the anonymous summary. Deterministic.
 */
export function convergeRound(tasks: DelphiTask[], pull = 0.5): DelphiTask[] {
  return tasks.map((t) => {
    const mean = t.estimates.reduce((a, b) => a + b, 0) / t.estimates.length;
    return { name: t.name, estimates: t.estimates.map((e) => Math.round(e + (mean - e) * pull)) };
  });
}

/** Run rounds until every task is accepted (or maxRounds). Returns every round. */
export function runDelphi(
  initial: DelphiTask[],
  { threshold = DELPHI_SPREAD_THRESHOLD, pull = 0.5, maxRounds = 6 } = {},
): DelphiRoundResult[] {
  const rounds: DelphiRoundResult[] = [];
  let tasks = initial;
  for (let i = 0; i < maxRounds; i++) {
    const r = evaluateRound(tasks, threshold).value;
    rounds.push(r);
    if (r.allAccepted) break;
    tasks = convergeRound(tasks, pull);
  }
  return rounds;
}
