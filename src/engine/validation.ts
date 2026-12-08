/**
 * Reference cases with known answers. Used by the unit tests and listed on
 * the Validation page (Expected / Got / Match). Tolerance: 1%.
 */
import { estimateFromLoc } from './estimation/loc';
import { backfireLoc, functionPoints } from './estimation/functionPoints';
import { cocomoBasic, cocomoIntermediate } from './estimation/cocomo1';
import { cocomo2AppComposition } from './estimation/cocomo2';
import { riskExposure } from './risk/exposure';
import { defectsForDre, dre } from './quality/dre';
import { earnedValue } from './tracking/earnedValue';
import { expectedCost } from './economics/decisionTree';
import { pert } from './planning/pert';
import { communicationChannels } from './planning/team';
import { allowedDowntime } from './reliability/slo';
import { parallel, serial } from './reliability/availability';
import { littlesLaw, mm1 } from './capacity/queueing';
import { npv } from './economics/npv';

export const DEFAULT_TOLERANCE = 0.01;

export interface Check {
  label: string;
  expected: number;
  got: number;
  unit?: string;
  /** Relative tolerance (default 1%). */
  tolerance?: number;
}

export interface ValidationCase {
  id: number;
  title: string;
  area: string;
  checks: Check[];
}

/** Relative comparison; falls back to absolute when expected is 0. */
export function matches(c: Check): boolean {
  const tol = c.tolerance ?? DEFAULT_TOLERANCE;
  if (c.expected === 0) return Math.abs(c.got) <= tol;
  return Math.abs(c.got - c.expected) / Math.abs(c.expected) <= tol;
}

