/**
 * Changes to a project's inputs, to test or to save. The assistant only proposes
 * which inputs to change; the engine recalculates before and after.
 * Used by the browser and the server.
 */
import {
  COCOMO_MODE_LABELS,
  COST_DRIVERS,
  FP_TYPES,
  FP_TYPE_NAMES,
  IMPOSSIBLE_RATIO,
  LOC_PER_FP,
  RATING_LABELS,
  communicationChannels,
  compressSchedule,
  computeProject,
  npv,
  type CocomoMode,
  type Feasibility,
  type FpCounts,
  type ProjectEstimate,
  type ProjectInput,
  type ProjectStatus,
  type Rating,
} from '../engine';
import { derivedInputs } from '../data/derivedInputs';
import type { TabId } from '../pages/project/tabs';
import { getLang, ltr, say, tr } from '../i18n';

/** test: only calculated. suggest: offered to the person. make: the person asked for it, so it is saved. */
export type ActionKind = 'test' | 'suggest' | 'make';

export interface WhatIfPatch {
  /** New client deadline, months. */
  deadline?: number;
  /** Scope change in percent: −20 removes a fifth of the function points. */
  scopePercent?: number;
  /** Team size to test. An analysis only: team size is a result, not an input. */
  teamSize?: number;
  language?: string;
  mode?: CocomoMode;
  rate?: number;
  drivers?: { id: string; rating: Rating }[];
  removeRisks?: string[];
  addRisks?: { name: string; probability: number; cost: number }[];
  updateRisks?: { name: string; newName?: string; probability?: number; cost?: number }[];
  /** New totals for the counts that change. */
  counts?: Partial<FpCounts>;
  sumFi?: number;
  progress?: { elapsed?: number; percentDone?: number; spent?: number };
  economics?: { annualBenefit?: number; annualOperating?: number; years?: number; discountPercent?: number };
  name?: string;
  status?: ProjectStatus;
}

/** One change in words, and where to see it. `field` matches a data-field attribute in that tab. */
export interface Change {
  text: string;
  tab: TabId;
  field: string;
}

export interface Headline {
  p50: number;
  p80: number;
  effort: number;
  duration: number;
  team: number;
  feasibility: Feasibility;
  deadlineChance: number;
  npv: number;
}

export interface TeamAnalysis {
  size: number;
  months: number;
  effort: number;
  feasibility: Feasibility;
  channelsBefore: number;
  channelsAfter: number;
}

export interface WhatIfResult {
  patch: WhatIfPatch;
  changes: Change[];
  before: Headline;
  after: Headline;
  team?: TeamAnalysis;
  /** False when there is nothing to save (a team-size analysis). */
  applicable: boolean;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const between = (v: unknown, lo: number, hi: number) => (isNum(v) && v >= lo && v <= hi ? v : undefined);
const whole = (v: unknown, lo: number, hi: number) => (isNum(v) ? between(Math.round(v), lo, hi) : undefined);
/** A probability from 0 to 1. "40" means 40%. */
const chance = (v: unknown) => between(isNum(v) && v > 1 ? v / 100 : v, 0, 1);
const object = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
const objects = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).map(object) : []);
const words = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const RATINGS = Object.keys(RATING_LABELS) as Rating[];
/** The rating itself, or the nearest one this driver has ("extra high" does not exist for every driver). */
function nearestRating(id: unknown, rating: unknown): Rating | undefined {
  const at = RATINGS.indexOf(rating as Rating);
  const allowed = RATINGS.filter((x) => COST_DRIVERS.find((d) => d.id === id)?.multipliers[x] !== undefined);
  if (at < 0 || allowed.length === 0) return undefined;
  return allowed.reduce((a, b) => (Math.abs(RATINGS.indexOf(b) - at) < Math.abs(RATINGS.indexOf(a) - at) ? b : a));
}

/** The defined fields that differ from what is there now, or undefined when none do. */
function differing<T extends object>(next: T, now: object): T | undefined {
  const kept = Object.entries(next).filter(([k, v]) => v !== undefined && v !== (now as Record<string, unknown>)[k]);
  return kept.length ? (Object.fromEntries(kept) as T) : undefined;
}

