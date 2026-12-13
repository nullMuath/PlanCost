import { describe, expect, it } from 'vitest';
import { mockSuggestSizing } from '../../src/ai/mockProvider';
import { applySuggestion, draftToProject, emptyDraft, projectToDraft } from '../../src/data/draft';
import { GUEST } from '../../src/data/profiles';
import { addProject, duplicateProject, getProject, parseProjectFile, removeProject, updateProject } from '../../src/data/store';
import { computeProject } from '../../src/engine';

const text = 'Members register and book classes.\nThey pay by card.\nWe need it in 5 months.';
const make = (id: string) => draftToProject({ ...applySuggestion({ ...emptyDraft(GUEST), requirements: text }, mockSuggestSizing(text), GUEST), name: 'Booking' }, id)!;

describe('drafts', () => {
  it('turns requirements into a project the engine can calculate', () => {
    const p = make('d1');
    expect(p.deadline).toBe(5);
    expect(computeProject(p).simulation.p50).toBeGreaterThan(0);
  });
  it('editing without changes keeps the same inputs', () => {
    const p = make('d2');
    const again = draftToProject(projectToDraft(p), 'd2', p)!;
    expect(again.counts).toEqual(p.counts);
    expect(again.risks).toEqual(p.risks);
    expect(again.drivers).toEqual(p.drivers);
  });
});

describe('project store', () => {
  it('updates, deletes and undoes both', () => {
    addProject(make('s1'));
    const undoUpdate = updateProject('s1', { deadline: 9 });
    expect(getProject('s1')!.deadline).toBe(9);
    undoUpdate();
    expect(getProject('s1')!.deadline).toBe(5);
    const undoDelete = removeProject('s1');
    expect(getProject('s1')).toBeUndefined();
    undoDelete();
    expect(getProject('s1')!.name).toBe('Booking');
  });
  it('a copy is independent of the original', () => {
    addProject(make('s2'));
    const copy = duplicateProject('s2', 'me')!;
    updateProject(copy, { deadline: 20 });
    expect(getProject('s2')!.deadline).toBe(5);
    expect(getProject(copy)!.ownerId).toBe('me');
  });
  it('reads back a downloaded file and rejects anything else', () => {
    const p = parseProjectFile(JSON.stringify(make('s3')));
    expect(p.name).toBe('Booking');
    expect(() => parseProjectFile('not json')).toThrow();
    expect(() => parseProjectFile('{"name":"x"}')).toThrow();
  });

  it('keeps what was counted with the project, without the things switched off', () => {
    const value = mockSuggestSizing(text);
    value.counts.EI = { ...value.counts.EI, label: 'Bookings', items: ['Book a room', 'Cancel a booking'] };
    const d = { ...applySuggestion({ ...emptyDraft(GUEST), requirements: text }, value, GUEST), name: 'Booking', ai: { value, source: 'model' as const }, skipped: ['EI:Cancel a booking'] };
    const p = draftToProject(d, 'p1')!;
    expect(p.parts?.EI).toEqual({ label: 'Bookings', items: ['Book a room'] });
    expect(draftToProject(projectToDraft(p), 'p1', p)!.parts).toEqual(p.parts);
  });

  it('replaces suggested risks when measuring again, but keeps the ones a person changed', () => {
    const risk = (name: string) => ({ value: { name, probability: 0.3, cost: 1000 }, reason: '' });
    const sized = (...names: string[]) => ({ ...mockSuggestSizing(text), risks: names.map(risk) });
    const first = sized('Scope creep', 'Payment delays');
    const d = { ...applySuggestion(emptyDraft(GUEST), first, GUEST), ai: { value: first, source: 'model' as const } };
    d.risks = d.risks.map((r) => (r.name === 'Payment delays' ? { ...r, cost: 9000 } : r));
    expect(applySuggestion(d, sized('Scope grows'), GUEST).risks.map((r) => r.name)).toEqual(['Payment delays', 'Scope grows']);
  });
});
