/**
 * Mock AI provider: keyword rules, no network. Deterministic so the
 * prototype behaves the same every time. A real provider can replace it later.
 */
import { DEFAULT_LABOUR_RATE } from '../config/app';
import { FP_TYPES, fmt, hashSeed, mulberry32, type CocomoMode, type FpType, type Rating, type DelphiTask } from '../engine';
import type { AiProvider, DelphiPersona, ExplainContext, SizingSuggestion, Suggestion } from './types';

const FP_KEYWORDS: Record<FpType, RegExp> = {
  EI: /\b(enter|submit|create|add|register|update|edit|delete|upload|book|cancel|apply|sign up|log in|login)\b/i,
  EO: /\b(report|print|export|notif\w*|email|invoice|receipt|summary|dashboard|statement)\b/i,
  EQ: /\b(search|view|list|look ?up|browse|filter|check|query|display|find)\b/i,
  ILF: /\b(store|record|records|database|maintain|keep|catalog\w*|account|history|inventory)\b/i,
  EIF: /\b(external|integrat\w*|api|third[- ]party|gateway|import|sync\w*|legacy)\b/i,
};

const FP_LABEL: Record<FpType, string> = {
  EI: 'inputs (user enters or changes data)',
  EO: 'outputs (reports, notifications, exports)',
  EQ: 'inquiries (search or view without changes)',
  ILF: 'internal files (data the system keeps)',
  EIF: 'external files (data owned by another system)',
};

const GSC_KEYWORDS: [RegExp, string][] = [
  [/\b(online|web|internet|mobile)\b/i, 'online/web use'],
  [/\b(real[- ]time|fast|performance|response time|seconds?)\b/i, 'performance needs'],
  [/\b(secure|security|encrypt\w*|privacy|audit)\b/i, 'security and audit'],
  [/\b(distributed|multiple sites|branches|cloud)\b/i, 'distributed or multi-site use'],
  [/\b(concurrent|thousands|peak|scal\w*)\b/i, 'high transaction rate'],
  [/\b(reus\w*|configurable|change\w*)\b/i, 'built for change'],
];

function sentences(text: string): string[] {
  return text
    .split(/\n|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[-*•\s]*(FR-\d+[:.)]?\s*)?/i, '').trim())
    .filter((s) => s.length > 3);
}

function suggest<T>(value: T, reason: string, evidence?: string): Suggestion<T> {
  return { value, reason, evidence };
}

