/** What a report contains, and the readings it makes from the engine's results. No drawing here. */
import { DAYS_PER_MONTH, npv, payback, roi, type ProjectEstimate, type ProjectInput } from '../engine';
import { findWorkable } from '../ai/whatIf';
import type { Tone } from '../components/verdict';
import { money, num, pct } from '../components/format';
import { getLang, locale, mark, say } from '../i18n';

export const SECTIONS = [
  { id: 'cover', label: mark('Cover'), hint: mark('Title, author and the forecast as artwork') },
  { id: 'contents', label: mark('Contents'), hint: mark('Sections with page numbers') },
  { id: 'summary', label: mark('Summary'), hint: mark('The answer, health and key figures') },
  { id: 'progress', label: mark('Progress'), hint: mark('Work done against time and money') },
  { id: 'schedule', label: mark('Schedule'), hint: mark('Phases, dates and chance of finishing') },
  { id: 'budget', label: mark('Budget'), hint: mark('Cost range and what drives it') },
  { id: 'risks', label: mark('Risks'), hint: mark('Risk map and register') },
  { id: 'return', label: mark('Business case'), hint: mark('Return, payback and cash flow') },
  { id: 'method', label: mark('How it was estimated'), hint: mark('Size, methods and assumptions') },
  { id: 'requirements', label: mark('Requirements'), hint: mark('The text the estimate is based on') },
  { id: 'signoff', label: mark('Sign-off'), hint: mark('Space for names and signatures') },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];

export const PRESETS: Record<'short' | 'manager' | 'full', { label: string; sections: SectionId[] }> = {
  short: { label: mark('Short'), sections: ['summary', 'progress'] },
  manager: { label: mark('Manager'), sections: ['cover', 'contents', 'summary', 'progress', 'schedule', 'budget', 'risks', 'return', 'signoff'] },
  full: { label: mark('Everything'), sections: SECTIONS.map((s) => s.id) },
};

/** What a person typed for one project's report. */
export interface ReportDetails {
  preparedFor: string;
  /** Start date (yyyy-mm-dd). With it, months become calendar dates. */
  start: string;
  /** Their own or the AI's summary. Empty means the standard one. */
  summary: string;
  /** Fingerprint of the project when the summary was written. */
  basis?: number;
  /** The model that wrote the summary, if one did. */
  model?: string;
}
export const NO_DETAILS: ReportDetails = { preparedFor: '', start: '', summary: '' };

interface Saved {
  sections: SectionId[];
  projects: Record<string, Partial<ReportDetails>>;
}
const KEY = 'app.report.v1';

export function loadReport(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    if (s && Array.isArray(s.sections)) return { sections: SECTIONS.map((x) => x.id).filter((id) => s.sections!.includes(id)), projects: s.projects ?? {} };
  } catch {
    /* unreadable or unavailable: start with the defaults */
  }
  return { sections: PRESETS.manager.sections, projects: {} };
}

export function saveReport(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: the choices just are not kept */
  }
}

export const isStarted = (e: ProjectEstimate) => e.timeline.status.kind !== 'not-started';

