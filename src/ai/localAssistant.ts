/**
 * Built-in assistant: works offline with keyword rules. It understands common
 * what-if questions and words the engine's results. No model, no network.
 */
import { COST_DRIVERS, LOC_PER_FP, computeProject, type ProjectInput } from '../engine';
import { money, num, pct } from '../components/format';
import { runWhatIf, type WhatIfPatch, type WhatIfResult } from './whatIf';
import { getLang, say, tr } from '../i18n';
import { has, withDigits, words } from './arabic';

export interface LocalAnswer {
  text: string;
  whatIf?: WhatIfResult;
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const LANGUAGE_ALIASES: [RegExp, string][] = [
  [/سي ?(\+\+|بلس بلس)/, 'C++'],
  [/بايثون|سي شارب|روبي|كوتلن|سويفت|جافا ?سكر/, 'OO languages'],
  [/كوبول/, 'COBOL/Fortran'],
  [/جافا/, 'Java'],
  [/\bc\+\+/i, 'C++'],
  [/\b(python|c#|ruby|kotlin|swift|typescript|javascript|go)\b/i, 'OO languages'],
  [/\bvisual basic\b/i, 'Visual Basic'],
  [/\bcobol\b/i, 'COBOL/Fortran'],
  [/\bassembly\b/i, 'Assembly'],
  [/\bjava\b/i, 'Java'],
  [/\b(?:in|to|use) c\b/i, 'C'],
];

/** The same questions asked in Arabic. The words are in plain spelling: see plainArabic(). */
function parseArabic(question: string, project: ProjectInput): WhatIfPatch {
  const q = withDigits(question);
  const patch: WhatIfPatch = {};
  if (!has(q, 'ماذا (?:لو|يحدث|سيحدث)|لو|اذا|افترض|هل|غير|بدل|استخدم|قلل|قلص|قصر|احذف|ازل|اضف|زد|زياده|مدد|انقل|اجعل|حدد|اضبط')) return patch;

  const less = 'قلل|قلص|[ين]قلل|[ين]قلص|[ين]?قصر|[ين]?نقص|انقص|تقليل|تقليص|تقصير|احذف|حذف|[ين]حذف|[ين]?خفض|تخفيض|ازل|ازال|[ين]زيل|اقل|اقصر|اصغر|اختصر|ابكر|قبل';
  const more = 'زاد|زد|زياد|[ين]زيد|[ين]?مدد|تمديد|اطول|اكثر|اضف|اضاف|[ين]ضيف|اجل|تاجيل|وظف|[ين]وظف|توظيف';

  const scope = /(\d+(?:\.\d+)?)\s*(?:%|(?:بال|في ال)م[ائ]*ه)/.exec(q);
  if (scope && has(q, 'نطاق|ميز|حجم|متطلبات|وظائف|خصائص')) patch.scopePercent = (has(q, less) ? -1 : 1) * Number(scope[1]);

  const months = /(\d+(?:\.\d+)?)\s*(?:شهر|اشهر|شهور)/.exec(q);
  if (months) {
    const n = Number(months[1]);
    if (has(q, more)) patch.deadline = project.deadline + n;
    else if (patch.scopePercent === undefined && has(q, less)) patch.deadline = Math.max(0.5, project.deadline - n);
    else patch.deadline = n;
  }

  const people = /(\d+)\s*(?:شخص|اشخاص|افراد|مطور|مبرمج|مهندس|موظف|عضو|اعضاء)/.exec(q);
  if (people) {
    const n = Number(people[1]);
    const team = Math.max(1, Math.round(computeProject(project).team));
    patch.teamSize = has(q, more) ? team + n : has(q, `${less}|فقد|خسر|غادر`) ? Math.max(1, team - n) : n;
  }

  const rate = /(?:تكلفه العمل|تكلفه الشخص|الاجر|الاجور|الراتب)\D{0,20}(\d[\d,]*)\s*(k|الف|الاف)?/.exec(q);
  if (rate) patch.rate = Number(rate[1].replace(/,/g, '')) * (rate[2] ? 1000 : 1);

  const team = /(?:فريق|مطور|مبرمج|مهندس|اشخاص).*?(قليل الخبره|مبتدئ|اضعف|جديد|متمرس|خبير|خبراء|خبره|اقوي|افضل)/.exec(q);
  if (team) {
    const rating = /قليل|مبتدئ|اضعف|جديد/.test(team[1]) ? 'L' : 'H';
    patch.drivers = [{ id: 'ACAP', rating }, { id: 'PCAP', rating }];
  }
  return patch;
}

/** Turn a question into input changes. Returns an empty patch when it is not a what-if. */
export function parseWhatIf(question: string, project: ProjectInput): WhatIfPatch {
  if (/[\u0621-\u064A]/.test(question)) {
    const patch = parseArabic(question, project);
    const lang = LANGUAGE_ALIASES.find(([re]) => re.test(question));
    const asked = Object.keys(patch).length > 0 || has(withDigits(question), 'ماذا لو|لو|هل|غير|بدل|استخدم');
    if (asked && lang && lang[1] in LOC_PER_FP && lang[1] !== project.language) patch.language = lang[1];
    return patch;
  }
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
        ? say('The P50 budget stays at {0}.', money(b.p50))
        : d > 0
          ? say('The P50 budget goes up by {0} to {1}, and P80 becomes {2}.', money(Math.abs(d)), money(a.p50), money(a.p80))
          : say('The P50 budget goes down by {0} to {1}, and P80 becomes {2}.', money(Math.abs(d)), money(a.p50), money(a.p80)),
    );
    if (Math.abs(a.duration - b.duration) >= 0.05) parts.push(say('Nominal duration changes from {0} to {1} months.', num(b.duration), num(a.duration)));
    if (r.patch.deadline !== undefined || a.feasibility !== b.feasibility) {
      const deadline = r.patch.deadline ?? project.deadline;
      parts.push(
        a.feasibility === 'On track'
          ? say('A {0}-month deadline is realistic: the chance of meeting it is {1}.', num(deadline), pct(a.deadlineChance))
          : a.feasibility === 'Compressed'
            ? say('A {0}-month deadline means compressing the schedule, so it needs more effort. The chance of meeting it is {1}.', num(deadline), pct(a.deadlineChance))
            : say('A {0}-month deadline is below 75% of the nominal schedule, which the model treats as impossible.', num(deadline)),
      );
    }
  }
  if (r.team) {
    const t = r.team;
    parts.push(
      t.feasibility === 'On track'
        ? say('A team of {0} takes communication channels from {1} to {2}. Dividing the effort evenly gives {3} months, which the schedule model rates “{4}”.', t.size, t.channelsBefore, t.channelsAfter, num(t.months), tr(t.feasibility))
        : say('A team of {0} takes communication channels from {1} to {2}. Dividing the effort evenly gives {3} months, which the schedule model rates “{4}” and which would need about {5} person-months instead of {6}.', t.size, t.channelsBefore, t.channelsAfter, num(t.months), tr(t.feasibility), num(t.effort, 0), num(a.effort, 0)),
    );
  }
  return parts.join(' ');
}

export function statusUpdate(p: ProjectInput): string {
  const e = computeProject(p);
  const t = e.timeline;
  const top = e.riskRegister.rows[0];
  const lines = [say('Status update: {0}', p.name)];
  if (t.status.kind === 'not-started') {
    lines.push(say('Work has not started. The plan is {0} months with about {1} people, and the most likely cost is {2} (80% sure under {3}).', num(e.duration), num(e.team), money(e.simulation.p50), money(e.simulation.p80)));
    lines.push(say('The client deadline is {0} months, rated “{1}”.', num(p.deadline), tr(e.feasibility)));
  } else {
    lines.push(say('We are in month {0} of a {1}-month plan with {2} of the work done. Status: {3}.', num(t.elapsed), num(e.duration), pct(t.eva.percentComplete), tr(t.status.label).toLowerCase()));
    lines.push(say('At the current pace we finish around month {0}; the deadline is month {1}.', num(t.forecastFinish), num(p.deadline)));
    if (t.eva.ac > 0) lines.push(say('Spent so far: {0}. Expected cost at completion: {1} against a budget of {2}.', money(t.eva.ac), money(t.eva.eac), money(e.budget)));
  }
  if (top) lines.push(say('Main risk: {0} ({1} likely, {2} if it happens).', top.name, pct(top.probability), money(top.cost)));
  return lines.join('\n\n');
}

export function answerLocally(question: string, p: ProjectInput): LocalAnswer {
  const q = question.toLowerCase();
  const e = computeProject(p);

  if (words(/\b(status|progress) (update|report)\b|\bwrite .*(update|report|summary)\b/, 'اكتب .*(?:تحديث|تقرير|ملخص)|تحديثا? (?:ال|لل)حاله|تقرير الحاله').test(q)) return { text: statusUpdate(p) };

  const whatIf = runWhatIf(p, parseWhatIf(question, p));
  if (whatIf) return { text: describeWhatIf(whatIf, p), whatIf };

  if (words(/\bp80\b|\bp50\b|confidence|\bsure\b/, 'ثقه|متاكد|مؤكد|واثق').test(q))
    return {
      text: say('P50 is {0}: half of the 2,000 simulated outcomes cost less. P80 is {1}, which is {2} more, because size can grow by up to 35%, ratings can be off by about 10%, and recorded risks may happen. Budgeting at P80 gives an 80% chance of staying within budget.', money(e.simulation.p50), money(e.simulation.p80), money(e.simulation.p80 - e.simulation.p50)),
    };
  if (words(/\brisks?\b/, 'خطر|مخاطر|اخطار').test(q)) {
    const top = e.riskRegister.rows[0];
    return {
      text: top
        ? say('Start with “{0}”. Its exposure is the largest: {1} × {2} = {3}, out of {4} in total. Spend on reducing it only if the reduction is worth more than it costs.', top.name, pct(top.probability), money(top.cost), money(top.exposure), money(e.riskRegister.total))
        : say('No risks are recorded yet. Open the Risks tab and choose “Suggest risks” to get a starting list.'),
    };
  }
  if (words(/\b(cheaper|reduce cost|lower cost|save money|cut cost|expensive|drives?|drivers?)\b/, 'ارخص|[ين]?خفض التكلفه|تخفيض التكلفه|تقليل التكلفه|[ين]قلل التكلفه|[ين]?وفر|توفير|[ين]حرك التكلفه|عوامل|مكلف').test(q)) {
    const d = e.costDrivers[0];
    const rated = COST_DRIVERS.find((x) => x.id === d.id);
    return {
      text: say('{0} moves the cost most: from {1} at its best rating to {2} at its worst ({3} factor). The other lever is scope. Ask “What if we cut scope by 20%?” to see the effect.', tr(d.name), money(d.low, true), money(d.high, true), tr(rated?.group ?? '').toLowerCase()),
    };
  }
  if (words(/\b(deadline|late|on time|finish|when|schedule|behind)\b/, 'موعد|متاخر|[ينس]*تاخر|[ينس]*نتهي|متي|جدول|الوقت|المده').test(q)) {
    const t = e.timeline;
    const started = t.status.kind !== 'not-started';
    return {
      text: started
        ? say('Status: {0}. At the current pace the project finishes around month {1}, and the deadline is month {2}.', tr(t.status.label).toLowerCase(), num(t.forecastFinish), num(p.deadline))
        : say('The work needs about {0} months and the deadline allows {1}, which is rated “{2}”. The PERT chance of meeting it is {3}.', num(e.duration), num(p.deadline), tr(e.feasibility), pct(e.deadlineProbability.value.probability)),
    };
  }
  if (words(/\b(cost|budget|price|spend|spent)\b/, '[يتس]*كلف|تكلفه|تكاليف|ميزاني|سعر|صرف|مصروف').test(q))
    return { text: say('The P50 budget is {0} and there is an 80% chance of staying under {1}. That is {2} person-months at {3} each, plus the risks that may happen.', money(e.simulation.p50), money(e.simulation.p80), num(e.final.value.effort), money(p.rate)) };
  if (words(/\b(team|people|staff)\b/, 'فريق|اشخاص|شخص|موظف|مطور').test(q)) return { text: say('The plan needs {0} people on average for {1} months. Ask “What if we add 2 people?” to see what a larger team changes.', num(e.team), num(e.duration)) };
  if (words(/\b(method|methods|agree|cocomo|delphi|function points?)\b/, 'طريقه|طرق|[يت]تفق|اتفاق|نقاط الوظيفيه|النقاط الوظيفيه').test(q))
    return {
      text: say('Five methods are averaged: {0} person-months. The lowest is {1} of the highest. {2}', e.methods.filter((m) => m.include).map((m) => `${tr(m.method)} ${num(m.effort)}`).join(getLang() === 'ar' ? '، ' : ', '), pct(e.final.value.agreement), e.final.value.agreement < 0.5 ? say('That is a wide gap, so check the size inputs before relying on one number.') : say('That is reasonably close.')),
    };
  return {
    text: say('I work from a fixed set of questions when no AI model is connected. Try the deadline, the budget, the team, risks, or a change such as “What if the deadline is 8 months?” or “What if we cut scope by 20%?”.'),
  };
}
