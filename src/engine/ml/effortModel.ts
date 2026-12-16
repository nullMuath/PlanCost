/**
 * The machine-learning effort model. It is trained offline by ml/train.py on the COCOMO81 dataset
 * (63 real projects) and only its learned numbers live here, so predictions stay pure and instant.
 */
import MODEL from './effortModel.json';
import { fmt, requirePositive, step, traced, type Traced } from '../formulaTrace';
import { COST_DRIVERS, driverMultiplier, type CocomoMode, type Rating } from '../estimation/cocomo1';

export interface ModelMetrics {
  mmre: number;
  mdmre: number;
  pred25: number;
}

export interface ReferenceProject {
  id: number;
  kloc: number;
  effort: number;
  mode?: string;
  /** The 15 COCOMO I multipliers, in COST_DRIVERS order. */
  multipliers: number[];
}

export interface EffortModel {
  dataset: string;
  trainedOn: string;
  projects: number;
  features: string[];
  lambda: number;
  intercept: number;
  weights: Record<string, number>;
  scaler: { mean: number[]; std: number[] };
  k: number;
  evaluation: {
    method: string;
    ridge: ModelMetrics;
    knn: ModelMetrics;
    cocomo: ModelMetrics;
    cocomoNote: string;
    lambdaChosen: Record<string, number>;
    /** Projects from another dataset that neither the model nor Boehm's constants saw. */
    external?: { dataset: string; projects: number; ridge: ModelMetrics; knn: ModelMetrics; cocomo: ModelMetrics };
  };
  reference: ReferenceProject[];
}

export const EFFORT_MODEL = MODEL as EffortModel;

const DRIVER_IDS = COST_DRIVERS.map((d) => d.id);

/** The 15 multipliers for a project's ratings (unlisted drivers are Nominal = 1). */
export function driverVector(ratings: Record<string, Rating>): number[] {
  return DRIVER_IDS.map((id) => driverMultiplier(id, ratings[id] ?? 'N'));
}

/** Base input (used by the analogy model): [ln KLOC, ln EM_RELY, ..., ln EM_SCED]. */
export function mlFeatures(kloc: number, multipliers: number[]): number[] {
  return [Math.log(kloc), ...multipliers.map((m) => Math.log(m))];
}

/**
 * The value of one named regression feature. Names come from the trained model file, so the app always
 * builds the same columns the model was trained on.
 */
export function featureValue(name: string, kloc: number, multipliers: number[], mode: CocomoMode): number {
  const lnKloc = Math.log(kloc);
  if (name === 'lnKLOC') return lnKloc;
  const driver = DRIVER_IDS.indexOf(name.slice(2));
  if (name.startsWith('ln') && driver >= 0) return Math.log(multipliers[driver]);
  const [flag, times] = name.split('*');
  if ((flag === 'semidetached' || flag === 'embedded') && (times === undefined || times === 'lnKLOC')) {
    const on = mode === flag ? 1 : 0;
    return times ? on * lnKloc : on;
  }
  throw new RangeError(`Unknown model feature: ${name}`);
}

export interface MlPrediction {
  effort: number;
  /** The learned equation in COCOMO form for this mode: PM = a × KLOC^b × Π EM^w. */
  a: number;
  b: number;
}

/**
 * Ridge regression on logs: ln PM = β0 + Σ β_j × x_j. With the mode columns this is
 * PM = a_mode × KLOC^b_mode × Π EM_i^β_i, the same shape as COCOMO with learned numbers.
 */
export function mlEffort(
  kloc: number,
  ratings: Record<string, Rating>,
  mode: CocomoMode = 'organic',
  model: EffortModel = EFFORT_MODEL,
): Traced<MlPrediction> {
  requirePositive('KLOC', kloc);
  const ems = driverVector(ratings);
  const w = (name: string) => model.weights[name] ?? 0;
  const modeOn = mode === 'semidetached' || mode === 'embedded';
  const lnA = model.intercept + (modeOn ? w(mode) : 0);
  const b = w('lnKLOC') + (modeOn ? w(`${mode}*lnKLOC`) : 0);
  const a = Math.exp(lnA);
  const sizeTerm = b * Math.log(kloc);
  const driverTerm = DRIVER_IDS.reduce((sum, id, i) => sum + w(`ln${id}`) * Math.log(ems[i]), 0);
  const lnEffort = model.features.reduce((sum, name) => sum + w(name) * featureValue(name, kloc, ems, mode), model.intercept);
  const effort = Math.exp(lnEffort);
  const nonNominal = DRIVER_IDS.map((id, i) => ({ id, m: ems[i] })).filter((d) => d.m !== 1);
  return traced({ effort, a, b }, [
    step('Learned equation', 'PM = a × KLOC^b × Π EM^β', `${fmt(a, 3)} × KLOC^${fmt(b, 3)} × Π EM^β`, a),
    step('Size term', 'b × ln KLOC', `${fmt(b, 3)} × ln ${fmt(kloc)}`, sizeTerm),
    step(
      'Driver term',
      'Σ β_i × ln EM_i',
      nonNominal.length ? nonNominal.map((d) => `${fmt(w(`ln${d.id}`), 3)} × ln ${fmt(d.m)}`).join(' + ') : '0 (all nominal)',
      driverTerm,
    ),
    step('Log effort', 'ln PM = ln a + size term + driver term', `${fmt(lnA, 3)} + ${fmt(sizeTerm, 3)} + ${fmt(driverTerm, 3)}`, lnEffort),
    step('Effort', 'PM = e^(ln PM)', `e^${fmt(lnEffort, 3)}`, effort, 'PM'),
  ]);
}

export interface Neighbour extends ReferenceProject {
  distance: number;
  /** PM per KLOC. */
  productivity: number;
}

export interface AnalogyResult {
  neighbours: Neighbour[];
  productivity: number;
  effort: number;
}

/**
 * Estimation by analogy (k nearest neighbours): standardise the features, find the k closest
 * real projects, and scale their mean productivity (PM per KLOC) to this project's size.
 */
export function analogyEffort(kloc: number, ratings: Record<string, Rating>, model: EffortModel = EFFORT_MODEL): Traced<AnalogyResult> {
  requirePositive('KLOC', kloc);
  const { mean, std } = model.scaler;
  const z = (f: number[]) => f.map((v, i) => (v - mean[i]) / std[i]);
  const target = z(mlFeatures(kloc, driverVector(ratings)));
  const neighbours = model.reference
    .map((p) => {
      const zp = z(mlFeatures(p.kloc, p.multipliers));
      const distance = Math.sqrt(zp.reduce((s, v, i) => s + (v - target[i]) ** 2, 0));
      return { ...p, distance, productivity: p.effort / p.kloc };
    })
    .sort((x, y) => x.distance - y.distance || x.id - y.id)
    .slice(0, model.k);
  const productivity = neighbours.reduce((s, n) => s + n.productivity, 0) / neighbours.length;
  const effort = productivity * kloc;
  return traced({ neighbours, productivity, effort }, [
    step(
      'Similar projects',
      'k nearest by standardised distance',
      neighbours.map((n) => `#${n.id} (${fmt(n.kloc)} KLOC, ${fmt(n.effort)} PM)`).join(', '),
      neighbours.length,
    ),
    step('Productivity', 'P = mean(PM / KLOC)', neighbours.map((n) => `${fmt(n.effort)} / ${fmt(n.kloc)}`).join(', '), productivity, 'PM/KLOC'),
    step('Effort', 'PM = P × KLOC', `${fmt(productivity, 3)} × ${fmt(kloc)}`, effort, 'PM'),
  ]);
}