/** Keep only valid fields that change something. Patches come from a model or from parsed text, so nothing is trusted. */
export function cleanPatch(raw: unknown, project: ProjectInput): WhatIfPatch {
  const r = object(raw);
  const recorded = (name: unknown) => (typeof name === 'string' ? project.risks.find((x) => same(x.name, name)) : undefined);
  const out: WhatIfPatch = {
    ...differing(
      {
        deadline: between(r.deadline, 0.5, 240),
        sumFi: whole(r.sumFi, 0, 70),
        rate: between(r.rate, 1, 1e6),
        language: typeof r.language === 'string' && Object.hasOwn(LOC_PER_FP, r.language) ? r.language : undefined,
        mode: typeof r.mode === 'string' && Object.hasOwn(COCOMO_MODE_LABELS, r.mode) ? (r.mode as CocomoMode) : undefined,
        name: words(r.name, 80),
        status: ['Draft', 'In review', 'Final'].includes(r.status as string) ? (r.status as ProjectStatus) : undefined,
      },
      project,
    ),
  };
  const scope = between(r.scopePercent, -90, 400);
  if (scope) out.scopePercent = scope;
  const team = whole(r.teamSize, 1, 500);
  if (team) out.teamSize = team;

  const given = object(r.counts);
  const counts = differing(Object.fromEntries(FP_TYPES.map((t) => [t, whole(given[t], 0, 5000)])) as Partial<FpCounts>, project.counts);
  if (counts && FP_TYPES.some((t) => (counts[t] ?? project.counts[t]) > 0)) out.counts = counts;

  const drivers = objects(r.drivers).flatMap((d) => {
    const rating = nearestRating(d.id, d.rating);
    return rating && rating !== (project.drivers[d.id as string] ?? 'N') ? [{ id: d.id as string, rating }] : [];
  });
  if (drivers.length) out.drivers = drivers;

  const gone = [...new Set((Array.isArray(r.removeRisks) ? (r.removeRisks as unknown[]) : []).flatMap((n) => recorded(n)?.name ?? []))];
  if (gone.length) out.removeRisks = gone;

  const added: NonNullable<WhatIfPatch['addRisks']> = [];
  for (const x of objects(r.addRisks).slice(0, 8)) {
    const name = words(x.name, 120);
    const probability = chance(x.probability);
    const cost = whole(x.cost, 0, 1e8);
    if (name && probability !== undefined && cost !== undefined && !recorded(name) && !added.some((a) => same(a.name, name))) added.push({ name, probability, cost });
  }
  if (added.length) out.addRisks = added;

  const updated: NonNullable<WhatIfPatch['updateRisks']> = [];
  for (const x of objects(r.updateRisks)) {
    const now = recorded(x.name);
    if (!now || gone.includes(now.name) || updated.some((u) => u.name === now.name)) continue;
    const newName = words(x.newName, 120);
    const change = differing({ newName: newName && !recorded(newName) ? newName : undefined, probability: chance(x.probability), cost: whole(x.cost, 0, 1e8) }, now);
    if (change) updated.push({ name: now.name, ...change });
  }
  if (updated.length) out.updateRisks = updated;

  const p = object(r.progress);
  const progress = differing(
    { elapsed: between(p.elapsed, 0, 240), percentDone: between(p.percentDone, 0, 100), spent: between(p.spent, 0, 1e9) },
    { elapsed: project.progress.elapsed, percentDone: project.progress.percentComplete * 100, spent: project.progress.actualCost },
  );
  if (progress) out.progress = progress;

  const b = object(r.economics);
  const economics = differing(
    { annualBenefit: between(b.annualBenefit, 0, 1e10), annualOperating: between(b.annualOperating, 0, 1e10), years: whole(b.years, 1, 30), discountPercent: between(b.discountPercent, 0, 50) },
    { ...project.economics, discountPercent: project.economics.discountRate * 100 },
  );
  if (economics) out.economics = economics;
  return out;
}

