import { fmt, requireNonNegative, step, traced, type Traced } from '../formulaTrace';
import type { CocomoMode, Rating } from './cocomo1';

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

/* ------------------------------------------------------------------ */
/* COCOMO II Post-Architecture model (COCOMO II.2000 calibration).     */
/* ------------------------------------------------------------------ */


/** COCOMO II.2000 constants: PM = A × Size^E × Π EM, TDEV = C × PM^F. */
export const COCOMO2_CONSTANTS = { A: 2.94, B: 0.91, C: 3.67, D: 0.28 } as const;

export interface ScaleFactor {
  id: string;
  name: string;
  weights: Partial<Record<Rating, number>>;
}

/** The five COCOMO II scale factors. They replace the three COCOMO I modes. */
export const SCALE_FACTORS: ScaleFactor[] = [
  { id: 'PREC', name: 'Precedentedness', weights: { VL: 6.2, L: 4.96, N: 3.72, H: 2.48, VH: 1.24, XH: 0 } },
  { id: 'FLEX', name: 'Development flexibility', weights: { VL: 5.07, L: 4.05, N: 3.04, H: 2.03, VH: 1.01, XH: 0 } },
  { id: 'RESL', name: 'Architecture / risk resolution', weights: { VL: 7.07, L: 5.65, N: 4.24, H: 2.83, VH: 1.41, XH: 0 } },
  { id: 'TEAM', name: 'Team cohesion', weights: { VL: 5.48, L: 4.38, N: 3.29, H: 2.19, VH: 1.1, XH: 0 } },
  { id: 'PMAT', name: 'Process maturity', weights: { VL: 7.8, L: 6.24, N: 4.68, H: 3.12, VH: 1.56, XH: 0 } },
];

export interface EffortMultiplier {
  id: string;
  name: string;
  group: 'Product' | 'Platform' | 'Personnel' | 'Project';
  multipliers: Partial<Record<Rating, number>>;
}

/** The 17 COCOMO II Post-Architecture effort multipliers. Nominal = 1.00. */
export const COCOMO2_DRIVERS: EffortMultiplier[] = [
  { id: 'RELY', name: 'Required reliability', group: 'Product', multipliers: { VL: 0.82, L: 0.92, N: 1, H: 1.1, VH: 1.26 } },
  { id: 'DATA', name: 'Database size', group: 'Product', multipliers: { L: 0.9, N: 1, H: 1.14, VH: 1.28 } },
  { id: 'CPLX', name: 'Product complexity', group: 'Product', multipliers: { VL: 0.73, L: 0.87, N: 1, H: 1.17, VH: 1.34, XH: 1.74 } },
  { id: 'RUSE', name: 'Developed for reusability', group: 'Product', multipliers: { L: 0.95, N: 1, H: 1.07, VH: 1.15, XH: 1.24 } },
  { id: 'DOCU', name: 'Documentation match to life-cycle needs', group: 'Product', multipliers: { VL: 0.81, L: 0.91, N: 1, H: 1.11, VH: 1.23 } },
  { id: 'TIME', name: 'Execution time constraint', group: 'Platform', multipliers: { N: 1, H: 1.11, VH: 1.29, XH: 1.63 } },
  { id: 'STOR', name: 'Main storage constraint', group: 'Platform', multipliers: { N: 1, H: 1.05, VH: 1.17, XH: 1.46 } },
  { id: 'PVOL', name: 'Platform volatility', group: 'Platform', multipliers: { L: 0.87, N: 1, H: 1.15, VH: 1.3 } },
  { id: 'ACAP', name: 'Analyst capability', group: 'Personnel', multipliers: { VL: 1.42, L: 1.19, N: 1, H: 0.85, VH: 0.71 } },
  { id: 'PCAP', name: 'Programmer capability', group: 'Personnel', multipliers: { VL: 1.34, L: 1.15, N: 1, H: 0.88, VH: 0.76 } },
  { id: 'PCON', name: 'Personnel continuity', group: 'Personnel', multipliers: { VL: 1.29, L: 1.12, N: 1, H: 0.9, VH: 0.81 } },
  { id: 'APEX', name: 'Applications experience', group: 'Personnel', multipliers: { VL: 1.22, L: 1.1, N: 1, H: 0.88, VH: 0.81 } },
  { id: 'PLEX', name: 'Platform experience', group: 'Personnel', multipliers: { VL: 1.19, L: 1.09, N: 1, H: 0.91, VH: 0.85 } },
  { id: 'LTEX', name: 'Language and tool experience', group: 'Personnel', multipliers: { VL: 1.2, L: 1.09, N: 1, H: 0.91, VH: 0.84 } },
  { id: 'TOOL', name: 'Use of software tools', group: 'Project', multipliers: { VL: 1.17, L: 1.09, N: 1, H: 0.9, VH: 0.78 } },
  { id: 'SITE', name: 'Multisite development', group: 'Project', multipliers: { VL: 1.22, L: 1.09, N: 1, H: 0.93, VH: 0.86, XH: 0.8 } },
  { id: 'SCED', name: 'Required development schedule', group: 'Project', multipliers: { VL: 1.43, L: 1.14, N: 1, H: 1, VH: 1 } },
];

