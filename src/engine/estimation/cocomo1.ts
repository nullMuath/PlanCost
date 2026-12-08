import { fmt, requirePositive, step, traced, type Traced } from '../formulaTrace';

export type CocomoMode = 'organic' | 'semidetached' | 'embedded';

export const COCOMO_MODE_LABELS: Record<CocomoMode, string> = {
  organic: 'Organic',
  semidetached: 'Semi-detached',
  embedded: 'Embedded',
};

/** Basic COCOMO constants (Boehm 1981). */
export const BASIC_COEFFICIENTS: Record<CocomoMode, { a: number; b: number; c: number; d: number }> = {
  organic: { a: 2.4, b: 1.05, c: 2.5, d: 0.38 },
  semidetached: { a: 3.0, b: 1.12, c: 2.5, d: 0.35 },
  embedded: { a: 3.6, b: 1.2, c: 2.5, d: 0.32 },
};

/** Intermediate COCOMO 'a' coefficients; b, c, d are the same as Basic. */
export const INTERMEDIATE_A: Record<CocomoMode, number> = {
  organic: 3.2,
  semidetached: 3.0,
  embedded: 2.8,
};

export type Rating = 'VL' | 'L' | 'N' | 'H' | 'VH' | 'XH';
export const RATING_LABELS: Record<Rating, string> = {
  VL: 'Very low',
  L: 'Low',
  N: 'Nominal',
  H: 'High',
  VH: 'Very high',
  XH: 'Extra high',
};

export interface CostDriver {
  id: string;
  name: string;
  group: 'Product' | 'Computer' | 'Personnel' | 'Project';
  multipliers: Partial<Record<Rating, number>>;
}

/** The 15 Intermediate COCOMO cost drivers (Boehm 1981). Nominal = 1.00. */
export const COST_DRIVERS: CostDriver[] = [
  { id: 'RELY', name: 'Required reliability', group: 'Product', multipliers: { VL: 0.75, L: 0.88, N: 1, H: 1.15, VH: 1.4 } },
  { id: 'DATA', name: 'Database size', group: 'Product', multipliers: { L: 0.94, N: 1, H: 1.08, VH: 1.16 } },
  { id: 'CPLX', name: 'Product complexity', group: 'Product', multipliers: { VL: 0.7, L: 0.85, N: 1, H: 1.15, VH: 1.3, XH: 1.65 } },
  { id: 'TIME', name: 'Execution time constraint', group: 'Computer', multipliers: { N: 1, H: 1.11, VH: 1.3, XH: 1.66 } },
  { id: 'STOR', name: 'Main storage constraint', group: 'Computer', multipliers: { N: 1, H: 1.06, VH: 1.21, XH: 1.56 } },
  { id: 'VIRT', name: 'Virtual machine volatility', group: 'Computer', multipliers: { L: 0.87, N: 1, H: 1.15, VH: 1.3 } },
  { id: 'TURN', name: 'Computer turnaround time', group: 'Computer', multipliers: { L: 0.87, N: 1, H: 1.07, VH: 1.15 } },
  { id: 'ACAP', name: 'Analyst capability', group: 'Personnel', multipliers: { VL: 1.46, L: 1.19, N: 1, H: 0.86, VH: 0.71 } },
  { id: 'AEXP', name: 'Applications experience', group: 'Personnel', multipliers: { VL: 1.29, L: 1.13, N: 1, H: 0.91, VH: 0.82 } },
  { id: 'PCAP', name: 'Programmer capability', group: 'Personnel', multipliers: { VL: 1.42, L: 1.17, N: 1, H: 0.86, VH: 0.7 } },
  { id: 'VEXP', name: 'Virtual machine experience', group: 'Personnel', multipliers: { VL: 1.21, L: 1.1, N: 1, H: 0.9 } },
  { id: 'LEXP', name: 'Language experience', group: 'Personnel', multipliers: { VL: 1.14, L: 1.07, N: 1, H: 0.95 } },
  { id: 'MODP', name: 'Modern programming practices', group: 'Project', multipliers: { VL: 1.24, L: 1.1, N: 1, H: 0.91, VH: 0.82 } },
  { id: 'TOOL', name: 'Use of software tools', group: 'Project', multipliers: { VL: 1.24, L: 1.1, N: 1, H: 0.91, VH: 0.83 } },
  { id: 'SCED', name: 'Required development schedule', group: 'Project', multipliers: { VL: 1.23, L: 1.08, N: 1, H: 1.04, VH: 1.1 } },
];