export const longDate = (d: Date) => d.toLocaleDateString(getLang() === 'ar' ? locale() : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** A moment in the project: a date when the start is known, otherwise "Month 3.4". */
export function moment(month: number, start: string): string {
  if (!Number.isFinite(month)) return say('Not known');
  const from = start ? new Date(`${start}T12:00:00`) : null;
  if (!from || Number.isNaN(from.getTime())) return say('Month {0}', num(month));
  return longDate(new Date(from.getTime() + month * DAYS_PER_MONTH * 86_400_000));
}

export interface Health {
  id: 'time' | 'cost' | 'risk' | 'estimate';
  area: string;
  tone: Tone;
  word: string;
  detail: string;
}
type Reading = Pick<Health, 'tone' | 'word'>;

/** Four readings a manager looks for first. The limits are printed in the report (HEALTH_RULES). */
export function health(p: ProjectInput, e: ProjectEstimate): Health[] {
  const t = e.timeline;
  const { eva } = t;
  const started = isStarted(e);
  const finish = started ? t.forecastFinish : e.duration;
  const spending = started && eva.ac > 0 && Number.isFinite(eva.eac);
  const share = e.riskRegister.total / e.budget;
  const agree = e.final.value.agreement;

  const time = (): Reading => {
    if (t.status.kind === 'finished') return { tone: 'good', word: say('Finished') };
    if (!started) return e.feasibility === 'On track' ? { tone: 'good', word: say('Fits') } : e.feasibility === 'Compressed' ? { tone: 'warn', word: say('Tight') } : { tone: 'bad', word: say('Too short') };
    if (!Number.isFinite(finish) || finish - p.deadline > 0.1) return { tone: 'bad', word: say('Late') };
    return t.status.kind === 'behind' ? { tone: 'warn', word: say('Behind plan') } : { tone: 'good', word: say('On time') };
  };
  const cost = (): Reading => {
    if (!spending) return { tone: 'neutral', word: say('No spending yet') };
    if (eva.eac > e.simulation.p80) return { tone: 'bad', word: say('Over budget') };
    return eva.eac > e.budget * 1.05 ? { tone: 'warn', word: say('Above plan') } : { tone: 'good', word: say('On budget') };
  };
  const risk = (): Reading => {
    if (p.risks.length === 0) return { tone: 'warn', word: say('None recorded') };
    return share > 0.15 ? { tone: 'bad', word: say('High') } : share > 0.05 ? { tone: 'warn', word: say('Medium') } : { tone: 'good', word: say('Low') };
  };
  const estimate = (): Reading => (agree >= 0.7 ? { tone: 'good', word: say('Solid') } : agree >= 0.5 ? { tone: 'warn', word: say('Fair') } : { tone: 'bad', word: say('Uncertain') });

  return [
    { id: 'time', area: say('Time'), ...time(), detail: started ? say('Finish month {0}, deadline month {1}', num(finish), num(p.deadline)) : say('Needs {0} months, deadline month {1}', num(finish), num(p.deadline)) },
    { id: 'cost', area: say('Cost'), ...cost(), detail: spending ? say('{0} expected, {1} planned', money(eva.eac, true), money(e.budget, true)) : say('{0} planned', money(e.budget, true)) },
    { id: 'risk', area: say('Risk'), ...risk(), detail: p.risks.length ? say('Exposure is {0} of the budget', pct(share)) : say('The cost range is too optimistic') },
    { id: 'estimate', area: say('Estimate'), ...estimate(), detail: say('Lowest method is {0} of the highest', pct(agree)) },
  ];
}

/** When the plan will probably miss its deadline: changes that give it at least an even chance, from the engine. */
export function waysOut(p: ProjectInput, e: ProjectEstimate): string[] {
  if (e.timeline.status.kind === 'finished') return [];
  const w = findWorkable(p, {});
  const out: string[] = [];
  if (w?.deadlineAtThisScope) out.push(say('Keep all features and move the deadline from month {0} to month {1}.', num(p.deadline), num(w.deadlineAtThisScope)));
  if (w?.scopePercentForThisDeadline) out.push(say('Keep the deadline and cut {0}% of the features.', -w.scopePercentForThisDeadline));
  return out;
}

/** Deadlines worth comparing: around the current one, or around the first that would probably work. */
export function deadlinesToCompare(p: ProjectInput): number[] {
  const works = findWorkable(p, {})?.deadlineAtThisScope;
  return (works ? [works - 1, works, works + 1] : [p.deadline - 1, p.deadline + 1, p.deadline + 2]).filter((d) => d > 0 && d !== p.deadline);
}

/** What the project brings in, or null when no benefit is entered. Year 0 is the most likely cost. */
export function businessReturn(p: ProjectInput, e: ProjectEstimate) {
  const { annualBenefit, annualOperating, years, discountRate } = p.economics;
  if (annualBenefit <= 0) return null;
  const cost = e.simulation.p50;
  const net = Array<number>(years).fill(annualBenefit - annualOperating);
  const flows = [-cost, ...net];
  return {
    cost,
    flows,
    npv: npv(cost, net, discountRate).value,
    payback: payback(flows),
    roi: roi(Array<number>(years).fill(annualBenefit), [cost, ...Array<number>(years).fill(annualOperating)]).value,
  };
}

export const HEALTH_RULES = mark(
  'Time is late when the forecast finish passes the deadline. Cost is above plan over 105% of the budget, and over budget past the 80% line of the forecast. Risk is medium over 5% of the budget and high over 15%. The estimate is solid when the lowest method is at least 70% of the highest, and fair from 50%.',
);

export interface Milestone {
  id: string;
  label: string;
  start: number;
  end: number;
  effort: number;
  /** 0 to 1, assuming phases are worked one after another. */
  done: number;
}
export function milestones(e: ProjectEstimate): Milestone[] {
  const { phases, doneMonths } = e.timeline;
  return phases.map((p) => ({ id: p.id, label: p.label, start: p.start, end: p.end, effort: p.effort, done: Math.min(1, Math.max(0, (doneMonths - p.start) / (p.end - p.start))) }));
}

/** Fill pages from top to bottom. `gaps[i]` is the space above piece i, unless it starts a page. */
export function paginate(heights: number[], gaps: number[], room: number): number[][] {
  const pages: number[][] = [];
  let used = 0;
  heights.forEach((h, i) => {
    const page = pages[pages.length - 1];
    if (page && used + gaps[i] + h <= room) {
      page.push(i);
      used += gaps[i] + h;
    } else {
      pages.push([i]);
      used = h;
    }
  });
  return pages;
}

/** Split text into paragraphs small enough to flow across pages. */
export function paragraphs(text: string, size = 900): string[] {
  const piece = new RegExp(`.{1,${size}}(?:\\s|$)|.{1,${size}}`, 'g');
  return text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .flatMap((l) => (l.length <= size ? [l] : (l.match(piece) ?? [l])))
    .map((l) => l.trim());
}
