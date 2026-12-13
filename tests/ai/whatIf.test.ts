import { describe, expect, it } from 'vitest';
import { answerLocally, parseWhatIf } from '../../src/ai/localAssistant';
import { suggestRisks } from '../../src/ai/mockProvider';
import { checkedEvidence, normalizeRisks, normalizeSizing } from '../../src/ai/sizingSchema';
import { cleanPatch, findWorkable, ignoredParts, patchToInputs, runWhatIf } from '../../src/ai/whatIf';
import { SAMPLE_PROJECTS } from '../../src/data/sampleProjects';
import { computeProject } from '../../src/engine';

const p = SAMPLE_PROJECTS.find((x) => x.id === 'ticketing-portal')!;

describe('what-if', () => {
  it('reports exactly what the engine calculates', () => {
    const r = runWhatIf(p, { deadline: p.deadline + 6, rate: 9500 })!;
    const e = computeProject({ ...p, deadline: p.deadline + 6, rate: 9500 });
    expect(r.after.p50).toBe(e.simulation.p50);
    expect(r.after.deadlineChance).toBe(e.deadlineProbability.value.probability);
    expect(r.before.p50).toBe(computeProject(p).simulation.p50);
  });
  it('ignores unknown, absurd and malformed fields', () => {
    expect(cleanPatch({ deadline: -3, rate: 'free', language: 'Klingon', drivers: [{ id: 'X', rating: 'H' }, null], removeRisks: ['nope'], p50: 1 }, p)).toEqual({});
    expect(cleanPatch('text', p)).toEqual({});
    expect(runWhatIf(p, {})).toBeNull();
  });
  it('a smaller scope costs less', () => {
    const r = runWhatIf(p, { scopePercent: -20 })!;
    expect(r.after.effort).toBeLessThan(r.before.effort);
    expect(patchToInputs(p, { scopePercent: -20 }).counts!.EI).toBe(Math.round(p.counts.EI * 0.8));
  });
  it('testing a team size changes nothing that could be saved', () => {
    const r = runWhatIf(p, { teamSize: 8 })!;
    expect(r.applicable).toBe(false);
    expect(r.team!.channelsAfter).toBe(28);
  });
});

describe('changes the assistant can make', () => {
  const risk = p.risks[0];
  it('adds, edits and removes risks by name', () => {
    const r = runWhatIf(p, { addRisks: [{ name: 'Lead developer leaves', probability: 25, cost: 40000 }, { name: risk.name, probability: 0.5, cost: 1 }], updateRisks: [{ name: risk.name.toUpperCase(), probability: 0.9 }, { name: 'Unknown', cost: 5 }], removeRisks: [p.risks[1].name] })!;
    const { risks } = patchToInputs(p, r.patch);
    expect(risks!.map((x) => x.name)).toEqual([...p.risks.filter((_, i) => i !== 1).map((x) => x.name), 'Lead developer leaves']);
    expect(risks!.find((x) => x.name === risk.name)).toMatchObject({ id: risk.id, probability: 0.9, cost: risk.cost });
    expect(risks!.at(-1)!.probability).toBe(0.25);
    expect(r.changes.every((c) => c.tab === 'risks')).toBe(true);
  });
  it('changes part of progress, the business case and the counts, and keeps the rest', () => {
    const next = patchToInputs(p, cleanPatch({ progress: { percentDone: 40 }, economics: { discountPercent: 8 }, counts: { EI: 30 } }, p));
    expect(next.progress).toEqual({ ...p.progress, percentComplete: 0.4 });
    expect(next.economics).toEqual({ ...p.economics, discountRate: 0.08 });
    expect(next.counts).toEqual({ ...p.counts, EI: 30 });
  });
  it('uses the nearest rating a driver has and drops values that change nothing', () => {
    expect(cleanPatch({ drivers: [{ id: 'PCAP', rating: 'XH' }], deadline: p.deadline, name: p.name }, p)).toEqual({ drivers: [{ id: 'PCAP', rating: 'VH' }] });
  });
  it('says which parts of a request were ignored', () => {
    const raw = { deadline: 8, rate: -1, updateRisks: [{ name: risk.name, cost: 1 }, { name: 'Unknown', cost: 1 }] };
    expect(ignoredParts(raw, cleanPatch(raw, p))).toEqual(['rate', 'updateRisks: Unknown']);
  });
  it('finds the nearest plans that will probably meet the deadline', () => {
    const w = findWorkable(p, { deadline: 8 })!;
    const chance = (patch: object) => runWhatIf(p, patch)!.after.deadlineChance;
    expect(chance({ deadline: w.deadlineAtThisScope })).toBeGreaterThanOrEqual(0.5);
    expect(chance({ deadline: w.deadlineAtThisScope! - 0.5 })).toBeLessThan(0.5);
    expect(chance({ deadline: 8, scopePercent: w.scopePercentForThisDeadline })).toBeGreaterThanOrEqual(0.5);
    expect(findWorkable(p, { deadline: 24 })).toBeNull();
  });
});