export function driverMultiplier(id: string, rating: Rating): number {
  const d = COST_DRIVERS.find((x) => x.id === id);
  if (!d) throw new RangeError(`Unknown cost driver "${id}"`);
  const m = d.multipliers[rating];
  if (m === undefined) throw new RangeError(`Rating ${rating} is not defined for ${id}`);
  return m;
}

/** EAF = product of multipliers. */
export function effortAdjustmentFactor(multipliers: number[]): Traced<number> {
  multipliers.forEach((m, i) => requirePositive(`Multiplier ${i + 1}`, m));
  const eaf = multipliers.reduce((a, b) => a * b, 1);
  return traced(eaf, [
    step('EAF', 'EAF = Π multipliers', multipliers.length ? multipliers.map((m) => fmt(m)).join(' × ') : '1 (all nominal)', eaf),
  ]);
}

/** EAF from ratings, e.g. { RELY: 'H', CPLX: 'VH' }. Unlisted drivers are Nominal. */
export function eafFromRatings(ratings: Record<string, Rating>): Traced<number> {
  const ms = Object.entries(ratings).map(([id, r]) => driverMultiplier(id, r));
  return effortAdjustmentFactor(ms);
}

export interface CocomoResult {
  effort: number; // PM
  tdev: number; // months
  staff: number; // people
}

function schedule(mode: CocomoMode, effort: number) {
  const { c, d } = BASIC_COEFFICIENTS[mode];
  const tdev = c * Math.pow(effort, d);
  return { tdev, staff: effort / tdev, c, d };
}

/** Development time from effort for a mode: Tdev = c × E^d. */
export function developmentTime(mode: CocomoMode, effort: number): number {
  requirePositive('Effort', effort);
  return schedule(mode, effort).tdev;
}

/** Basic COCOMO: E = a × KLOC^b, Tdev = c × E^d, Staff = E / Tdev. */
export function cocomoBasic(kloc: number, mode: CocomoMode): Traced<CocomoResult> {
  requirePositive('KLOC', kloc);
  const { a, b } = BASIC_COEFFICIENTS[mode];
  const effort = a * Math.pow(kloc, b);
  const { tdev, staff, c, d } = schedule(mode, effort);
  return traced({ effort, tdev, staff }, [
    step('Effort', 'E = a × KLOC^b', `${a} × ${fmt(kloc)}^${b}`, effort, 'PM'),
    step('Duration', 'Tdev = c × E^d', `${c} × ${fmt(effort)}^${d}`, tdev, 'months'),
    step('Team', 'Staff = E / Tdev', `${fmt(effort)} / ${fmt(tdev)}`, staff, 'people'),
  ]);
}

/** Intermediate COCOMO: E = a_i × KLOC^b × EAF. */
export function cocomoIntermediate(kloc: number, mode: CocomoMode, eaf: number): Traced<CocomoResult> {
  requirePositive('KLOC', kloc);
  requirePositive('EAF', eaf);
  const a = INTERMEDIATE_A[mode];
  const { b } = BASIC_COEFFICIENTS[mode];
  const nominal = a * Math.pow(kloc, b);
  const effort = nominal * eaf;
  const { tdev, staff, c, d } = schedule(mode, effort);
  return traced({ effort, tdev, staff }, [
    step('Nominal effort', 'E_nom = a_i × KLOC^b', `${a} × ${fmt(kloc)}^${b}`, nominal, 'PM'),
    step('Effort', 'E = E_nom × EAF', `${fmt(nominal)} × ${fmt(eaf, 3)}`, effort, 'PM'),
    step('Duration', 'Tdev = c × E^d', `${c} × ${fmt(effort)}^${d}`, tdev, 'months'),
    step('Team', 'Staff = E / Tdev', `${fmt(effort)} / ${fmt(tdev)}`, staff, 'people'),
  ]);
}