/** COCOMO I driver ids that have a direct COCOMO II counterpart under another name. */
export const COCOMO1_TO_COCOMO2: Record<string, string> = { AEXP: 'APEX', VEXP: 'PLEX', LEXP: 'LTEX', VIRT: 'PVOL' };

/** Nearest rating that a driver defines, so a COCOMO I rating always maps to a valid COCOMO II one. */
const ORDER: Rating[] = ['VL', 'L', 'N', 'H', 'VH', 'XH'];
function nearestDefined(defined: Partial<Record<Rating, number>>, r: Rating): Rating {
  if (defined[r] !== undefined) return r;
  const i = ORDER.indexOf(r);
  for (let k = 1; k < ORDER.length; k++) {
    const toward = i < 2 ? ORDER[i + k] : ORDER[i - k];
    if (toward && defined[toward] !== undefined) return toward;
  }
  return 'N';
}

/**
 * Carries the COCOMO I ratings over to COCOMO II so both models describe the same project.
 * TURN has no COCOMO II counterpart and MODP is covered by the PMAT scale factor, so both are dropped.
 */
export function mapCocomo1Drivers(ratings: Record<string, Rating>): Record<string, Rating> {
  const out: Record<string, Rating> = {};
  for (const [id, r] of Object.entries(ratings)) {
    const target = COCOMO1_TO_COCOMO2[id] ?? id;
    const d = COCOMO2_DRIVERS.find((x) => x.id === target);
    if (d) out[target] = nearestDefined(d.multipliers, r);
  }
  return out;
}

/**
 * Default scale factors from the COCOMO I mode: an organic project is familiar and flexible,
 * an embedded one is new and tightly constrained. The other three factors stay Nominal.
 */
export const MODE_SCALE_FACTORS: Record<CocomoMode, Record<string, Rating>> = {
  organic: { PREC: 'H', FLEX: 'H', RESL: 'N', TEAM: 'N', PMAT: 'N' },
  semidetached: { PREC: 'N', FLEX: 'N', RESL: 'N', TEAM: 'N', PMAT: 'N' },
  embedded: { PREC: 'L', FLEX: 'VL', RESL: 'N', TEAM: 'N', PMAT: 'N' },
};

export function scaleFactorWeight(id: string, rating: Rating): number {
  const f = SCALE_FACTORS.find((x) => x.id === id);
  if (!f) throw new RangeError(`Unknown scale factor "${id}"`);
  const w = f.weights[rating];
  if (w === undefined) throw new RangeError(`Rating ${rating} is not defined for ${id}`);
  return w;
}

export function cocomo2Multiplier(id: string, rating: Rating): number {
  const d = COCOMO2_DRIVERS.find((x) => x.id === id);
  if (!d) throw new RangeError(`Unknown COCOMO II driver "${id}"`);
  const m = d.multipliers[rating];
  if (m === undefined) throw new RangeError(`Rating ${rating} is not defined for ${id}`);
  return m;
}