/** The project fields that change when a patch is applied. */
export function patchToInputs(project: ProjectInput, patch: WhatIfPatch): Partial<ProjectInput> {
  const out: Partial<ProjectInput> = {};
  if (patch.deadline !== undefined) out.deadline = patch.deadline;
  if (patch.rate !== undefined) out.rate = patch.rate;
  if (patch.sumFi !== undefined) out.sumFi = patch.sumFi;
  if (patch.language) out.language = patch.language;
  if (patch.mode) out.mode = patch.mode;
  if (patch.name) out.name = patch.name;
  if (patch.status) out.status = patch.status;
  if (patch.drivers) out.drivers = { ...project.drivers, ...Object.fromEntries(patch.drivers.map((d) => [d.id, d.rating])) };
  if (patch.removeRisks || patch.addRisks || patch.updateRisks) {
    const stamp = Date.now().toString(36);
    out.risks = [
      ...project.risks
        .filter((r) => !patch.removeRisks?.includes(r.name))
        .map((r) => {
          const u = patch.updateRisks?.find((x) => x.name === r.name);
          return u ? { ...r, name: u.newName ?? r.name, probability: u.probability ?? r.probability, cost: u.cost ?? r.cost } : r;
        }),
      ...(patch.addRisks ?? []).map((r, i) => ({ id: `r${stamp}${i}`, ...r })),
    ];
  }
  if (patch.progress) {
    const { elapsed, percentDone, spent } = patch.progress;
    const now = project.progress;
    out.progress = { elapsed: elapsed ?? now.elapsed, percentComplete: percentDone === undefined ? now.percentComplete : percentDone / 100, actualCost: spent ?? now.actualCost };
  }
  if (patch.economics) {
    const { discountPercent, ...rest } = patch.economics;
    out.economics = { ...project.economics, ...rest, ...(discountPercent === undefined ? {} : { discountRate: discountPercent / 100 }) };
  }
  if (patch.counts) out.counts = { ...project.counts, ...patch.counts };
  if (patch.scopePercent !== undefined) {
    const from = out.counts ?? project.counts;
    const k = 1 + patch.scopePercent / 100;
    const counts = Object.fromEntries(FP_TYPES.map((t) => [t, Math.round(from[t] * k)])) as FpCounts;
    if (FP_TYPES.every((t) => counts[t] === 0)) counts.EI = 1;
    out.counts = counts;
  }
  // Size or type changed: the productivity defaults and the expert panel follow.
  if (out.counts || out.mode || out.sumFi !== undefined) Object.assign(out, derivedInputs({ ...project, ...out }));
  return out;
}

export function headline(e: ProjectEstimate, p: ProjectInput): Headline {
  const { annualBenefit, annualOperating, years, discountRate } = p.economics;
  return {
    p50: e.simulation.p50,
    p80: e.simulation.p80,
    effort: e.final.value.effort,
    duration: e.duration,
    team: e.team,
    feasibility: e.feasibility,
    deadlineChance: e.deadlineProbability.value.probability,
    npv: npv(e.simulation.p50, Array<number>(years).fill(annualBenefit - annualOperating), discountRate).value,
  };
}

const usd = (n: number) => ltr(`$${Math.round(n).toLocaleString('en-US')}`);
const percent = (p: number) => ltr(`${Math.round(p * 100)}%`);
const short = (n: number) => String(Math.round(n * 10) / 10);
const sentence = (parts: (string | false)[]) => parts.filter(Boolean).join(getLang() === 'ar' ? '، ' : ', ');

/** The changes in words, in the language of whoever calls it. */
export function describeChanges(project: ProjectInput, patch: WhatIfPatch): Change[] {
  const out: Change[] = [];
  const add = (tab: TabId, field: string, text: string) => out.push({ tab, field, text });
  if (patch.deadline !== undefined) add('plan', 'deadline', say('Deadline {0} to {1} months', short(project.deadline), short(patch.deadline)));
  if (patch.teamSize !== undefined) add('plan', 'team', say('Team of {0}', patch.teamSize));
  if (patch.scopePercent !== undefined) add('estimate', 'counts', say('Scope {0}', ltr(`${patch.scopePercent > 0 ? '+' : '−'}${short(Math.abs(patch.scopePercent))}%`)));
  for (const t of FP_TYPES) if (patch.counts?.[t] !== undefined) add('estimate', 'counts', say('{0} {1} to {2}', tr(FP_TYPE_NAMES[t]), project.counts[t], patch.counts[t]));
  if (patch.sumFi !== undefined) add('estimate', 'counts', say('System demands {0} to {1} of 70', project.sumFi, patch.sumFi));
  for (const d of patch.drivers ?? []) add('estimate', 'drivers', say('{0} {1} to {2}', tr(COST_DRIVERS.find((x) => x.id === d.id)!.name), tr(RATING_LABELS[project.drivers[d.id] ?? 'N']), tr(RATING_LABELS[d.rating])));
  if (patch.language) add('estimate', 'setup', say('Language {0} to {1}', tr(project.language), tr(patch.language)));
  if (patch.mode) add('estimate', 'setup', say('Project type {0} to {1}', tr(COCOMO_MODE_LABELS[project.mode]), tr(COCOMO_MODE_LABELS[patch.mode])));
  if (patch.rate !== undefined) add('estimate', 'setup', say('Labour rate {0} to {1}', usd(project.rate), usd(patch.rate)));
  for (const r of patch.addRisks ?? []) add('risks', `risk:${r.name}`, say('New risk “{0}” ({1} likely, {2})', r.name, percent(r.probability), usd(r.cost)));
  for (const u of patch.updateRisks ?? []) {
    const now = project.risks.find((r) => r.name === u.name);
    add(
      'risks',
      `risk:${u.newName ?? u.name}`,
      say('Risk “{0}”: {1}', u.name, sentence([
        u.newName !== undefined && say('renamed “{0}”', u.newName),
        u.probability !== undefined && say('{0} to {1} likely', percent(now?.probability ?? 0), percent(u.probability)),
        u.cost !== undefined && say('cost {0} to {1}', usd(now?.cost ?? 0), usd(u.cost)),
      ])),
    );
  }
  for (const r of patch.removeRisks ?? []) add('risks', 'risks', say('Without the risk “{0}”', r));
  if (patch.progress) {
    const { elapsed, percentDone, spent } = patch.progress;
    add('progress', 'progress', say('Progress: {0}', sentence([elapsed !== undefined && say('month {0}', short(elapsed)), percentDone !== undefined && say('{0}% done', short(percentDone)), spent !== undefined && say('{0} spent', usd(spent))])));
  }
  if (patch.economics) {
    const { annualBenefit, annualOperating, years, discountPercent } = patch.economics;
    add(
      'economics',
      'economics',
      say('Business case: {0}', sentence([
        annualBenefit !== undefined && say('benefit {0} a year', usd(annualBenefit)),
        annualOperating !== undefined && say('running cost {0} a year', usd(annualOperating)),
        years !== undefined && say('{0} years', years),
        discountPercent !== undefined && say('discount rate {0}%', short(discountPercent)),
      ])),
    );
  }
  if (patch.name) add('overview', 'name', say('Name “{0}”', patch.name));
  if (patch.status) add('overview', 'status', say('Status {0} to {1}', tr(project.status), tr(patch.status)));
  return out;
}