describe('built-in assistant', () => {
  it('reads common what-if questions', () => {
    expect(parseWhatIf('What if the deadline is 2 months longer?', p).deadline).toBe(p.deadline + 2);
    expect(parseWhatIf('What if we cut scope by 20%?', p).scopePercent).toBe(-20);
  });
  it('always answers something', () => {
    for (const q of ['Write a status update', 'Which risk should we tackle first?', 'asdf']) expect(answerLocally(q, p).text.length).toBeGreaterThan(20);
  });
  it('does not suggest a risk that is already recorded in other words', () => {
    const names = suggestRisks(p.description, ['Requirements change during the peak season']).map((r) => r.value.name);
    expect(names.some((n) => /requirements change/i.test(n))).toBe(false);
  });
});

describe('checks on model output', () => {
  it('keeps a quote only when the text contains it', () => {
    expect(checkedEvidence('pay by  Card', 'They pay by card.')).toBe('pay by  Card');
    expect(checkedEvidence('pay by cheque', 'They pay by card.')).toBeUndefined();
  });
  it('clamps risks and drops unusable ones', () => {
    const r = normalizeRisks([{ name: 'A', probability: 7, cost: -5 }, { name: '', probability: 0.1, cost: 1 }, null], '');
    expect(r.map((x) => x.value)).toEqual([{ name: 'A', probability: 0.95, cost: 0 }]);
  });
  it('rejects an incomplete suggestion so the app can fall back', () => {
    expect(() => normalizeSizing({}, '')).toThrow();
    expect(() => normalizeSizing(null, '')).toThrow();
  });
  it('counts the listed things itself and keeps the titles written for the project', () => {
    const box = (value: unknown) => ({ label: ' How skilled is the rental team? ', value, reason: 'r', evidence: null });
    const list = (items: unknown) => ({ label: 'Listings and applications', items, value: 99, reason: 'r', evidence: 'Landlords post apartments' });
    const raw = (EI: unknown) => ({
      counts: { EI: list(EI), EO: list([]), EQ: list(['Search']), ILF: list(['Apartments']), EIF: list([]) },
      sumFi: box(40),
      mode: box('organic'),
      language: box('Java'),
      drivers: Object.fromEntries(['RELY', 'CPLX', 'ACAP', 'PCAP', 'TOOL'].map((id) => [id, box('N')])),
      deadline: box(6),
    });
    const s = normalizeSizing(raw(['Post an apartment', 'post an apartment', ' ', 4, 'Apply to rent']), 'Landlords post apartments.');
    expect(s.counts.EI).toMatchObject({ value: 2, items: ['Post an apartment', 'Apply to rent'], label: 'Listings and applications', evidence: 'Landlords post apartments' });
    expect(s.counts.EO.value).toBe(0);
    expect(s.drivers.PCAP.label).toBe('How skilled is the rental team?');
    expect(() => normalizeSizing(raw('many'), '')).toThrow('EI');
  });
});
