import { fmt, requireNonNegative, requirePositive, step, traced, type Traced } from '../formulaTrace';

export type FpType = 'EI' | 'EO' | 'EQ' | 'ILF' | 'EIF';
export type FpComplexity = 'simple' | 'average' | 'complex';

export const FP_TYPES: FpType[] = ['EI', 'EO', 'EQ', 'ILF', 'EIF'];

export const FP_TYPE_NAMES: Record<FpType, string> = {
  EI: 'External inputs',
  EO: 'External outputs',
  EQ: 'External inquiries',
  ILF: 'Internal logical files',
  EIF: 'External interface files',
};

/** IFPUG weighting factors (simple / average / complex). */
export const FP_WEIGHTS: Record<FpType, Record<FpComplexity, number>> = {
  EI: { simple: 3, average: 4, complex: 6 },
  EO: { simple: 4, average: 5, complex: 7 },
  EQ: { simple: 3, average: 4, complex: 6 },
  ILF: { simple: 7, average: 10, complex: 15 },
  EIF: { simple: 5, average: 7, complex: 10 },
};

/** The 14 general system characteristics (each rated 0–5). */
export const GENERAL_SYSTEM_CHARACTERISTICS = [
  'Data communications',
  'Distributed data processing',
  'Performance',
  'Heavily used configuration',
  'Transaction rate',
  'Online data entry',
  'End-user efficiency',
  'Online update',
  'Complex processing',
  'Reusability',
  'Installation ease',
  'Operational ease',
  'Multiple sites',
  'Facilitate change',
] as const;

export type FpCounts = Record<FpType, number>;

export interface FpInput {
  counts: FpCounts;
  /** One complexity for all types, or one per type. Default: average. */
  complexity?: FpComplexity | Record<FpType, FpComplexity>;
  /** Either the 14 ratings (0–5) or their sum ΣFi (0–70). */
  gsc: number[] | number;
}

export interface FpResult {
  countTotal: number;
  sumFi: number;
  caf: number;
  fp: number;
  weights: Record<FpType, number>;
}

export function sumGsc(gsc: number[] | number): number {
  if (typeof gsc === 'number') {
    if (!(gsc >= 0 && gsc <= 70)) throw new RangeError(`ΣFi must be 0–70 (got ${gsc})`);
    return gsc;
  }
  if (gsc.length !== 14) throw new RangeError(`Expected 14 system characteristics (got ${gsc.length})`);
  for (const f of gsc) {
    if (!(f >= 0 && f <= 5)) throw new RangeError(`Each characteristic must be 0–5 (got ${f})`);
  }
  return gsc.reduce((a, b) => a + b, 0);
}

/** CAF = 0.65 + 0.01 × ΣFi */
export function complexityAdjustment(sumFi: number): number {
  return 0.65 + 0.01 * sumFi;
}

/** Function points: FP = CountTotal × (0.65 + 0.01 × ΣFi). */
export function functionPoints({ counts, complexity = 'average', gsc }: FpInput): Traced<FpResult> {
  const weights = {} as Record<FpType, number>;
  let countTotal = 0;
  const parts: string[] = [];
  for (const t of FP_TYPES) {
    const c = counts[t] ?? 0;
    requireNonNegative(`${t} count`, c);
    const cx = typeof complexity === 'string' ? complexity : complexity[t];
    const w = FP_WEIGHTS[t][cx];
    weights[t] = w;
    countTotal += c * w;
    parts.push(`${c}×${w}`);
  }
  const sumFi = sumGsc(gsc);
  const caf = complexityAdjustment(sumFi);
  const fp = countTotal * caf;
  return traced({ countTotal, sumFi, caf, fp, weights }, [
    step('Count total', 'CT = Σ count × weight', parts.join(' + '), countTotal),
    step('Adjustment', 'CAF = 0.65 + 0.01 × ΣFi', `0.65 + 0.01 × ${fmt(sumFi)}`, caf),
    step('Function points', 'FP = CT × CAF', `${fmt(countTotal)} × ${fmt(caf)}`, fp, 'FP'),
  ]);
}

/** LOC per function point (backfiring), editable by passing your own table. */
export const LOC_PER_FP: Record<string, number> = {
  Assembly: 320,
  C: 128,
  'COBOL/Fortran': 105,
  Pascal: 90,
  Ada: 70,
  'C++': 64,
  Java: 46,
  'Visual Basic': 32,
  'OO languages': 30,
  Smalltalk: 22,
  'Code generators': 15,
  SQL: 12,
  Spreadsheets: 6,
  Graphical: 4,
};

export function backfireLoc(
  fp: number,
  language: string,
  table: Record<string, number> = LOC_PER_FP,
): Traced<number> {
  requireNonNegative('FP', fp);
  const ratio = table[language];
  if (ratio === undefined) throw new RangeError(`Unknown language "${language}"`);
  const loc = fp * ratio;
  return traced(loc, [
    step('Backfired LOC', 'LOC = FP × LOC-per-FP', `${fmt(fp)} × ${ratio} (${language})`, loc, 'LOC'),
  ]);
}

export interface FpEffortResult {
  effort: number;
  costPerFp: number;
  cost: number;
}

/** FP-based estimate: Effort = FP / productivity, Cost per FP = rate / productivity. */
export function estimateFromFp(fp: number, productivity: number, rate: number): Traced<FpEffortResult> {
  requireNonNegative('FP', fp);
  requirePositive('Productivity', productivity);
  requirePositive('Rate', rate);
  const effort = fp / productivity;
  const costPerFp = rate / productivity;
  const cost = effort * rate;
  return traced({ effort, costPerFp, cost }, [
    step('Effort', 'Effort = FP / productivity', `${fmt(fp)} / ${fmt(productivity)}`, effort, 'PM'),
    step('Cost per FP', 'Cost/FP = rate / productivity', `${fmt(rate)} / ${fmt(productivity)}`, costPerFp, '$/FP'),
    step('Cost', 'Cost = Effort × rate', `${fmt(effort)} × ${fmt(rate)}`, cost, '$'),
  ]);
}
