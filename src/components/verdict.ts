/** Words for the engine's results: the one-line answer on a project and what needs attention. */
import type { ProjectEstimate, ProjectInput } from '../engine';
import type { TabId } from '../pages/project/tabs';
import { money, num, pct } from './format';
import { say, tr } from '../i18n';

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
    ? say('Expected cost at completion is {0} against a budget of {1}.', money(eva.eac, true), money(estimate.budget, true))
    : say('The most likely cost is {0}, and there is an 80% chance of staying under {1}.', money(estimate.simulation.p50, true), money(estimate.simulation.p80, true));

  if (t.status.kind === 'finished') return { tone: 'good', badge: say('Finished'), headline: say('This project is finished.'), detail: spending ? say('It cost {0} against a budget of {1}.', money(eva.ac, true), money(estimate.budget, true)) : cost };

  if (t.status.kind === 'not-started') {
    const needs = say('{0} months', num(estimate.duration));
    if (estimate.feasibility === 'On track')
      return { tone: 'good', badge: say('Deadline fits'), headline: say('The work fits the deadline: {0} needed, {1} available.', needs, num(deadline)), detail: cost };
    if (estimate.feasibility === 'Compressed')
      return { tone: 'warn', badge: say('Tight deadline'), headline: say('The deadline is tight: {0} needed, {1} available.', needs, num(deadline)), detail: say('Finishing on time takes about {0}% more effort. {1}', num(estimate.compression.value.extraEffortPercent, 0), cost) };
    return { tone: 'bad', badge: say('Deadline too short'), headline: say('The deadline is too short: {0} needed, {1} available.', needs, num(deadline)), detail: say('More people cannot fix a gap this large. Extend the deadline or cut scope. {0}', cost) };
  }

  if (!Number.isFinite(t.forecastFinish))
    return { tone: 'bad', badge: say('No progress yet'), headline: say('Month {0} and no work is finished yet.', num(t.elapsed)), detail: say('There is no pace to forecast from. Update the progress once something is done.') };
  const late = t.forecastFinish - deadline;
  if (late > 0.1)
    return { tone: 'bad', badge: say('{0} months late', num(late)), headline: say('At this pace it finishes {0} months after the deadline.', num(late)), detail: say('Forecast finish: month {0}. Deadline: month {1}. {2}', num(t.forecastFinish), num(deadline), cost) };
  const over = spending && eva.eac > estimate.simulation.p80;
  if (over) return { tone: 'warn', badge: say('Over budget'), headline: say('On time for month {0}, but costing more than planned.', num(deadline)), detail: cost };
  if (t.status.kind === 'behind') return { tone: 'warn', badge: tr(t.status.label), headline: say('Behind plan, but still inside the deadline: month {0} of {1}.', num(t.forecastFinish), num(deadline)), detail: cost };
  return { tone: 'good', badge: say('On course'), headline: say('On course to finish in month {0}, before the month {1} deadline.', num(t.forecastFinish), num(deadline)), detail: cost };
}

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
    out.push({ tone: estimate.feasibility === 'Impossible' ? 'bad' : 'warn', text: estimate.deadlineProbability.value.probability < 0.005 ? say('The plan has almost no chance of meeting the {0}-month deadline.', num(project.deadline)) : say('The plan has a {0} chance of meeting the {1}-month deadline.', pct(estimate.deadlineProbability.value.probability), num(project.deadline)), action: say('Test deadlines'), tab: 'plan' });
  if (started && eva.ac > 0 && eva.cpi < 0.95) out.push({ tone: eva.cpi < 0.8 ? 'bad' : 'warn', text: say('Each $1 spent has delivered {0} cents of planned work.', num(eva.cpi * 100, 0)), action: say('Review progress'), tab: 'progress' });
  const top = estimate.riskRegister.rows[0];
  if (top) out.push({ tone: 'neutral', text: say('Biggest risk: {0}, worth {1} on average.', top.name, money(top.exposure, true)), action: say('Open risks'), tab: 'risks' });
  else out.push({ tone: 'warn', text: say('No risks are recorded, so the budget range is too optimistic.'), action: say('Add risks'), tab: 'risks' });
  if (estimate.final.value.agreement < 0.5) out.push({ tone: 'warn', text: say('The estimating methods disagree: the lowest is {0} of the highest.', pct(estimate.final.value.agreement)), action: say('Compare methods'), tab: 'estimate' });
  if (project.economics.annualBenefit <= 0) out.push({ tone: 'neutral', text: say('No yearly benefit is entered, so the return cannot be judged.'), action: say('Enter benefit'), tab: 'economics' });
  return out.sort((a, b) => ['bad', 'warn', 'neutral', 'good'].indexOf(a.tone) - ['bad', 'warn', 'neutral', 'good'].indexOf(b.tone)).slice(0, 4);
}
