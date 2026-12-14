/**
 * The JSON shape requested from the model, and the check applied to what comes back.
 * Values are clamped to what the engine accepts, and a quote is kept only
 * if it really appears in the requirements.
 */
import { COCOMO_MODE_LABELS, COST_DRIVERS, FP_TYPES, LOC_PER_FP, type CocomoMode, type FpType, type Rating } from '../engine';
import { DEFAULT_LABOUR_RATE } from '../config/app';
import type { RequirementsDraft, RiskIdea, SizingSuggestion, Suggestion } from './types';

export const SIZING_DRIVERS = ['RELY', 'CPLX', 'ACAP', 'PCAP', 'TOOL'];
export const MAX_REQUIREMENTS_CHARS = 200_000;

const object = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const suggestion = (value: object) => object({ label: { type: 'string' }, value, reason: { type: 'string' }, evidence: { type: ['string', 'null'] } });
/** The model lists what it found and the app counts the list: models are unreliable at counting. */
const counted = object({ label: { type: 'string' }, items: { type: 'array', items: { type: 'string' } }, reason: { type: 'string' }, evidence: { type: ['string', 'null'] } });

const riskList = {
  type: 'array',
  items: object({ name: { type: 'string' }, probability: { type: 'number' }, cost: { type: 'number' }, reason: { type: 'string' }, evidence: { type: ['string', 'null'] } }),
};

export const SIZING_SCHEMA = object({
  name: { type: 'string' },
  counts: object(Object.fromEntries(FP_TYPES.map((t) => [t, counted]))),
  sumFi: suggestion({ type: 'integer' }),
  mode: suggestion({ type: 'string', enum: Object.keys(COCOMO_MODE_LABELS) }),
  language: suggestion({ type: 'string', enum: Object.keys(LOC_PER_FP) }),
  drivers: object(
    Object.fromEntries(SIZING_DRIVERS.map((id) => [id, suggestion({ type: 'string', enum: Object.keys(COST_DRIVERS.find((d) => d.id === id)!.multipliers) })])),
  ),
  deadline: suggestion({ type: 'number' }),
  risks: riskList,
  clarifyingQuestions: { type: 'array', items: { type: 'string' } },
});

export const RISKS_SCHEMA = object({ risks: riskList });

export const SUMMARY_SCHEMA = object({ paragraphs: { type: 'array', items: { type: 'string' } } });

export const DRAFT_SCHEMA = object({
  name: { type: 'string' },
  requirements: { type: 'array', items: object({ text: { type: 'string' }, assumed: { type: 'boolean' } }) },
  constraints: { type: 'array', items: { type: 'string' } },
  questions: { type: 'array', items: { type: 'string' } },
});

/** Requirements drafted from an idea. Throws when there are none. */
export function normalizeDraft(raw: unknown): RequirementsDraft {
  const r = (raw ?? {}) as { name?: unknown; requirements?: unknown; constraints?: unknown; questions?: unknown };
  const sentences = (v: unknown) => (Array.isArray(v) ? v.filter((q): q is string => typeof q === 'string' && Boolean(q.trim())).map((q) => q.trim().slice(0, 400)) : []);
  const requirements = (Array.isArray(r.requirements) ? (r.requirements as { text?: unknown; assumed?: unknown }[]) : [])
    .filter((x) => typeof x?.text === 'string' && x.text.trim())
    .slice(0, 30)
    .map((x) => ({
      text: String(x.text)
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^(FR-?\d+[:.)]?|[-*•])\s*/i, '')
        .slice(0, 400),
      assumed: x.assumed !== false,
    }));
  if (requirements.length === 0) throw new Error('The draft has no requirements.');
  return {
    name: typeof r.name === 'string' ? r.name.trim().slice(0, 80) || undefined : undefined,
    requirements,
    constraints: sentences(r.constraints).slice(0, 8),
    questions: sentences(r.questions).slice(0, 4),
  };
}

type Raw = { label?: unknown; items?: unknown; value?: unknown; reason?: unknown; evidence?: unknown } | undefined;

