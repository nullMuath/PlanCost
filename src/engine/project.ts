/**
 * Runs every model for one project and gathers the results the UI needs.
 * Still pure: same input, same output.
 */
import { estimateFromLoc } from './estimation/loc';
import { backfireLoc, estimateFromFp, functionPoints, type FpCounts } from './estimation/functionPoints';
import {
  BASIC_COEFFICIENTS,
  COST_DRIVERS,
  cocomoBasic,
  cocomoIntermediate,
  developmentTime,
  driverMultiplier,
  eafFromRatings,
  type CocomoMode,
  type Rating,
} from './estimation/cocomo1';
import {
  MODE_SCALE_FACTORS,
  cocomo2AppComposition,
  cocomo2PostArchitecture,
  mapCocomo1Drivers,
  type ObjectItem,
  type ProductivityRating,
} from './estimation/cocomo2';
import { analogyEffort, mlEffort } from './ml/effortModel';
import { runDelphi, type DelphiRoundResult, type DelphiTask } from './estimation/delphi';
import { reconcile, type MethodEstimate } from './estimation/reconcile';
import { simulate, cumulativeCurve } from './estimation/simulation';
import { compressSchedule, type Feasibility } from './planning/scheduleCompression';
import { criticalPath, type NetworkTask } from './planning/criticalPath';
import { pathProbability, type PertEstimate } from './planning/pert';
import { buildTimeline, type TimelineModel } from './tracking/timeline';
import { registerTotals, type Risk } from './risk/exposure';
import type { Traced } from './formulaTrace';

export type ProjectStatus = 'Draft' | 'In review' | 'Final';

export interface ProjectInput {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  mode: CocomoMode;
  language: string;
  counts: FpCounts;
  sumFi: number;
  /** Cost-driver ratings (unlisted drivers are Nominal). */
  drivers: Record<string, Rating>;
  rate: number;
  /** Client deadline in months from start. */
  deadline: number;
  locProductivity: number;
  fpProductivity: number;
  reusePercent: number;
  icase: ProductivityRating;
  delphiTasks: DelphiTask[];
  risks: Risk[];
  progress: { elapsed: number; percentComplete: number; actualCost: number };
  economics: { annualBenefit: number; annualOperating: number; years: number; discountRate: number };
  /** Where each FP count came from (shown in the Estimate tab). */
  evidence?: Partial<Record<keyof FpCounts, string>>;
  /** Optional explicit object points; otherwise derived from FP counts. */
  objectItems?: ObjectItem[];
  /** COCOMO II scale factor ratings; otherwise derived from the COCOMO I mode. */
  scaleFactors?: Record<string, Rating>;
  /** COCOMO II effort multiplier ratings; otherwise carried over from the COCOMO I drivers. */
  drivers2?: Record<string, Rating>;
}

export interface CostDriverRange {
  id: string;
  name: string;
  low: number;
  high: number;
  current: number;
}

export interface ProjectEstimate {
  fp: ReturnType<typeof functionPoints>;
  loc: Traced<number>;
  kloc: number;
  locMethod: ReturnType<typeof estimateFromLoc>;
  fpMethod: ReturnType<typeof estimateFromFp>;
  basic: ReturnType<typeof cocomoBasic>;
  eaf: Traced<number>;
  intermediate: ReturnType<typeof cocomoIntermediate>;
  appComposition: ReturnType<typeof cocomo2AppComposition>;
  /** COCOMO II Post-Architecture on the same KLOC as COCOMO I. */
  postArchitecture: ReturnType<typeof cocomo2PostArchitecture>;
  scaleFactors: Record<string, Rating>;
  drivers2: Record<string, Rating>;
  /** Machine-learning estimate trained on COCOMO81 (ridge regression on logs). */
  ml: ReturnType<typeof mlEffort>;
  /** The most similar real projects in COCOMO81 (estimation by analogy). */
  analogy: ReturnType<typeof analogyEffort>;
  objectItems: ObjectItem[];
  delphi: DelphiRoundResult[];
  methods: MethodEstimate[];
  final: ReturnType<typeof reconcile>;
  /** Nominal duration from the final effort, months. */
  duration: number;
  team: number;
  budget: number;
  simulation: { p50: number; p80: number; effortP50: number; curve: { x: number; y: number }[] };
  feasibility: Feasibility;
  compression: ReturnType<typeof compressSchedule>;
  costDrivers: CostDriverRange[];
  network: NetworkTask[];
  pertTasks: (PertEstimate & { id: string })[];
  cpm: ReturnType<typeof criticalPath>;
  deadlineProbability: ReturnType<typeof pathProbability>;
  timeline: TimelineModel;
  riskRegister: ReturnType<typeof registerTotals>;
}

/** Rough early-stage mapping from FP counts to COCOMO II object points. */
export function deriveObjectItems(counts: FpCounts): ObjectItem[] {
  return [
    { kind: 'screen', complexity: 'medium', count: counts.EI },
    { kind: 'screen', complexity: 'simple', count: counts.EQ },
    { kind: 'report', complexity: 'medium', count: counts.EO },
    { kind: '3GL', complexity: 'medium', count: Math.round(counts.ILF / 3) },
  ];
}