export interface PostArchitectureInput {
  /** Size in thousands of source lines of code. */
  ksloc: number;
  /** Scale factor ratings; unlisted factors are Nominal. */
  scaleFactors: Record<string, Rating>;
  /** Effort multiplier ratings; unlisted drivers are Nominal. */
  drivers: Record<string, Rating>;
}

export interface PostArchitectureResult {
  sumSf: number;
  /** Size exponent E = B + 0.01 × ΣSF. */
  exponent: number;
  /** Product of the 17 effort multipliers. */
  eaf: number;
  effort: number; // PM
  /** Schedule exponent F = D + 0.2 × (E − B). */
  scheduleExponent: number;
  tdev: number; // months
  staff: number; // people
}

/**
 * COCOMO II Post-Architecture:
 * E = B + 0.01 × ΣSF, PM = A × KSLOC^E × Π EM, F = D + 0.2 × (E − B), TDEV = C × PM_NS^F × SCED%/100.
 * PM_NS is the effort without the SCED multiplier; SCED% is 100 for a nominal schedule.
 */
export function cocomo2PostArchitecture({ ksloc, scaleFactors, drivers }: PostArchitectureInput): Traced<PostArchitectureResult> {
  if (!(Number.isFinite(ksloc) && ksloc > 0)) throw new RangeError(`KSLOC must be a positive number (got ${ksloc})`);
  const { A, B, C, D } = COCOMO2_CONSTANTS;
  const sfs = SCALE_FACTORS.map((f) => scaleFactorWeight(f.id, scaleFactors[f.id] ?? 'N'));
  const sumSf = sfs.reduce((a, b) => a + b, 0);
  const exponent = B + 0.01 * sumSf;
  const listed = Object.entries(drivers).filter(([, r]) => r !== 'N');
  const ems = listed.map(([id, r]) => cocomo2Multiplier(id, r));
  const eaf = ems.reduce((a, b) => a * b, 1);
  const sced = drivers.SCED ?? 'N';
  const scedM = cocomo2Multiplier('SCED', sced);
  const scedPct = { VL: 75, L: 85, N: 100, H: 130, VH: 160, XH: 160 }[sced];
  const nominal = A * Math.pow(ksloc, exponent);
  const effort = nominal * eaf;
  const effortNs = effort / scedM;
  const scheduleExponent = D + 0.2 * (exponent - B);
  const tdev = C * Math.pow(effortNs, scheduleExponent) * (scedPct / 100);
  const staff = effort / tdev;
  return traced({ sumSf, exponent, eaf, effort, scheduleExponent, tdev, staff }, [
    step('Scale factors', 'ΣSF = PREC + FLEX + RESL + TEAM + PMAT', sfs.map((w) => fmt(w)).join(' + '), sumSf),
    step('Size exponent', 'E = B + 0.01 × ΣSF', `${B} + 0.01 × ${fmt(sumSf)}`, exponent),
    step('Effort multipliers', 'EAF = Π EM', ems.length ? ems.map((m) => fmt(m)).join(' × ') : '1 (all nominal)', eaf),
    step('Effort', 'PM = A × KSLOC^E × EAF', `${A} × ${fmt(ksloc)}^${fmt(exponent, 4)} × ${fmt(eaf, 3)}`, effort, 'PM'),
    step('Schedule exponent', 'F = D + 0.2 × (E − B)', `${D} + 0.2 × (${fmt(exponent, 4)} − ${B})`, scheduleExponent),
    step('Duration', 'TDEV = C × PM^F', `${C} × ${fmt(effortNs)}^${fmt(scheduleExponent, 4)}${scedPct === 100 ? '' : ` × ${scedPct}%`}`, tdev, 'months'),
    step('Team', 'Staff = PM / TDEV', `${fmt(effort)} / ${fmt(tdev)}`, staff, 'people'),
  ]);
}
