/**
 * Mock AI provider: keyword rules, no network. Deterministic so the
 * prototype behaves the same every time. A real provider can replace it later.
 */
import { DEFAULT_LABOUR_RATE } from '../config/app';
import { FP_TYPES, fmt, hashSeed, mulberry32, type CocomoMode, type FpType, type Rating, type DelphiTask } from '../engine';
import type { AiProvider, DelphiPersona, ExplainContext, RiskIdea, SizingSuggestion, Suggestion } from './types';
import { getLang, mark, say, tr } from '../i18n';
import { monthsIn, plainArabic, words, type Words } from './arabic';

const FP_KEYWORDS: Record<FpType, Words> = {
  EI: words(/\b(enter|submit|create|add|register|update|edit|delete|upload|book|cancel|apply|sign up|log in|login)\b/i, 'ادخال|[يتن]دخل|دخول|تقديم|[يتن]قدم|انشاء|[يتن]نشئ|اضاف[هت]|[يتن]ضيف|تسجيل|[يتن]سجل|تحديث|[يتن]حدث|تعديل|[يتن]عدل|حذف|[يتن]حذف|رفع|[يتن]رفع|حجز|[يتن]حجز|الغاء|[يتن]لغ[يو]|استلام|اعاره'),
  EO: words(/\b(report|print|export|notif\w*|email|invoice|receipt|summary|dashboard|statement)\b/i, 'تقرير|تقارير|طباع|[يتن]طبع|تصدير|[يتن]صدر|اشعار|[يتن]رسل|بريد|رسائل|رساله|تنبيه|تذكير|فاتور|فواتير|ايصال|ملخص|لوحه|كشف'),
  EQ: words(/\b(search|view|list|look ?up|browse|filter|check|query|display|find)\b/i, 'بحث|[يتن]بحث|عرض|[يتن]عرض|استعراض|[يتن]ستعرض|[يتن]شاهد|[يتن]طلع|تصفح|[يتن]تصفح|استعلام|تصفيه|[يتن]صفي|فحص|قائمه'),
  ILF: words(/\b(store|record|records|database|maintain|keep|catalog\w*|account|history|inventory)\b/i, 'تخزين|[يتن]خزن|حفظ|[يتن]حفظ|[يتن]حتفظ|سجل|قاعده بيانات|قواعد بيانات|فهرس|حسابات|حسابه|مخزون'),
  EIF: words(/\b(external|integrat\w*|api|third[- ]party|gateway|import|sync\w*|legacy)\b/i, 'خارجي|تكامل|[يتن]تكامل|ربط|[يتن]ربط|واجهه برمج|طرف ثالث|بوابه|استيراد|[يتن]ستورد|مزامن|[يتن]زامن|نظام اخر|انظمه اخري|نظام قديم|النظام القديم'),
};

const FP_LABEL: Record<FpType, string> = {
  EI: mark('inputs (user enters or changes data)'),
  EO: mark('outputs (reports, notifications, exports)'),
  EQ: mark('inquiries (search or view without changes)'),
  ILF: mark('internal files (data the system keeps)'),
  EIF: mark('external files (data owned by another system)'),
};

const GSC_KEYWORDS: [Words, string][] = [
  [words(/\b(online|web|internet|mobile)\b/i, 'انترنت|ويب|جوال|هاتف|موقع الكتروني'), mark('online/web use')],
  [words(/\b(real[- ]time|fast|performance|response time|seconds?)\b/i, 'لحظي|سريع|سرعه|اداء|زمن الاستجابه|ثاني(?:ه|تين)|ثوان'), mark('performance needs')],
  [words(/\b(secure|security|encrypt\w*|privacy|audit)\b/i, 'امن(?!اء)|امان|مشفر|تشفير|خصوصيه|تدقيق'), mark('security and audit')],
  [words(/\b(distributed|multiple sites|branches|cloud)\b/i, 'موزع|عده مواقع|فروع|سحاب'), mark('distributed or multi-site use')],
  [words(/\b(concurrent|thousands|peak|scal\w*)\b/i, 'متزامن|الاف|ذروه|توسع'), mark('high transaction rate')],
  [words(/\b(reus\w*|configurable|change\w*)\b/i, 'اعاده استخدام|تغيير|قابل للتخصيص'), mark('built for change')],
];