export function runValidation(): ValidationCase[] {
  const loc1 = estimateFromLoc({ loc: 36000, productivity: 600, rate: 9000 }).value;
  const loc2 = estimateFromLoc({ loc: 33200, productivity: 620, rate: 8000 }).value;
  const fp3 = functionPoints({ counts: { EI: 13, EO: 10, EQ: 3, ILF: 4, EIF: 2 }, complexity: 'average', gsc: 48 }).value;
  const fp4 = functionPoints({ counts: { EI: 3, EO: 2, EQ: 2, ILF: 1, EIF: 4 }, complexity: 'simple', gsc: 46 }).value;
  const org = cocomoBasic(400, 'organic').value;
  const semi = cocomoBasic(400, 'semidetached').value;
  const emb = cocomoBasic(400, 'embedded').value;
  const inter = cocomoIntermediate(3, 'organic', 1.2 * 1.35 * 0.95 * 1.0).value;
  const c2 = cocomo2AppComposition({
    items: [
      { kind: 'screen', complexity: 'medium', count: 4 },
      { kind: 'report', complexity: 'difficult', count: 2 },
    ],
    reusePercent: 10,
    productivity: 7,
  }).value;
  const eva = earnedValue({ bac: 100000, pv: 50000, ev: 40000, ac: 60000 }).value;
  const pert12 = pert({ optimistic: 2, mostLikely: 4, pessimistic: 12 }).value;
  const q = mm1(8, 0.1).value;

  return [
    {
      id: 1, area: 'Estimation', title: 'LOC 36,000 at 600 LOC/PM and $9,000/PM',
      checks: [
        { label: 'Effort', expected: 60, got: loc1.effort, unit: 'PM' },
        { label: 'Cost per LOC', expected: 15, got: loc1.costPerLoc, unit: '$' },
        { label: 'Cost', expected: 540000, got: loc1.cost, unit: '$' },
      ],
    },
    {
      id: 2, area: 'Estimation', title: 'LOC 33,200 at 620 LOC/PM',
      checks: [{ label: 'Effort', expected: 53.5, got: loc2.effort, unit: 'PM' }],
    },
    {
      id: 3, area: 'Estimation', title: 'FP counts 13/10/3/4/2 (average weights), ΣFi 48, SQL',
      checks: [
        { label: 'Count total', expected: 168, got: fp3.countTotal },
        { label: 'FP', expected: 189.84, got: fp3.fp },
        { label: 'LOC (190 FP × 12)', expected: 2280, got: backfireLoc(Math.round(fp3.fp), 'SQL').value },
      ],
    },
    {
      id: 4, area: 'Estimation', title: 'FP counts 3/2/2/1/4 (simple weights), ΣFi 46',
      checks: [
        { label: 'Count total', expected: 50, got: fp4.countTotal },
        { label: 'FP', expected: 55.5, got: fp4.fp },
      ],
    },
    {
      id: 5, area: 'Estimation', title: 'Basic COCOMO, 400 KLOC',
      checks: [
        { label: 'Organic effort', expected: 1295, got: org.effort, unit: 'PM' },
        { label: 'Organic duration', expected: 38, got: org.tdev, unit: 'months' },
        { label: 'Semi-detached effort', expected: 2462, got: semi.effort, unit: 'PM' },
        { label: 'Embedded effort', expected: 4772, got: emb.effort, unit: 'PM' },
      ],
    },
    {
      id: 6, area: 'Estimation', title: 'Intermediate COCOMO, 3 KLOC, a=3.2, EAF 1.2×1.35×0.95×1.0',
      checks: [{ label: 'Effort', expected: 15.5, got: inter.effort, unit: 'PM' }],
    },
    {
      id: 7, area: 'Estimation', title: 'COCOMO II: 4 medium screens + 2 difficult reports, 10% reuse, PROD 7',
      checks: [
        { label: 'Object points', expected: 24, got: c2.objectPoints },
        { label: 'NOP', expected: 21.6, got: c2.nop },
        { label: 'Effort', expected: 3.086, got: c2.effort, unit: 'PM' },
      ],
    },
    {
      id: 8, area: 'Risk', title: 'Risk exposure 0.8 × $25,200',
      checks: [{ label: 'RE', expected: 20160, got: riskExposure(0.8, 25200).value, unit: '$' }],
    },
    {
      id: 9, area: 'Quality', title: 'Defect removal efficiency',
      checks: [
        { label: 'DRE 180/20', expected: 0.9, got: dre(180, 20).value },
        { label: 'DRE 240/60', expected: 0.8, got: dre(240, 60).value },
        { label: 'D for 95% with E 380', expected: 20, got: defectsForDre(380, 0.95).value },
      ],
    },
    {
      id: 10, area: 'Tracking', title: 'Earned value: BAC 100k, PV 50k, EV 40k, AC 60k',
      checks: [
        { label: 'SV', expected: -10000, got: eva.sv, unit: '$' },
        { label: 'SPI', expected: 0.8, got: eva.spi },
        { label: 'CV', expected: -20000, got: eva.cv, unit: '$' },
        { label: 'CPI', expected: 0.67, got: eva.cpi },
        { label: 'EAC', expected: 150000, got: eva.eac, unit: '$' },
      ],
    },
    {
      id: 11, area: 'Economics', title: 'Make/buy: build = 0.30 × 380k + 0.70 × 450k',
      checks: [
        {
          label: 'Expected cost of build',
          expected: 429000,
          got: expectedCost({
            name: 'Build',
            outcomes: [
              { label: 'Simple', probability: 0.3, cost: 380000 },
              { label: 'Difficult', probability: 0.7, cost: 450000 },
            ],
          }).value,
          unit: '$',
        },
      ],
    },
    {
      id: 12, area: 'Planning', title: 'PERT O=2, M=4, P=12',
      checks: [
        { label: 'te', expected: 5, got: pert12.te },
        { label: 'σ', expected: 1.667, got: pert12.sigma },
      ],
    },
    {
      id: 13, area: 'Planning', title: "Brooks' communication channels",
      checks: [
        { label: 'n = 5', expected: 10, got: communicationChannels(5).value },
        { label: 'n = 10', expected: 45, got: communicationChannels(10).value },
      ],
    },
    {
      id: 14, area: 'Reliability', title: 'SLO 99.9% over 30 days',
      checks: [{ label: 'Allowed downtime', expected: 43.2, got: allowedDowntime(0.999, 30).value, unit: 'min' }],
    },
    {
      id: 15, area: 'Reliability', title: 'Parallel and serial availability',
      checks: [
        { label: '99% ∥ 99%', expected: 0.9999, got: parallel([0.99, 0.99]).value },
        { label: '99% → 99.5%', expected: 0.98505, got: serial([0.99, 0.995]).value },
      ],
    },
    {
      id: 16, area: 'Capacity', title: "M/M/1 and Little's Law",
      checks: [
        { label: 'ρ (S 0.1 s, λ 8/s)', expected: 0.8, got: q.rho },
        { label: 'R', expected: 0.5, got: q.responseTime, unit: 's' },
        { label: 'L (λ 100/s, R 0.2 s)', expected: 20, got: littlesLaw(100, 0.2).value },
      ],
    },
    {
      id: 17, area: 'Economics', title: 'NPV: C0 100,000, CF 40,000 × 3 years, r 10%',
      checks: [{ label: 'NPV', expected: -527, got: npv(100000, [40000, 40000, 40000], 0.1).value, unit: '$' }],
    },
  ];
}
