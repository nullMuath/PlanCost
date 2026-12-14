/** The editable form of an estimate, and its conversion to and from a stored project. */
import { DEFAULT_LABOUR_RATE } from '../config/app';
import { FP_TYPES, type CocomoMode, type FpCounts, type ProjectInput, type Rating, type Risk } from '../engine';
import type { Sourced } from '../ai/client';
import type { SizingSuggestion } from '../ai/types';
import { derivedInputs } from './derivedInputs';
import { TEAM_SKILLS, type Profile } from './profiles';
import type { StoredProject } from './store';
import { say } from '../i18n';

export const DRIVER_IDS = ['RELY', 'CPLX', 'ACAP', 'PCAP', 'TOOL'];

export interface Draft {
  name: string;
  requirements: string;
  counts: FpCounts;
  sumFi: number;
  mode: CocomoMode;
  language: string;
  drivers: Record<string, Rating>;
  rate: number;
  deadline: number;
  risks: Risk[];
  evidence?: ProjectInput['evidence'];
  /** What was suggested, kept with the draft so a reload still explains every box. */
  ai?: Sourced<SizingSuggestion>;
  /** Counted things the person switched off, as "EI:Post an apartment". */
  skipped?: string[];
}

export function emptyDraft(profile?: Profile): Draft {
  const skill = TEAM_SKILLS[profile?.teamSkill ?? 'steady'].rating;
  return {
    name: '',
    requirements: '',
    counts: { EI: 0, EO: 0, EQ: 0, ILF: 0, EIF: 0 },
    sumFi: 35,
    mode: 'organic',
    language: profile?.language ?? 'Java',
    drivers: { RELY: 'N', CPLX: 'N', ACAP: skill, PCAP: skill, TOOL: 'N' },
    rate: profile?.rate ?? DEFAULT_LABOUR_RATE,
    deadline: 6,
    risks: [],
  };
}

/** Fill the draft from a sizing suggestion. Team skill, rate and an unstated language come from the profile. */
export function applySuggestion(d: Draft, s: SizingSuggestion, profile?: Profile): Draft {
  const skill = TEAM_SKILLS[profile?.teamSkill ?? 'steady'].rating;
  // Measuring again replaces the earlier suggested risks, except the ones a person changed.
  const before = d.ai?.value.risks ?? [];
  const kept = d.risks.filter((r) => !before.some(({ value: b }) => b.name === r.name && b.probability === r.probability && b.cost === r.cost));
  const known = new Set(kept.map((r) => r.name.toLowerCase()));
  return {
    ...d,
    name: d.name || s.name || '',
    counts: Object.fromEntries(FP_TYPES.map((t) => [t, s.counts[t].value])) as FpCounts,
    evidence: Object.fromEntries(FP_TYPES.map((t) => [t, s.counts[t].evidence ?? s.counts[t].reason])),
    sumFi: s.sumFi.value,
    mode: s.mode.value,
    language: s.language.evidence || !profile ? s.language.value : profile.language,
    drivers: {
      ...d.drivers,
      ...Object.fromEntries(DRIVER_IDS.filter((id) => s.drivers[id]).map((id) => [id, s.drivers[id].value])),
      ...(s.drivers.ACAP?.evidence ? {} : { ACAP: skill }),
      ...(s.drivers.PCAP?.evidence ? {} : { PCAP: skill }),
    },
    deadline: s.deadline.value,
    risks: [
      ...kept,
      ...(s.risks ?? [])
        .filter((r) => !known.has(r.value.name.toLowerCase()))
        .map((r, i) => ({ ...r.value, id: `r${Date.now().toString(36)}${i}` })),
    ],
  };
}

/** First real sentence of the requirements (skips headings and bullet/ID prefixes). */
export function summaryLine(text: string): string {
  const line = text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#'));
  return (line ?? '')
    .replace(/^[-*•]\s*/, '')
    .replace(/^FR-\d+[:.)]?\s*/i, '')
    .slice(0, 140);
}

/** The counted things a person kept, for the project's overview. */
function partsOf(d: Draft): StoredProject['parts'] {
  const counts = d.ai?.value.counts;
  if (!counts) return undefined;
  return Object.fromEntries(
    FP_TYPES.filter((t) => counts[t].label && counts[t].items).map((t) => [t, { label: counts[t].label!, items: counts[t].items!.filter((x) => !d.skipped?.includes(`${t}:${x}`)) }]),
  );
}

/** Null until the draft has something to size. `base` keeps what the form does not edit. */
export function draftToProject(d: Draft, id = 'draft', base?: StoredProject): StoredProject | null {
  const total = FP_TYPES.reduce((a, t) => a + d.counts[t], 0);
  if (!(total > 0) || !(d.rate > 0) || !(d.deadline > 0)) return null;
  const name = d.name.trim() || say('Untitled project');
  return {
    status: 'Draft',
    reusePercent: 10,
    icase: 'N',
    progress: { elapsed: 0, percentComplete: 0, actualCost: 0 },
    economics: { annualBenefit: 0, annualOperating: 0, years: 5, discountRate: 0.1 },
    ...base,
    id,
    name,
    description: d.requirements.trim() ? summaryLine(d.requirements) : (base?.description ?? ''),
    requirements: d.requirements,
    mode: d.mode,
    language: d.language,
    counts: d.counts,
    sumFi: d.sumFi,
    drivers: d.drivers,
    rate: d.rate,
    deadline: d.deadline,
    risks: d.risks,
    evidence: d.evidence,
    parts: partsOf(d) ?? base?.parts,
    ...derivedInputs({ name, counts: d.counts, sumFi: d.sumFi, mode: d.mode }),
  };
}

export function projectToDraft(p: StoredProject): Draft {
  return {
    name: p.name,
    requirements: p.requirements ?? p.description,
    counts: p.counts,
    sumFi: p.sumFi,
    mode: p.mode,
    language: p.language,
    drivers: { RELY: 'N', CPLX: 'N', ACAP: 'N', PCAP: 'N', TOOL: 'N', ...p.drivers },
    rate: p.rate,
    deadline: p.deadline,
    risks: p.risks,
    evidence: p.evidence,
  };
}

const DRAFT_KEY = 'app.draft.v1';

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? { ...emptyDraft(), ...(JSON.parse(raw) as Draft) } : null;
  } catch {
    return null;
  }
}

export function saveDraft(d: Draft | null) {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage unavailable: the draft just is not kept */
  }
}
