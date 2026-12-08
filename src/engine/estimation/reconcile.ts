import { fmt, step, traced, type Traced } from '../formulaTrace';

export interface MethodEstimate {
  method: string;
  effort: number; // PM
  /** Excluded methods are shown but not averaged (e.g. early-stage-only models). */
  include: boolean;
  note?: string;
}

export interface ReconcileResult {
  effort: number;
  agreement: number;
  min: number;
  max: number;
  used: MethodEstimate[];
}

/** Final effort = mean of included methods; agreement = min / max. */
export function reconcile(methods: MethodEstimate[]): Traced<ReconcileResult> {
  const used = methods.filter((m) => m.include && Number.isFinite(m.effort) && m.effort > 0);
  if (used.length === 0) throw new RangeError('At least one method must be included');
  const efforts = used.map((m) => m.effort);
  const effort = efforts.reduce((a, b) => a + b, 0) / efforts.length;
  const min = Math.min(...efforts);
  const max = Math.max(...efforts);
  const agreement = min / max;
  return traced({ effort, agreement, min, max, used }, [
    step('Final effort', 'E = mean(methods)', `(${efforts.map((e) => fmt(e, 1)).join(' + ')}) / ${efforts.length}`, effort, 'PM'),
    step('Agreement', 'Agreement = min / max', `${fmt(min, 1)} / ${fmt(max, 1)}`, agreement),
  ]);
}