export function mockSuggestSizing(requirements: string): SizingSuggestion {
  const lines = sentences(requirements);
  const counts = {} as Record<FpType, Suggestion<number>>;
  for (const t of FP_TYPES) {
    const hits = lines.filter((l) => FP_KEYWORDS[t].test(l));
    const n = Math.max(1, hits.length);
    counts[t] = suggest(
      n,
      hits.length
        ? `${hits.length} requirement${hits.length > 1 ? 's' : ''} describe ${FP_LABEL[t]}.`
        : `No clear ${FP_LABEL[t]} found; assumed 1. Please check.`,
      hits[0],
    );
  }

  const gscHits = GSC_KEYWORDS.filter(([re]) => re.test(requirements));
  const sumFi = Math.min(70, 30 + gscHits.length * 4);
  const firstGsc = gscHits.length ? lines.find((l) => gscHits[0][0].test(l)) : undefined;

  const embedded = /\b(embedded|firmware|sensor|hardware|real[- ]time control|flight|device driver)\b/i;
  const semi = /\b(integrat\w*|distributed|marketplace|payment|multiple systems|legacy)\b/i;
  const modeEvidence = lines.find((l) => embedded.test(l)) ?? lines.find((l) => semi.test(l));
  const mode: CocomoMode = embedded.test(requirements) ? 'embedded' : semi.test(requirements) ? 'semidetached' : 'organic';

  const langMatch = requirements.match(/\b(Java|C\+\+|C#|Python|SQL|Smalltalk|Ada|COBOL|Visual Basic|C)\b/);
  const language = langMatch
    ? { 'C#': 'OO languages', Python: 'OO languages' }[langMatch[1]] ?? (langMatch[1] === 'COBOL' ? 'COBOL/Fortran' : langMatch[1])
    : mode === 'embedded'
      ? 'C'
      : 'Java';

  const critical = /\b(safety|medical|patient|payment|financial|flight|life)\b/i;
  const critEvidence = lines.find((l) => critical.test(l));
  const drivers: Record<string, Suggestion<Rating>> = {
    RELY: critEvidence
      ? suggest<Rating>(mode === 'embedded' ? 'VH' : 'H', 'Failures would harm people or money, so reliability matters.', critEvidence)
      : suggest<Rating>('N', 'No safety- or money-critical wording found.'),
    CPLX: suggest<Rating>(
      mode === 'embedded' ? 'VH' : mode === 'semidetached' ? 'H' : 'N',
      `Complexity follows the project type (${mode}).`,
      modeEvidence,
    ),
    ACAP: suggest<Rating>('N', 'Team capability unknown; nominal until the team says otherwise.'),
    PCAP: suggest<Rating>('N', 'Team capability unknown; nominal until the team says otherwise.'),
    TOOL: suggest<Rating>('H', 'Modern IDEs, CI and frameworks are assumed.'),
  };

  const dl = requirements.match(/(\d+(?:\.\d+)?)\s*months?/i);
  const dlEvidence = dl ? lines.find((l) => l.includes(dl[0])) : undefined;

  const questions: string[] = [];
  if (!langMatch) questions.push(`Which programming language will you use? (assumed ${language})`);
  if (!dl) questions.push('When does the client need the system? (assumed 6 months)');
  if (FP_TYPES.some((t) => !lines.some((l) => FP_KEYWORDS[t].test(l))))
    questions.push('Some function types were not found in the text. Are there reports or external systems not yet written down?');
  questions.push('How experienced is the team with this kind of system?');

  return {
    counts,
    sumFi: suggest(
      sumFi,
      gscHits.length ? `Base 30, plus 4 for each of: ${gscHits.map((g) => g[1]).join(', ')}.` : 'Base value 30; no special system characteristics found.',
      firstGsc,
    ),
    mode: suggest(mode, mode === 'organic' ? 'Small in-house style system with familiar requirements.' : `Wording points to a ${mode} project.`, modeEvidence),
    language: suggest(language, langMatch ? `The requirements name ${langMatch[1]}.` : `Not stated; ${language} is a common choice for this type.`, langMatch ? lines.find((l) => l.includes(langMatch[1])) : undefined),
    drivers,
    rate: suggest(DEFAULT_LABOUR_RATE, 'Default labour rate per person-month.'),
    deadline: suggest(dl ? Number(dl[1]) : 6, dl ? 'Deadline stated in the requirements.' : 'No deadline stated; assumed 6 months.', dlEvidence),
    clarifyingQuestions: questions,
  };
}

export const PERSONAS: DelphiPersona[] = [
  { name: 'Ava', role: 'Cautious architect', bias: 0.25 },
  { name: 'Ben', role: 'Optimistic developer', bias: -0.2 },
  { name: 'Chen', role: 'Test lead', bias: 0.1 },
  { name: 'Dana', role: 'Project manager', bias: 0 },
];

const DELPHI_TASKS: [string, number][] = [
  ['Requirements and analysis', 0.1],
  ['Design', 0.3],
  ['Coding', 0.2],
  ['Testing', 0.3],
  ['Deployment', 0.1],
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
      return `The bar is the plan: ${n('plan')} months split into five phases. The marker shows today (month ${n('elapsed')}). The dark strip is the work actually done, worth ${n('done')} planned months. ${ctx.status}. If the current pace holds, the project finishes around month ${n('forecast')}, against a deadline of month ${n('deadline')}.`;
    case 'scurve':
      return `Each point is one of 2,000 simulated outcomes. Half of them cost less than $${n('p50', 0)} (P50). Eighty percent cost less than $${n('p80', 0)} (P80), so budgeting at P80 leaves room for the risks that may happen.`;
    case 'methods':
      return `Five methods estimate the same project. Their average, ${n('final')} person-months, is the final estimate. The lowest is ${n('agreement', 2)} of the highest; closer to 1 means the methods agree.`;
    case 'compression':
      return `Squeezing the schedule costs effort fast: effort grows with the fourth power of the compression. Below 75% of the nominal ${n('nominal')} months, the schedule is considered impossible. At ${n('deadline')} months the plan is "${ctx.feasibility}".`;
    case 'drivers':
      return `These are the cost drivers that could swing the cost the most, from their best to their worst rating. The widest bar, ${ctx.top}, deserves the most attention.`;
    case 'gantt':
      return `Tasks in blue are on the critical path: any delay there delays the whole project (${n('duration')} months). Grey tasks have slack. The chance of finishing by the deadline is ${n('probability', 0)}%.`;
    case 'team':
      return `With ${n('n', 0)} people there are ${n('channels', 0)} communication channels. Channels grow roughly with the square of the team size, which is why adding people late can slow a project down.`;
    case 'availability':
      return `Components in a chain multiply their availabilities, so the weakest link dominates. Adding a redundant copy of a tier removes most of its downtime. Total availability is ${n('total', 4)}%, about ${n('downtime')} minutes of downtime per month.`;
    case 'capacity':
      return `Response time stays flat until utilization gets high, then rises steeply (the "hockey stick"). At ${n('rho', 0)}% utilization the response time is ${n('r', 3)} s. Keeping servers around the target utilization needs ${n('servers', 0)} servers.`;
    case 'cashflow':
      return `The line is the cumulative cash flow. It starts negative (the development cost) and crosses zero at break-even, around year ${n('payback')}. NPV is $${n('npv', 0)} at a ${n('rate', 0)}% discount rate.`;
    case 'decision':
      return `Each option's expected cost weighs every outcome by its probability. ${ctx.best} has the lowest expected cost.`;
    case 'risks':
      return `Risk exposure is probability times cost. The total exposure, $${n('total', 0)}, is a reasonable contingency reserve. Tackle the top row first.`;
    case 'burnup':
      return `The grey line is all issues opened so far, the blue line the ones closed. ${n('closed', 0)} of ${n('total', 0)} are closed. Re-playing past weeks' pace 2,000 times gives a 50% chance of finishing the rest by ${ctx.p50} and an 85% chance by ${ctx.p85}. If the grey line keeps rising, scope is growing.`;
    case 'growth':
      return `The dashed line is how the estimate expected the code to grow: little during requirements and design, most during coding and testing. The repository has about ${n('actual', 0)} lines now, against ${n('planned', 0)} planned for this point and ${n('estimated', 0)} in total.`;
    case 'weekly':
      return `${n('commits', 0)} commits and ${n('prs', 0)} merged pull requests so far, with up to ${n('peak', 0)} people active in a week. Active contributors per week drive the approximate actual cost.`;
    case 'reality':
      return String(ctx.verdict ?? '');
    default:
      return 'This chart is calculated by the engine from your inputs. Change an input and it updates.';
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
