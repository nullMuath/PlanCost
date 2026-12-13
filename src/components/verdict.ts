/** Words for the engine's results: the one-line answer on a project and what needs attention. */
import type { ProjectEstimate, ProjectInput } from '../engine';
import type { TabId } from '../pages/project/tabs';
import { money, num, pct } from './format';

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

export interface Verdict {
  tone: Tone;
  /** Two or three words for badges. */
  badge: string;
  headline: string;
  detail: string;
}

/** `estimate` must be computed from the same progress as `project`. */
export function verdict(project: ProjectInput, estimate: ProjectEstimate): Verdict {
  const t = estimate.timeline;
  const deadline = project.deadline;
  const eva = t.eva;
  const spending = eva.ac > 0 && Number.isFinite(eva.eac);
  const cost = spending
    ? `Expected cost at completion is ${money(eva.eac, true)} against a budget of ${money(estimate.budget, true)}.`
    : `The most likely cost is ${money(estimate.simulation.p50, true)}, and there is an 80% chance of staying under ${money(estimate.simulation.p80, true)}.`;

  if (t.status.kind === 'finished') return { tone: 'good', badge: 'Finished', headline: 'This project is finished.', detail: spending ? `It cost ${money(eva.ac, true)} against a budget of ${money(estimate.budget, true)}.` : cost };

  if (t.status.kind === 'not-started') {
    const needs = `${num(estimate.duration)} months`;
    if (estimate.feasibility === 'On track')
      return { tone: 'good', badge: 'Deadline fits', headline: `The work fits the deadline: ${needs} needed, ${num(deadline)} available.`, detail: cost };
    if (estimate.feasibility === 'Compressed')
      return { tone: 'warn', badge: 'Tight deadline', headline: `The deadline is tight: ${needs} needed, ${num(deadline)} available.`, detail: `Finishing on time takes about ${num(estimate.compression.value.extraEffortPercent, 0)}% more effort. ${cost}` };
    return { tone: 'bad', badge: 'Deadline too short', headline: `The deadline is too short: ${needs} needed, ${num(deadline)} available.`, detail: `More people cannot fix a gap this large. Extend the deadline or cut scope. ${cost}` };
  }

  if (!Number.isFinite(t.forecastFinish))
    return { tone: 'bad', badge: 'No progress yet', headline: `Month ${num(t.elapsed)} and no work is finished yet.`, detail: 'There is no pace to forecast from. Update the progress once something is done.' };
  const late = t.forecastFinish - deadline;
  if (late > 0.1)
    return { tone: 'bad', badge: `${num(late)} months late`, headline: `At this pace it finishes ${num(late)} months after the deadline.`, detail: `Forecast finish: month ${num(t.forecastFinish)}. Deadline: month ${num(deadline)}. ${cost}` };
  const over = spending && eva.eac > estimate.simulation.p80;
  if (over) return { tone: 'warn', badge: 'Over budget', headline: `On time for month ${num(deadline)}, but costing more than planned.`, detail: cost };
  if (t.status.kind === 'behind') return { tone: 'warn', badge: t.status.label, headline: `Behind plan, but still inside the deadline: month ${num(t.forecastFinish)} of ${num(deadline)}.`, detail: cost };
  return { tone: 'good', badge: 'On course', headline: `On course to finish in month ${num(t.forecastFinish)}, before the month ${num(deadline)} deadline.`, detail: cost };
}

const chance = (p: number) => (p < 0.005 ? 'almost no' : `a ${pct(p)}`);

export interface Attention {
  tone: Tone;
  text: string;
  action: string;
  tab: TabId;
}

/** Up to four things worth acting on, most serious first. */
export function attention(project: ProjectInput, estimate: ProjectEstimate): Attention[] {
  const out: Attention[] = [];
  const eva = estimate.timeline.eva;
  const started = estimate.timeline.status.kind !== 'not-started' && estimate.timeline.status.kind !== 'finished';
  if (estimate.feasibility !== 'On track')
    out.push({ tone: estimate.feasibility === 'Impossible' ? 'bad' : 'warn', text: `The plan has ${chance(estimate.deadlineProbability.value.probability)} chance of meeting the ${num(project.deadline)}-month deadline.`, action: 'Test deadlines', tab: 'plan' });
  if (started && eva.ac > 0 && eva.cpi < 0.95) out.push({ tone: eva.cpi < 0.8 ? 'bad' : 'warn', text: `Each $1 spent has delivered ${num(eva.cpi * 100, 0)} cents of planned work.`, action: 'Review progress', tab: 'progress' });
  const top = estimate.riskRegister.rows[0];
  if (top) out.push({ tone: 'neutral', text: `Biggest risk: ${top.name}, worth ${money(top.exposure, true)} on average.`, action: 'Open risks', tab: 'risks' });
  else out.push({ tone: 'warn', text: 'No risks are recorded, so the budget range is too optimistic.', action: 'Add risks', tab: 'risks' });
  if (estimate.final.value.agreement < 0.5) out.push({ tone: 'warn', text: `The estimating methods disagree: the lowest is ${pct(estimate.final.value.agreement)} of the highest.`, action: 'Compare methods', tab: 'estimate' });
  if (project.economics.annualBenefit <= 0) out.push({ tone: 'neutral', text: 'No yearly benefit is entered, so the return cannot be judged.', action: 'Enter benefit', tab: 'economics' });
  return out.sort((a, b) => ['bad', 'warn', 'neutral', 'good'].indexOf(a.tone) - ['bad', 'warn', 'neutral', 'good'].indexOf(b.tone)).slice(0, 4);
}
