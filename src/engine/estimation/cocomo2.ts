import { fmt, requireNonNegative, step, traced, type Traced } from '../formulaTrace';

export type OpComplexity = 'simple' | 'medium' | 'difficult';
export type OpKind = 'screen' | 'report' | '3GL';

/** Object point weights (COCOMO II Application Composition). */
export const OBJECT_POINT_WEIGHTS = {
  screen: { simple: 1, medium: 2, difficult: 3 },
  report: { simple: 2, medium: 5, difficult: 8 },
  '3GL': { simple: 10, medium: 10, difficult: 10 },
} as const;

export type ProductivityRating = 'VL' | 'L' | 'N' | 'H' | 'VH';
/** PROD in NOP per person-month by developer experience / ICASE maturity. */
export const PROD: Record<ProductivityRating, number> = { VL: 4, L: 7, N: 13, H: 25, VH: 50 };

/** Data-source column: 0 = <4 sources, 1 = <8, 2 = 8+. */
function sourceColumn(dataSources: number): 0 | 1 | 2 {
  return dataSources < 4 ? 0 : dataSources < 8 ? 1 : 2;
}

const GRID: OpComplexity[][] = [
  ['simple', 'simple', 'medium'],
  ['simple', 'medium', 'difficult'],
  ['medium', 'difficult', 'difficult'],
];

/** Screen complexity from number of views × data sources. */
export function screenComplexity(views: number, dataSources: number): OpComplexity {
  const row = views < 3 ? 0 : views <= 7 ? 1 : 2;
  return GRID[row][sourceColumn(dataSources)];
}

/** Report complexity from number of sections × data sources. */
export function reportComplexity(sections: number, dataSources: number): OpComplexity {
  const row = sections <= 1 ? 0 : sections <= 3 ? 1 : 2;
  return GRID[row][sourceColumn(dataSources)];
}

export interface ObjectItem {
  kind: OpKind;
  complexity: OpComplexity;
  count: number;
}

export interface AppCompositionInput {
  items: ObjectItem[];
  reusePercent: number;
  productivity: ProductivityRating | number;
}

export interface AppCompositionResult {
  objectPoints: number;
  nop: number;
  prod: number;
  effort: number;
}

/** OP = Σ count × weight; NOP = OP × (100 − %reuse) / 100; Effort = NOP / PROD. */
export function cocomo2AppComposition({ items, reusePercent, productivity }: AppCompositionInput): Traced<AppCompositionResult> {
  if (!(reusePercent >= 0 && reusePercent <= 100)) throw new RangeError('Reuse must be 0–100%');
  let op = 0;
  const parts: string[] = [];
  for (const it of items) {
    requireNonNegative('Object count', it.count);
    const w = OBJECT_POINT_WEIGHTS[it.kind][it.complexity];
    op += it.count * w;
    parts.push(`${it.count}×${w}`);
  }
  const nop = (op * (100 - reusePercent)) / 100;
  const prod = typeof productivity === 'number' ? productivity : PROD[productivity];
  if (!(prod > 0)) throw new RangeError('PROD must be positive');
  const effort = nop / prod;
  return traced({ objectPoints: op, nop, prod, effort }, [
    step('Object points', 'OP = Σ count × weight', parts.join(' + ') || '0', op),
    step('New object points', 'NOP = OP × (100 − %reuse) / 100', `${fmt(op)} × (100 − ${fmt(reusePercent)}) / 100`, nop),
    step('Effort', 'Effort = NOP / PROD', `${fmt(nop)} / ${fmt(prod)}`, effort, 'PM'),
  ]);
}