export function runWhatIf(project: ProjectInput, raw: unknown): WhatIfResult | null {
  const patch = cleanPatch(raw, project);
  const changes = describeChanges(project, patch);
  if (changes.length === 0) return null;
  const inputs = patchToInputs(project, patch);
  const before = computeProject(project);
  const changed = Object.keys(inputs).length > 0;
  const next = { ...project, ...inputs };
  const after = changed ? computeProject(next) : before;
  const result: WhatIfResult = { patch, changes, before: headline(before, project), after: headline(after, next), applicable: changed };
  if (patch.teamSize) {
    const effort = after.final.value.effort;
    const months = effort / patch.teamSize;
    const c = compressSchedule(effort, after.duration, months).value;
    result.team = {
      size: patch.teamSize,
      months,
      effort: c.effort,
      feasibility: c.feasibility,
      channelsBefore: communicationChannels(Math.max(1, Math.round(after.team))).value,
      channelsAfter: communicationChannels(patch.teamSize).value,
    };
  }
  return result;
}

/** Parts of a request that were left out because they are invalid or already true. */
export function ignoredParts(raw: unknown, patch: WhatIfPatch): string[] {
  const r = object(raw);
  const out = Object.keys(r).filter((k) => r[k] !== undefined && r[k] !== null && !(k in patch));
  for (const [key, id] of [
    ['drivers', 'id'],
    ['addRisks', 'name'],
    ['updateRisks', 'name'],
  ] as const) {
    if (!patch[key]) continue;
    const kept = (patch[key] as { id?: string; name?: string }[]).map((x) => String(x[id]).toLowerCase());
    for (const x of objects(r[key])) if (!kept.includes(String(x[id]).trim().toLowerCase())) out.push(`${key}: ${String(x[id])}`);
  }
  return out;
}

export interface Workable {
  /** Shortest deadline, in half months, with at least an even chance and no other change. */
  deadlineAtThisScope?: number;
  /** Smallest scope cut, in steps of 5%, that gives the tested deadline at least an even chance. */
  scopePercentForThisDeadline?: number;
}

/** When a tested plan will probably miss its deadline: the nearest plans that probably will not. */
export function findWorkable(project: ProjectInput, patch: WhatIfPatch): Workable | null {
  const tested = { ...project, ...patchToInputs(project, patch) };
  const likely = (p: ProjectInput) => {
    const e = computeProject(p);
    return e.feasibility !== 'Impossible' && e.deadlineProbability.value.probability >= 0.5;
  };
  if (likely(tested)) return null;
  const out: Workable = {};
  const from = Math.ceil(Math.max(tested.deadline, computeProject(tested).duration * IMPOSSIBLE_RATIO) * 2) / 2;
  for (let d = from; d <= from + 60; d += 0.5)
    if (likely({ ...tested, deadline: d })) {
      out.deadlineAtThisScope = d;
      break;
    }
  for (let cut = 5; cut <= 90; cut += 5) {
    const scopePercent = (patch.scopePercent ?? 0) - cut;
    if (scopePercent < -90) break;
    if (likely({ ...project, ...patchToInputs(project, { ...patch, scopePercent }) })) {
      out.scopePercentForThisDeadline = scopePercent;
      break;
    }
  }
  return out;
}