function sentences(text: string): string[] {
  return text
    .split(/\n|(?<=[.!?؟])\s+/)
    .map((s) => s.replace(/^[-*•\s]*(FR-\d+[:.)]?\s*)?/i, '').trim())
    .filter((s) => s.length > 3);
}

function suggest<T>(value: T, reason: string, evidence?: string): Suggestion<T> {
  return { value, reason, evidence };
}

/** Common risks and the wording that points to them. Probability and cost are starting values to edit. */
const RISK_LIBRARY: [Words, RiskIdea, string][] = [
  [words(/\b(payment|pay|card|gateway|checkout)\b/i, 'دفع|[يتن]دفع|مدفوع|بطاق'), { name: mark('Payment provider approval takes longer than planned'), probability: 0.35, cost: 20000 }, mark('Payments need outside approval and extra testing.')],
  [words(/\b(external|integrat\w*|api|third[- ]party|legacy|import)\b/i, 'خارجي|تكامل|[يتن]تكامل|ربط|طرف ثالث|استيراد|[يتن]ستورد|نظام قديم|النظام القديم'), { name: mark('An external system is harder to connect than expected'), probability: 0.4, cost: 18000 }, mark('You do not control the other system or its documentation.')],
  [words(/\b(patient|medical|privacy|personal data|encrypt\w*|audit|secure|security)\b/i, 'مريض|مرضي|طبي|خصوصيه|بيانات شخصيه|تشفير|مشفر|تدقيق|امن(?!اء)|امان'), { name: mark('Security or privacy review finds problems late'), probability: 0.3, cost: 15000 }, mark('Sensitive data usually means a review before launch.')],
  [words(/\b(concurrent|thousands|peak|scal\w*|real[- ]time|performance)\b/i, 'متزامن|الاف|ذروه|توسع|لحظي|اداء'), { name: mark('Performance targets need rework'), probability: 0.3, cost: 16000 }, mark('The text sets speed or load targets.')],
  [words(/\b(sensor|hardware|firmware|device|embedded)\b/i, 'مستشعر|حساسات|عتاد|اجهزه|مدمج'), { name: mark('Hardware changes or arrives late'), probability: 0.35, cost: 40000 }, mark('Software waits for hardware it runs on.')],
];
const GENERAL_RISKS: [RiskIdea, string][] = [
  [{ name: mark('Requirements change after design starts'), probability: 0.5, cost: 15000 }, mark('The most common cause of overruns in any project.')],
  [{ name: mark('A key team member leaves'), probability: 0.15, cost: 20000 }, mark('Knowledge is lost and a replacement needs time.')],
];

/** Risk ideas from wording in the text, skipping names already in the register. */
export function suggestRisks(text: string, existing: string[] = []): Suggestion<RiskIdea>[] {
  const lines = sentences(text);
  // Two shared long words ("requirements change") mean the risk is already covered.
  const long = (n: string) => new Set(plainArabic(n.toLowerCase()).replace(/(?<![\u0621-\u064A])ال/g, '').match(/[a-z]{5,}|[\u0621-\u064A]{4,}/g) ?? []);
  const have = existing.map(long);
  const covered = (name: string) => have.some((h) => [...long(name)].filter((x) => h.has(x)).length >= 2);
  return [
    ...RISK_LIBRARY.filter(([re]) => re.test(text)).map(([re, risk, why]) => suggest(risk, why, lines.find((l) => re.test(l)))),
    ...GENERAL_RISKS.map(([risk, why]) => suggest(risk, why)),
  ]
    .filter(({ value: { name } }) => [name, tr(name)].every((n) => !existing.includes(n) && !covered(n)))
    .map((r) => ({ ...r, value: { ...r.value, name: tr(r.value.name) }, reason: tr(r.reason) }));
}

