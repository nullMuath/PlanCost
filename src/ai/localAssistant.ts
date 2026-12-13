/**
 * Built-in assistant: works offline with keyword rules. It understands common
 * what-if questions and words the engine's results. No model, no network.
 */
import { COST_DRIVERS, LOC_PER_FP, computeProject, type ProjectInput } from '../engine';
import { money, num, pct } from '../components/format';
import { runWhatIf, type WhatIfPatch, type WhatIfResult } from './whatIf';

export interface LocalAnswer {
  text: string;
  whatIf?: WhatIfResult;
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const LANGUAGE_ALIASES: [RegExp, string][] = [
  [/\bc\+\+/i, 'C++'],
  [/\b(python|c#|ruby|kotlin|swift|typescript|javascript|go)\b/i, 'OO languages'],
  [/\bvisual basic\b/i, 'Visual Basic'],
  [/\bcobol\b/i, 'COBOL/Fortran'],
  [/\bassembly\b/i, 'Assembly'],
  [/\bjava\b/i, 'Java'],
  [/\b(?:in|to|use) c\b/i, 'C'],
];

/** Turn a question into input changes. Returns an empty patch when it is not a what-if. */
export function parseWhatIf(question: string, project: ProjectInput): WhatIfPatch {
  const q = question.toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/g, (w) => String(NUMBER_WORDS[w]));
  const patch: WhatIfPatch = {};
  if (!/\b(what if|if we|if i|suppose|can we|could we|should we|change|switch|use|cut|reduce|remove|drop|add|increase|grow|extend|finish|deliver|move|set|with)\b/.test(q)) return patch;

  const scope = q.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/);
  if (scope && /\b(scope|feature|features|function|size|requirements)\b/.test(q)) {
    const down = /\b(cut|reduce|remove|drop|less|fewer|smaller|shrink)\b/.test(q);
    patch.scopePercent = (down ? -1 : 1) * Number(scope[1]);
  }

  const months = q.match(/(\d+(?:\.\d+)?)\s*(?:more |extra )?months?/);
  if (months) {
    const n = Number(months[1]);
    if (/\b(more|extra|extend|longer|add|later)\b/.test(q)) patch.deadline = project.deadline + n;
    else if (/\b(earlier|sooner|shorter|less)\b/.test(q)) patch.deadline = Math.max(0.5, project.deadline - n);
    else patch.deadline = n;
  }

  const people = q.match(/(\d+)\s*(?:more |extra |fewer )?(?:people|persons?|developers?|engineers?|members?)/);
  if (people) {
    const n = Number(people[1]);
    const team = Math.max(1, Math.round(computeProject(project).team));
    patch.teamSize = /\b(remove|fewer|lose|drop)\b/.test(q) ? Math.max(1, team - n) : /\b(add|more|extra|hire)\b/.test(q) ? team + n : n;
  }

  const rate = q.match(/rate\D{0,20}\$?\s*(\d[\d,]*)(k)?/);
  if (rate) patch.rate = Number(rate[1].replace(/,/g, '')) * (rate[2] ? 1000 : 1);

  const lang = LANGUAGE_ALIASES.find(([re]) => re.test(question));
  if (lang && lang[1] in LOC_PER_FP && lang[1] !== project.language) patch.language = lang[1];

  if (/\b(experienced|senior|stronger|better)\b.*\b(team|developers?|people|programmers?)\b/.test(q)) patch.drivers = [{ id: 'ACAP', rating: 'H' }, { id: 'PCAP', rating: 'H' }];
  if (/\b(junior|inexperienced|weaker|new)\b.*\b(team|developers?|people|programmers?)\b/.test(q)) patch.drivers = [{ id: 'ACAP', rating: 'L' }, { id: 'PCAP', rating: 'L' }];
  return patch;
}

/** One sentence per result that matters. */
export function describeWhatIf(r: WhatIfResult, project: ProjectInput): string {
  const { before: b, after: a } = r;
  const parts: string[] = [];
  if (r.applicable) {
    const d = a.p50 - b.p50;
    parts.push(
      Math.abs(d) < 1
        ? `The P50 budget stays at ${money(b.p50)}.`
        : `The P50 budget goes ${d > 0 ? 'up' : 'down'} by ${money(Math.abs(d))} to ${money(a.p50)}, and P80 becomes ${money(a.p80)}.`,
    );
    if (Math.abs(a.duration - b.duration) >= 0.05) parts.push(`Nominal duration changes from ${num(b.duration)} to ${num(a.duration)} months.`);
    if (r.patch.deadline !== undefined || a.feasibility !== b.feasibility) {
      const deadline = r.patch.deadline ?? project.deadline;
      parts.push(
        a.feasibility === 'On track'
          ? `A ${num(deadline)}-month deadline is realistic: the chance of meeting it is ${pct(a.deadlineChance)}.`
          : a.feasibility === 'Compressed'
            ? `A ${num(deadline)}-month deadline means compressing the schedule, so it needs more effort. The chance of meeting it is ${pct(a.deadlineChance)}.`
            : `A ${num(deadline)}-month deadline is below 75% of the nominal schedule, which the model treats as impossible.`,
      );
    }
  }
  if (r.team) {
    const t = r.team;
    parts.push(
      `A team of ${t.size} raises communication channels from ${t.channelsBefore} to ${t.channelsAfter}. Dividing the effort evenly gives ${num(t.months)} months, which the schedule model rates “${t.feasibility}”${t.feasibility === 'On track' ? '.' : ` and which would need about ${num(t.effort, 0)} person-months instead of ${num(a.effort, 0)}.`}`,
    );
  }
  return parts.join(' ');
}

export function statusUpdate(p: ProjectInput): string {
  const e = computeProject(p);
  const t = e.timeline;
  const top = e.riskRegister.rows[0];
  const lines = [`Status update: ${p.name}`];
  if (t.status.kind === 'not-started') {
    lines.push(`Work has not started. The plan is ${num(e.duration)} months with about ${num(e.team)} people, and the most likely cost is ${money(e.simulation.p50)} (80% sure under ${money(e.simulation.p80)}).`);
    lines.push(`The client deadline is ${num(p.deadline)} months, rated “${e.feasibility}”.`);
  } else {
    lines.push(`We are in month ${num(t.elapsed)} of a ${num(e.duration)}-month plan with ${pct(t.eva.percentComplete)} of the work done. Status: ${t.status.label.toLowerCase()}.`);
    lines.push(`At the current pace we finish around month ${num(t.forecastFinish)}; the deadline is month ${num(p.deadline)}.`);
    if (t.eva.ac > 0) lines.push(`Spent so far: ${money(t.eva.ac)}. Expected cost at completion: ${money(t.eva.eac)} against a budget of ${money(e.budget)}.`);
  }
  if (top) lines.push(`Main risk: ${top.name} (${pct(top.probability)} likely, ${money(top.cost)} if it happens).`);
  return lines.join('\n\n');
}

export function answerLocally(question: string, p: ProjectInput): LocalAnswer {
  const q = question.toLowerCase();
  const e = computeProject(p);

  if (/\b(status|progress) (update|report)\b|\bwrite .*(update|report|summary)\b/.test(q)) return { text: statusUpdate(p) };

  const whatIf = runWhatIf(p, parseWhatIf(question, p));
  if (whatIf) return { text: describeWhatIf(whatIf, p), whatIf };

  if (/\bp80\b|\bp50\b|confidence|\bsure\b/.test(q))
    return {
      text: `P50 is ${money(e.simulation.p50)}: half of the 2,000 simulated outcomes cost less. P80 is ${money(e.simulation.p80)}, which is ${money(e.simulation.p80 - e.simulation.p50)} more, because size can grow by up to 35%, ratings can be off by about 10%, and recorded risks may happen. Budgeting at P80 gives an 80% chance of staying within budget.`,
    };
  if (/\brisks?\b/.test(q)) {
    const top = e.riskRegister.rows[0];
    return {
      text: top
        ? `Start with “${top.name}”. Its exposure is the largest: ${pct(top.probability)} × ${money(top.cost)} = ${money(top.exposure)}, out of ${money(e.riskRegister.total)} in total. Spend on reducing it only if the reduction is worth more than it costs.`
        : 'No risks are recorded yet. Open the Risks tab and choose “Suggest risks” to get a starting list.',
    };
  }
  if (/\b(cheaper|reduce cost|lower cost|save money|cut cost|expensive|drives?|drivers?)\b/.test(q)) {
    const d = e.costDrivers[0];
    const rated = COST_DRIVERS.find((x) => x.id === d.id);
    return {
      text: `${d.name} moves the cost most: from ${money(d.low, true)} at its best rating to ${money(d.high, true)} at its worst (${rated?.group.toLowerCase()} factor). The other lever is scope. Ask “What if we cut scope by 20%?” to see the effect.`,
    };
  }
  if (/\b(deadline|late|on time|finish|when|schedule|behind)\b/.test(q)) {
    const t = e.timeline;
    const started = t.status.kind !== 'not-started';
    return {
      text: started
        ? `Status: ${t.status.label.toLowerCase()}. At the current pace the project finishes around month ${num(t.forecastFinish)}, and the deadline is month ${num(p.deadline)}.`
        : `The work needs about ${num(e.duration)} months and the deadline allows ${num(p.deadline)}, which is rated “${e.feasibility}”. The PERT chance of meeting it is ${pct(e.deadlineProbability.value.probability)}.`,
    };
  }
  if (/\b(cost|budget|price|spend|spent)\b/.test(q))
    return { text: `The P50 budget is ${money(e.simulation.p50)} and there is an 80% chance of staying under ${money(e.simulation.p80)}. That is ${num(e.final.value.effort)} person-months at ${money(p.rate)} each, plus the risks that may happen.` };
  if (/\b(team|people|staff)\b/.test(q)) return { text: `The plan needs ${num(e.team)} people on average for ${num(e.duration)} months. Ask “What if we add 2 people?” to see what a larger team changes.` };
  if (/\b(method|methods|agree|cocomo|delphi|function points?)\b/.test(q))
    return {
      text: `Five methods are averaged: ${e.methods.filter((m) => m.include).map((m) => `${m.method} ${num(m.effort)}`).join(', ')} person-months. The lowest is ${pct(e.final.value.agreement)} of the highest. ${e.final.value.agreement < 0.5 ? 'That is a wide gap, so check the size inputs before relying on one number.' : 'That is reasonably close.'}`,
    };
  return {
    text: 'I work from a fixed set of questions when no AI model is connected. Try the deadline, the budget, the team, risks, or a change such as “What if the deadline is 8 months?” or “What if we cut scope by 20%?”.',
  };
}