/** A small phase-based task network whose critical path equals the planned duration. */
export function buildNetwork(duration: number): NetworkTask[] {
  const r = 0.1 * duration;
  const d = 0.3 * duration;
  const c = 0.2 * duration;
  const t = 0.3 * duration;
  const dep = 0.1 * duration;
  return [
    { id: 'R1', name: 'Requirements', duration: r, dependsOn: [] },
    { id: 'D1', name: 'Architecture and data design', duration: d, dependsOn: ['R1'] },
    { id: 'D2', name: 'UI design', duration: d * 0.6, dependsOn: ['R1'] },
    { id: 'C1', name: 'Back-end coding', duration: c, dependsOn: ['D1'] },
    { id: 'C2', name: 'Front-end coding', duration: c * 0.8, dependsOn: ['D1', 'D2'] },
    { id: 'T1', name: 'Integration testing', duration: t * 0.6, dependsOn: ['C1', 'C2'] },
    { id: 'T2', name: 'Acceptance testing', duration: t * 0.4, dependsOn: ['T1'] },
    { id: 'P1', name: 'Deployment', duration: dep, dependsOn: ['T2'] },
  ];
}

export function computeProject(p: ProjectInput): ProjectEstimate {
  const fp = functionPoints({ counts: p.counts, gsc: p.sumFi });
  const loc = backfireLoc(fp.value.fp, p.language);
  const kloc = loc.value / 1000;
  const locMethod = estimateFromLoc({ loc: loc.value, productivity: p.locProductivity, rate: p.rate });
  const fpMethod = estimateFromFp(fp.value.fp, p.fpProductivity, p.rate);
  const basic = cocomoBasic(kloc, p.mode);
  const eaf = eafFromRatings(p.drivers);
  const intermediate = cocomoIntermediate(kloc, p.mode, eaf.value);
  const objectItems = p.objectItems ?? deriveObjectItems(p.counts);
  const appComposition = cocomo2AppComposition({ items: objectItems, reusePercent: p.reusePercent, productivity: p.icase });
  const scaleFactors = { ...MODE_SCALE_FACTORS[p.mode], ...p.scaleFactors };
  const drivers2 = p.drivers2 ?? mapCocomo1Drivers(p.drivers);
  const postArchitecture = cocomo2PostArchitecture({ ksloc: kloc, scaleFactors, drivers: drivers2 });
  const ml = mlEffort(kloc, p.drivers, p.mode);
  const analogy = analogyEffort(kloc, p.drivers);
  const delphi = runDelphi(p.delphiTasks);
  const lastRound = delphi[delphi.length - 1];

  const methods: MethodEstimate[] = [
    { method: 'LOC', effort: locMethod.value.effort, include: true },
    { method: 'Function points', effort: fpMethod.value.effort, include: true },
    { method: 'COCOMO I Basic', effort: basic.value.effort, include: true },
    { method: 'COCOMO I Intermediate', effort: intermediate.value.effort, include: true },
    { method: 'Delphi panel', effort: lastRound.effortPm, include: true },
    {
      method: 'COCOMO II App. Composition',
      effort: appComposition.value.effort,
      include: false,
      note: 'Early-stage model: shown, not averaged',
    },
    {
      method: 'COCOMO II Post-Architecture',
      effort: postArchitecture.value.effort,
      include: false,
      note: 'Compared with COCOMO I: shown, not averaged',
    },
    {
      method: 'Machine learning (COCOMO81)',
      effort: ml.value.effort,
      include: false,
      note: 'Trained on 63 real projects: shown, not averaged',
    },
  ];
  const final = reconcile(methods);
  const effort = final.value.effort;
  const duration = developmentTime(p.mode, effort);
  const team = effort / duration;
  const budget = effort * p.rate;

  const sim = simulate({
    baseEffort: effort,
    exponent: BASIC_COEFFICIENTS[p.mode].b,
    rate: p.rate,
    risks: p.risks,
    seed: hashSeed(p.id),
  });

  const compression = compressSchedule(effort, duration, p.deadline);

  const intermediateCost = intermediate.value.effort * p.rate;
  const costDrivers: CostDriverRange[] = COST_DRIVERS.map((d) => {
    const cur = driverMultiplier(d.id, p.drivers[d.id] ?? 'N');
    const ms = Object.values(d.multipliers) as number[];
    return {
      id: d.id,
      name: d.name,
      low: (intermediateCost * Math.min(...ms)) / cur,
      high: (intermediateCost * Math.max(...ms)) / cur,
      current: intermediateCost,
    };
  })
    .sort((a, b) => b.high - b.low - (a.high - a.low))
    .slice(0, 5);

  const network = buildNetwork(duration);
  const cpm = criticalPath(network);
  const pertTasks = network.map((t) => ({
    id: t.id,
    optimistic: t.duration * 0.8,
    mostLikely: t.duration,
    pessimistic: t.duration * 1.6,
  }));
  const criticalPert = pertTasks.filter((t) => cpm.criticalPath.includes(t.id));
  const deadlineProbability = pathProbability(criticalPert, p.deadline);

  const timeline = buildTimeline({
    plannedDuration: duration,
    effort,
    bac: budget,
    deadline: p.deadline,
    elapsed: p.progress.elapsed,
    percentComplete: p.progress.percentComplete,
    actualCost: p.progress.actualCost,
  });

  return {
    fp,
    loc,
    kloc,
    locMethod,
    fpMethod,
    basic,
    eaf,
    intermediate,
    appComposition,
    postArchitecture,
    scaleFactors,
    drivers2,
    ml,
    analogy,
    objectItems,
    delphi,
    methods,
    final,
    duration,
    team,
    budget,
    simulation: { p50: sim.p50, p80: sim.p80, effortP50: sim.effortP50, curve: cumulativeCurve(sim.costs) },
    feasibility: compression.value.feasibility,
    compression,
    costDrivers,
    network,
    pertTasks,
    cpm,
    deadlineProbability,
    timeline,
    riskRegister: registerTotals(p.risks),
  };
}

/** Stable numeric seed from a string id. */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
