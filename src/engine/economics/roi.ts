import { fmt, step, traced, type Traced } from '../formulaTrace';

/** ROI = (Σ benefits − Σ costs) / Σ costs × 100%. */
export function roi(benefits: number[], costs: number[]): Traced<number> {
  const b = benefits.reduce((x, y) => x + y, 0);
  const c = costs.reduce((x, y) => x + y, 0);
  if (!(c > 0)) throw new RangeError('Total cost must be positive');
  const value = ((b - c) / c) * 100;
  return traced(value, [step('ROI', 'ROI = (ΣB − ΣC) / ΣC × 100%', `(${fmt(b, 0)} − ${fmt(c, 0)}) / ${fmt(c, 0)} × 100`, value, '%')]);
}