export function mockSuggestSizing(requirements: string): SizingSuggestion {
  const lines = sentences(requirements);
  const counts = {} as Record<FpType, Suggestion<number>>;
  for (const t of FP_TYPES) {
    const hits = [...new Set(lines.filter((l) => FP_KEYWORDS[t].test(l)))];
    const n = Math.max(1, hits.length);
    counts[t] = {
      ...suggest(
        n,
        hits.length
          ? hits.length > 1
            ? say('{0} requirements describe {1}.', hits.length, tr(FP_LABEL[t]))
            : say('1 requirement describes {0}.', tr(FP_LABEL[t]))
          : say('No clear {0} found; assumed 1. Please check.', tr(FP_LABEL[t])),
        hits[0],
      ),
      items: hits.map((h) => (h.length > 60 ? `${h.slice(0, 57).trimEnd()}…` : h)),
    };
  }

  const gscHits = GSC_KEYWORDS.filter(([re]) => re.test(requirements));
  const sumFi = Math.min(70, 30 + gscHits.length * 4);
  const firstGsc = gscHits.length ? lines.find((l) => gscHits[0][0].test(l)) : undefined;

  const embedded = words(/\b(embedded|firmware|sensor|hardware|real[- ]time control|flight|device driver)\b/i, 'مدمج|برنامج ثابت|برمجيات ثابته|مستشعر|حساسات|عتاد|طيران|تحكم لحظي|مسير');
  const semi = words(/\b(integrat\w*|distributed|marketplace|payment|multiple systems|legacy)\b/i, 'تكامل|[يتن]تكامل|موزع|سوق|بوابه دفع|مدفوعات|انظمه متعدده|نظام قديم|النظام القديم');
  const modeEvidence = lines.find((l) => embedded.test(l)) ?? lines.find((l) => semi.test(l));
  const mode: CocomoMode = embedded.test(requirements) ? 'embedded' : semi.test(requirements) ? 'semidetached' : 'organic';

  const langMatch = requirements.match(/\b(Java|C\+\+|C#|Python|SQL|Smalltalk|Ada|COBOL|Visual Basic|C)\b/) ?? requirements.match(/(بايثون|جافا(?! ?س)|كوبول)/);
  const language = langMatch
    ? { 'C#': 'OO languages', Python: 'OO languages', بايثون: 'OO languages', جافا: 'Java', كوبول: 'COBOL/Fortran' }[langMatch[1]] ?? (langMatch[1] === 'COBOL' ? 'COBOL/Fortran' : langMatch[1])
    : mode === 'embedded'
      ? 'C'
      : 'Java';

  const critical = words(/\b(safety|medical|patients?|payments?|pays?|paid|financial|flight|life)\b/i, 'سلامه|طبي|مرضي|مريض|دفع|[يتن]دفع|مدفوع|مالي|طيران|حياه');
  const critEvidence = lines.find((l) => critical.test(l));
  const drivers: Record<string, Suggestion<Rating>> = {
    RELY: critEvidence
      ? suggest<Rating>(mode === 'embedded' ? 'VH' : 'H', say('Failures would harm people or money, so reliability matters.'), critEvidence)
      : suggest<Rating>('N', say('No safety- or money-critical wording found.')),
    CPLX: suggest<Rating>(
      mode === 'embedded' ? 'VH' : mode === 'semidetached' ? 'H' : 'N',
      say('Complexity follows the project type ({0}).', tr(mode)),
      modeEvidence,
    ),
    ACAP: suggest<Rating>('N', say('Team capability unknown; nominal until the team says otherwise.')),
    PCAP: suggest<Rating>('N', say('Team capability unknown; nominal until the team says otherwise.')),
    TOOL: suggest<Rating>('H', say('Modern IDEs, CI and frameworks are assumed.')),
  };

  const dl = monthsIn(requirements);
  const dlEvidence = dl ? lines.find((l) => monthsIn(l)?.found === dl.found) : undefined;

  const questions: string[] = [];
  if (!langMatch) questions.push(say('Which programming language will you use? (assumed {0})', tr(language)));
  if (!dl) questions.push(say('When does the client need the system? (assumed 6 months)'));
  if (FP_TYPES.some((t) => !lines.some((l) => FP_KEYWORDS[t].test(l))))
    questions.push(say('Some function types were not found in the text. Are there reports or external systems not yet written down?'));
  questions.push(say('How experienced is the team with this kind of system?'));

  return {
    counts,
    sumFi: suggest(
      sumFi,
      gscHits.length ? say('Base 30, plus 4 for each of: {0}.', gscHits.map((g) => tr(g[1])).join(getLang() === 'ar' ? '، ' : ', ')) : say('Base value 30; no special system characteristics found.'),
      firstGsc,
    ),
    mode: suggest(mode, mode === 'organic' ? say('Small in-house style system with familiar requirements.') : say('Wording points to a {0} project.', tr(mode)), modeEvidence),
    language: suggest(language, langMatch ? say('The requirements name {0}.', langMatch[1]) : say('Not stated; {0} is a common choice for this type.', tr(language)), langMatch ? lines.find((l) => l.includes(langMatch[1])) : undefined),
    drivers,
    rate: suggest(DEFAULT_LABOUR_RATE, say('Default labour rate per person-month.')),
    deadline: suggest(dl ? Number(dl.months) : 6, dl ? say('Deadline stated in the requirements.') : say('No deadline stated; assumed 6 months.'), dlEvidence),
    clarifyingQuestions: questions,
    name: requirements.match(/^#\s+(.+?)(?:\s+[\u2014\u2013:-]\s+.*)?$/m)?.[1]?.slice(0, 80),
    risks: suggestRisks(requirements),
  };
}

export const PERSONAS: DelphiPersona[] = [
  { name: mark('Ava'), role: mark('Cautious architect'), bias: 0.25 },
  { name: mark('Ben'), role: mark('Optimistic developer'), bias: -0.2 },
  { name: mark('Chen'), role: mark('Test lead'), bias: 0.1 },
  { name: mark('Dana'), role: mark('Project manager'), bias: 0 },
];

const DELPHI_TASKS: [string, number][] = [
  [mark('Requirements and analysis'), 0.1],
  [mark('Design'), 0.3],
  [mark('Coding'), 0.2],
  [mark('Testing'), 0.3],
  [mark('Deployment'), 0.1],
];

/** First-round, independent estimates (hours) from each persona. */
export function mockDelphiPanel(projectName: string, baseHours: number): { personas: DelphiPersona[]; tasks: DelphiTask[] } {
  const rnd = mulberry32(hashSeed(projectName));
  const tasks = DELPHI_TASKS.map(([name, share]) => ({
    name,
    estimates: PERSONAS.map((p) => Math.round(baseHours * share * (1 + p.bias) * (0.92 + rnd() * 0.16))),
  }));
  return { personas: PERSONAS, tasks };
}

/** Canned explanations. The numbers come from the engine through `ctx`. */
export function mockExplain(topic: string, ctx: ExplainContext): string {
  const n = (k: string, d = 1) => (typeof ctx[k] === 'number' ? fmt(ctx[k] as number, d) : String(ctx[k] ?? '?'));
  switch (topic) {
    case 'timeline':
      return say('The bar is the plan: {0} months split into five phases. The marker shows today (month {1}). The dark strip is the work actually done, worth {2} planned months. {3}. If the current pace holds, the project finishes around month {4}, against a deadline of month {5}.', n('plan'), n('elapsed'), n('done'), tr(String(ctx.status)), n('forecast'), n('deadline'));
    case 'scurve':
      return say('Each point is one of 2,000 simulated outcomes. Half of them cost less than ${0} (P50). Eighty percent cost less than ${1} (P80), so budgeting at P80 leaves room for the risks that may happen.', n('p50', 0), n('p80', 0));
    case 'methods':
      return say('Five methods estimate the same project. Their average, {0} person-months, is the final estimate. The lowest is {1} of the highest; closer to 1 means the methods agree.', n('final'), n('agreement', 2));
    case 'compression':
      return say('Squeezing the schedule costs effort fast: effort grows with the fourth power of the compression. Below 75% of the nominal {0} months, the schedule is considered impossible. At {1} months the plan is "{2}".', n('nominal'), n('deadline'), tr(String(ctx.feasibility)));
    case 'drivers':
      return say('These are the cost drivers that could swing the cost the most, from their best to their worst rating. The widest bar, {0}, deserves the most attention.', tr(String(ctx.top)));
    case 'gantt':
      return say('Tasks in blue are on the critical path: any delay there delays the whole project ({0} months). Grey tasks have slack. The chance of finishing by the deadline is {1}%.', n('duration'), n('probability', 0));
    case 'team':
      return say('With {0} people there are {1} communication channels. Channels grow roughly with the square of the team size, which is why adding people late can slow a project down.', n('n', 0), n('channels', 0));
    case 'availability':
      return say('Components in a chain multiply their availabilities, so the weakest link dominates. Adding a redundant copy of a tier removes most of its downtime. Total availability is {0}%, about {1} minutes of downtime per month.', n('total', 4), n('downtime'));
    case 'capacity':
      return say('Response time stays flat until utilization gets high, then rises steeply (the "hockey stick"). At {0}% utilization the response time is {1} s. Keeping servers around the target utilization needs {2} servers.', n('rho', 0), n('r', 3), n('servers', 0));
    case 'cashflow':
      if (!Number.isFinite(Number(ctx.payback))) return say('The line is the cumulative cash flow. It starts negative (the development cost) and does not reach zero in these years, so the project does not pay for itself. NPV is ${0} at a {1}% discount rate.', n('npv', 0), n('rate', 0));
      return say('The line is the cumulative cash flow. It starts negative (the development cost) and crosses zero at break-even, around year {0}. NPV is ${1} at a {2}% discount rate.', n('payback'), n('npv', 0), n('rate', 0));
    case 'decision':
      return say('Each option\'s expected cost weighs every outcome by its probability. {0} has the lowest expected cost.', tr(String(ctx.best)));
    case 'risks':
      return say('Risk exposure is probability times cost. The total exposure, ${0}, is a reasonable contingency reserve. Tackle the top row first.', n('total', 0));
    case 'burnup':
      return say('The grey line is all issues opened so far, the blue line the ones closed. {0} of {1} are closed. Re-playing past weeks\' pace 2,000 times gives a 50% chance of finishing the rest by {2} and an 85% chance by {3}. If the grey line keeps rising, scope is growing.', n('closed', 0), n('total', 0), ctx.p50, ctx.p85);
    case 'growth':
      return say('The dashed line is how the estimate expected the code to grow: little during requirements and design, most during coding and testing. The repository has about {0} lines now, against {1} planned for this point and {2} in total.', n('actual', 0), n('planned', 0), n('estimated', 0));
    case 'weekly':
      return say('{0} commits and {1} merged pull requests so far, with up to {2} people active in a week. Active contributors per week drive the approximate actual cost.', n('commits', 0), n('prs', 0), n('peak', 0));
    case 'reality':
      return tr(String(ctx.verdict ?? ''));
    default:
      return say('This chart is calculated by the engine from your inputs. Change an input and it updates.');
  }
}

export const mockProvider: AiProvider = {
  suggestSizing: async (text) => {
    await new Promise((r) => setTimeout(r, 450));
    return mockSuggestSizing(text);
  },
  delphiPanel: mockDelphiPanel,
  explain: mockExplain,
};
