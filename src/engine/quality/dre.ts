import { fmt, requireNonNegative, step, traced, type Traced } from '../formulaTrace';

/** Defect removal efficiency: DRE = E / (E + D). E = errors found before release, D = defects after. */
export function dre(errorsBefore: number, defectsAfter: number): Traced<number> {
  requireNonNegative('E', errorsBefore);
  requireNonNegative('D', defectsAfter);
  if (errorsBefore + defectsAfter === 0) throw new RangeError('E + D must be greater than zero');
  const v = errorsBefore / (errorsBefore + defectsAfter);
  return traced(v, [step('DRE', 'DRE = E / (E + D)', `${fmt(errorsBefore)} / (${fmt(errorsBefore)} + ${fmt(defectsAfter)})`, v)]);
}

/** Defects expected after release for a target DRE: D = E × (1 − DRE) / DRE. */
export function defectsForDre(errorsBefore: number, targetDre: number): Traced<number> {
  requireNonNegative('E', errorsBefore);
  if (!(targetDre > 0 && targetDre <= 1)) throw new RangeError('DRE must be in (0, 1]');
  const d = (errorsBefore * (1 - targetDre)) / targetDre;
  return traced(d, [step('Defects after', 'D = E × (1 − DRE) / DRE', `${fmt(errorsBefore)} × (1 − ${fmt(targetDre)}) / ${fmt(targetDre)}`, d)]);
}
