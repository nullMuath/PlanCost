import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'rolldown/utils';
import { afterEach, describe, expect, it } from 'vitest';
import { AR } from '../../src/i18n/ar';
import { getLang, ltr, mark, say, setLang, stripMarks, textDir, tr } from '../../src/i18n';
import { inLanguage } from '../../src/i18n/samples';
import { SAMPLE_PROJECTS } from '../../src/data/sampleProjects';
import { COST_DRIVERS, COCOMO_MODE_LABELS, FP_TYPE_NAMES, PHASE_LABELS, RATING_LABELS, computeProject, runValidation } from '../../src/engine';

afterEach(() => setLang('en'));

/** Every text passed to say(), sayx() or mark() in the source. */
function usedTexts(): Map<string, string> {
  const found = new Map<string, string>();
  const root = join(import.meta.dirname, '../../src');
  for (const name of readdirSync(root, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(name)) continue;
    const { program } = parseSync(name, readFileSync(join(root, name), 'utf8'));
    const walk = (n: unknown): void => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      const node = n as Record<string, any>;
      if (node.type === 'CallExpression' && ['say', 'sayx', 'mark'].includes(node.callee.name)) {
        const first = node.arguments[0];
        if (first?.type === 'Literal' && typeof first.value === 'string') found.set(first.value, name);
        else if (first?.type === 'TemplateLiteral' && first.quasis.length === 1) found.set(first.quasis[0].value.cooked, name);
      }
      Object.values(node).forEach(walk);
    };
    walk(program.body);
  }
  return found;
}

const slots = (s: string) => [...new Set([...s.matchAll(/\{(\d+)/g)].map((m) => m[1]))].sort();
const ARABIC = /[ء-ي]/;

describe('Arabic dictionary', () => {
  it('has every text the app shows', () => {
    const texts = usedTexts();
    expect(texts.size).toBeGreaterThan(1000);
    expect([...texts].filter(([t]) => !Object.hasOwn(AR, t)).map(([t, file]) => `${file}: ${t}`)).toEqual([]);
  });
  it('keeps the same slots as the English', () => {
    expect(Object.entries(AR).filter(([en, ar]) => slots(en).join() !== slots(ar).join()).map(([en]) => en)).toEqual([]);
  });
  it('covers the words that come from the engine', () => {
    setLang('ar');
    const labels = [
      ...COST_DRIVERS.flatMap((d) => [d.name, d.group]),
      ...Object.values(COCOMO_MODE_LABELS),
      ...Object.values(FP_TYPE_NAMES),
      ...Object.values(PHASE_LABELS),
      ...Object.values(RATING_LABELS),
      ...runValidation().flatMap((c) => [c.area, ...(/[a-z]{4,}/.test(c.title) ? [c.title] : [])]),
      ...SAMPLE_PROJECTS.flatMap((p) => {
        const e = computeProject(p);
        const traces = [e.final, e.deadlineProbability, e.loc, e.fp];
        return [...e.cpm.tasks.map((t) => t.name), e.feasibility, e.timeline.status.label, ...traces.flatMap((t) => t.steps.map((s) => s.label))];
      }),
    ];
    expect([...new Set(labels)].filter((l) => /[a-z]{3,}/.test(l) && !ARABIC.test(tr(l)))).toEqual([]);
  });
});

describe('say and tr', () => {
  it('answers in English until the language changes', () => {
    expect(getLang()).toBe('en');
    expect(say('{0} months late', 3)).toBe('3 months late');
    expect(tr('Draft')).toBe('Draft');
    expect(ltr('$5k')).toBe('$5k');
  });
  it('uses the right Arabic plural', () => {
    setLang('ar');
    const late = (n: string | number) => stripMarks(say('{0} months late', n));
    expect(late(1)).toBe('متأخر شهر واحد');
    expect(late('2.0')).toBe('متأخر شهرين');
    expect(late(3)).toBe('متأخر 3 أشهر');
    expect(late('11')).toBe('متأخر 11 شهرًا');
    expect(late('3.4')).toBe('متأخر 3.4 شهر');
    expect(late('100')).toBe('متأخر 100 شهر');
  });
  it('translates finished English, with its values, and leaves names alone', () => {
    setLang('ar');
    expect(stripMarks(tr('3.2 months behind'))).toBe('متأخر 3.2 شهر');
    expect(stripMarks(tr('Status changed from Draft to Final'))).toBe('تغيرت الحالة من مسودة إلى نهائي');
    expect(stripMarks(tr('Ahead of the plan. Productivity is close to what the estimate assumed.'))).toBe('متقدم على الخطة. الإنتاجية قريبة مما افترضه التقدير.');
    expect(stripMarks(tr("GitHub's request limit is reached. It resets at 10:30 (in about 10 minutes). Without a server token GitHub allows 60 requests per hour."))).toMatch(/^بلغت حد الطلبات.*10 دقائق.*60 طلبًا/);
    expect(tr('Neighbourhood tool library')).toBe('Neighbourhood tool library');
  });
  it('reads the direction of a text from most of its words', () => {
    expect(textDir('FR-01: يحجز الأعضاء الكتب')).toBe('rtl');
    expect(textDir('Members borrow books, كتب')).toBe('ltr');
    expect(textDir('123')).toBeUndefined();
  });
  it('leaves marked text as it is, so it can be saved and compared', () => {
    setLang('ar');
    expect(mark('Draft')).toBe('Draft');
  });
});

describe('sample projects', () => {
  it('follow the language both ways and keep what people wrote', () => {
    const p = { ...SAMPLE_PROJECTS.find((x) => x.id === 'ticketing-portal')!, description: 'My own words' };
    setLang('ar');
    const ar = inLanguage(p);
    expect(ar.name).toBe('بوابة تذاكر الفعاليات');
    expect(ar.description).toBe('My own words');
    expect(ar.risks.every((r) => ARABIC.test(r.name))).toBe(true);
    setLang('en');
    expect(inLanguage(ar)).toEqual(p);
    expect(inLanguage(p)).toBe(p);
  });
});
