import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { monthsIn, plainArabic, withDigits } from '../../src/ai/arabic';
import { unsupportedFigures } from '../../src/ai/figures';
import { answerLocally, parseWhatIf } from '../../src/ai/localAssistant';
import { mockSuggestSizing, suggestRisks } from '../../src/ai/mockProvider';
import { SAMPLE_PROJECTS } from '../../src/data/sampleProjects';
import { computeProject } from '../../src/engine';
import { setLang, stripMarks } from '../../src/i18n';

const p = SAMPLE_PROJECTS.find((x) => x.id === 'ticketing-portal')!;
const team = Math.round(computeProject(p).team);
afterEach(() => setLang('en'));

describe('reading Arabic', () => {
  it('ignores spelling variants and vowel marks, and reads every kind of number', () => {
    expect(plainArabic('المُتطلَّبات أُنشئت ٢٥٪')).toBe('المتطلبات انشئت 25%');
    expect(withDigits('ثمانية أشهر')).toBe('8 اشهر');
    expect(monthsIn('نريده خلال شهرين')?.months).toBe(2);
    expect(monthsIn('نريده خلال ٥ أشهر')?.months).toBe(5);
    expect(monthsIn('مدة 12 شهرًا')?.months).toBe(12);
    expect(monthsIn('We need it in 7 months')?.months).toBe(7);
    expect(monthsIn('قريبًا')).toBeNull();
  });
  it('sizes the Arabic sample much like the English one', () => {
    const read = (f: string) => mockSuggestSizing(readFileSync(new URL(`../../docs/${f}`, import.meta.url), 'utf8'));
    const en = read('sample-requirements.md');
    const ar = read('sample-requirements.ar.md');
    for (const t of ['EI', 'EO', 'EQ', 'ILF', 'EIF'] as const) expect(Math.abs(ar.counts[t].value - en.counts[t].value), t).toBeLessThanOrEqual(2);
    expect(ar.deadline.value).toBe(6);
    expect(ar.mode.value).toBe(en.mode.value);
    expect(ar.drivers.RELY.value).toBe(en.drivers.RELY.value);
  });
  it('recognises the kind of system and the language', () => {
    expect(mockSuggestSizing('برنامج مدمج لطائرة يقرأ المستشعرات').mode.value).toBe('embedded');
    expect(mockSuggestSizing('نريد بناءه بلغة بايثون').language.value).toBe('OO languages');
  });
  it('names risks in the language of the app and skips recorded ones', () => {
    setLang('ar');
    const ideas = suggestRisks('يدفع الأعضاء بالبطاقة');
    expect(ideas[0].value.name).toMatch(/مزود الدفع/);
    expect(suggestRisks('يدفع الأعضاء بالبطاقة', ideas.map((i) => i.value.name))).toEqual([]);
    expect(suggestRisks('', ['Requirements change after design starts'])).toHaveLength(1);
  });
});

describe('Arabic questions without a model', () => {
  it.each([
    ['ماذا لو زاد الموعد النهائي شهرين؟', { deadline: p.deadline + 2 }],
    ['هل نقصّر الموعد النهائي شهرين؟', { deadline: p.deadline - 2 }],
    ['ماذا لو كان الموعد النهائي 8 أشهر؟', { deadline: 8 }],
    ['ماذا لو كان الموعد ثمانية أشهر؟', { deadline: 8 }],
    ['ماذا لو قللنا النطاق بنسبة 20%؟', { scopePercent: -20 }],
    ['ماذا لو زدنا الميزات ١٥٪؟', { scopePercent: 15 }],
    ['ماذا لو أضفنا شخصين؟', { teamSize: team + 2 }],
    ['ماذا لو كان الفريق 6 مطورين؟', { teamSize: 6 }],
    ['ماذا لو استخدمنا بايثون؟', { language: 'OO languages' }],
    ['ماذا لو كان الفريق متمرسًا؟', { drivers: [{ id: 'ACAP', rating: 'H' }, { id: 'PCAP', rating: 'H' }] }],
    ['ما أكبر المخاطر؟', {}],
  ])('%s', (q, patch) => {
    expect(parseWhatIf(q, p)).toEqual(patch);
  });
  it('answers the questions the app offers, in Arabic', () => {
    setLang('ar');
    const answer = (q: string) => stripMarks(answerLocally(q, p).text);
    expect(answer('اكتب تحديثًا للحالة')).toMatch(/^تحديث الحالة/);
    expect(answer('أي خطر نعالجه أولًا؟')).toMatch(/^ابدأ بـ/);
    expect(answer('كم الميزانية؟')).toMatch(/^ميزانية P50/);
    expect(answer('هل سننتهي في الموعد؟')).toMatch(/^الحالة/);
    expect(answer('ما حجم الفريق؟')).toMatch(/^تحتاج الخطة/);
    expect(answer('لماذا تختلف الطرق؟')).toMatch(/^يُؤخذ متوسط/);
    expect(answer('ماذا لو زاد الموعد النهائي شهرين؟')).toMatch(/موعد 5\.0 أشهر/);
  });
});

describe('figures in Arabic text', () => {
  it('are checked against the facts', () => {
    const facts = 'Budget: P50 $229,400, P80 $1,310,000; deadline: 8 months';
    expect(unsupportedFigures('التكلفة الأرجح 229 ألف دولار، وقد تبلغ 1.31 مليون خلال ٨ أشهر.', facts)).toEqual([]);
    expect(unsupportedFigures('التكلفة 300 ألف دولار', facts)).toEqual(['300 الف']);
  });
});