const squash = (s: string) => s.toLowerCase().replace(/[\s“”«»"'’*_`-]+/g, ' ').trim();
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The quote, if the text contains it. Invented quotes are dropped. */
export function checkedEvidence(quote: unknown, text: string): string | undefined {
  if (typeof quote !== 'string') return undefined;
  const q = squash(quote);
  return q.length >= 4 && squash(text).includes(q) ? quote.trim() : undefined;
}

function wrap<T>(raw: Raw, value: T, text: string): Suggestion<T> {
  const label = typeof raw?.label === 'string' ? raw.label.trim().slice(0, 90) : '';
  return { value, ...(label && { label }), reason: typeof raw?.reason === 'string' ? raw.reason : '', evidence: checkedEvidence(raw?.evidence, text) };
}

function count(raw: Raw, type: FpType, text: string): Suggestion<number> {
  if (!Array.isArray(raw?.items)) throw new Error(`The suggestion has no usable list for ${type}.`);
  const named = raw.items.filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).map((x) => x.trim().slice(0, 80));
  const items = named.filter((x, i) => named.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 300);
  return { ...wrap(raw, items.length, text), items };
}

export function normalizeRisks(raw: unknown, text: string): Suggestion<RiskIdea>[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Record<string, unknown>[])
    .filter((r) => r && typeof r.name === 'string' && r.name.trim() && Number.isFinite(r.probability) && Number.isFinite(r.cost))
    .slice(0, 8)
    .map((r) => wrap({ reason: r.reason, evidence: r.evidence }, { name: String(r.name).trim().slice(0, 120), probability: clamp(Number(r.probability), 0.01, 0.95), cost: Math.round(clamp(Number(r.cost), 0, 1e8)) }, text));
}

/** Throws when a required part is missing, so the caller can fall back. */
export function normalizeSizing(raw: unknown, text: string): SizingSuggestion {
  const r = raw as { [k: string]: unknown; counts?: Record<string, Raw>; drivers?: Record<string, Raw> };
  const n = (x: Raw, lo: number, hi: number, label: string) => {
    const v = Number(x?.value);
    if (!Number.isFinite(v)) throw new Error(`The suggestion has no usable value for ${label}.`);
    return clamp(v, lo, hi);
  };
  const one = <T extends string>(x: Raw, allowed: object, label: string): T => {
    if (typeof x?.value !== 'string' || !(x.value in allowed)) throw new Error(`The suggestion has no usable value for ${label}.`);
    return x.value as T;
  };
  if (!r || typeof r !== 'object') throw new Error('The suggestion is empty.');
  return {
    name: typeof r.name === 'string' ? r.name.trim().slice(0, 80) || undefined : undefined,
    counts: Object.fromEntries(FP_TYPES.map((t) => [t, count(r.counts?.[t], t, text)])) as Record<FpType, Suggestion<number>>,
    sumFi: wrap(r.sumFi as Raw, Math.round(n(r.sumFi as Raw, 0, 70, 'system characteristics')), text),
    mode: wrap(r.mode as Raw, one<CocomoMode>(r.mode as Raw, COCOMO_MODE_LABELS, 'project type'), text),
    language: wrap(r.language as Raw, one<string>(r.language as Raw, LOC_PER_FP, 'language'), text),
    drivers: Object.fromEntries(
      SIZING_DRIVERS.map((id) => [id, wrap(r.drivers?.[id], one<Rating>(r.drivers?.[id], COST_DRIVERS.find((d) => d.id === id)!.multipliers, id), text)]),
    ),
    rate: { value: DEFAULT_LABOUR_RATE, reason: 'Default labour rate per person-month.' },
    deadline: wrap(r.deadline as Raw, n(r.deadline as Raw, 0.5, 240, 'deadline'), text),
    risks: normalizeRisks(r.risks, text),
    clarifyingQuestions: Array.isArray(r.clarifyingQuestions) ? r.clarifyingQuestions.filter((q): q is string => typeof q === 'string').slice(0, 5) : [],
  };
}
