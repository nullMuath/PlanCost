import { describe, expect, it } from 'vitest';
import { unsupportedFigures } from '../../src/ai/figures';
import { runWhatIf } from '../../src/ai/whatIf';
import { SAMPLE_PROJECTS } from '../../src/data/sampleProjects';
import { computeProject } from '../../src/engine';
import { parseHash } from '../../src/router';
import { deadlinesToCompare, health, milestones, moment, paginate, paragraphs, waysOut } from '../../src/report/report';

const sample = (id: string) => SAMPLE_PROJECTS.find((p) => p.id === id)!;
const words = (id: string) => health(sample(id), computeProject(sample(id))).map((h) => h.word);

describe('report', () => {
  it('opens with or without a project', () => {
    expect(parseHash('#/reports')).toEqual({ name: 'report' });
    expect(parseHash('#/project/abc/report')).toEqual({ name: 'report', id: 'abc' });
  });
  it('fills pages in order and starts a new one when a piece does not fit', () => {
    expect(paginate([50, 30, 30, 200, 10], [0, 10, 10, 10, 10], 100)).toEqual([[0, 1], [2], [3], [4]]);
    expect(paginate([50, 40], [0, 10], 100)).toEqual([[0, 1]]);
    expect(paginate([], [], 100)).toEqual([]);
  });
  it('rates the health of a project', () => {
    expect(words('clinic-appointments')).toEqual(['On time', 'On budget', 'Low', 'Solid']);
    expect(words('ticketing-portal')).toEqual(['Late', 'Over budget', 'Medium', 'Solid']);
    const idle = { ...sample('ticketing-portal'), risks: [], progress: { elapsed: 0, percentComplete: 0, actualCost: 0 } };
    expect(health(idle, computeProject(idle)).map((h) => h.word)).toEqual(['Too short', 'No spending yet', 'None recorded', 'Solid']);
  });
  it('offers only deadlines the engine agrees with', () => {
    const p = sample('ticketing-portal');
    expect(waysOut(p, computeProject(p))[0]).toContain('to month 12.0');
    expect(runWhatIf(p, { deadline: 12 })!.after.deadlineChance).toBeGreaterThanOrEqual(0.5);
    expect(deadlinesToCompare(p)).toEqual([11, 12, 13]);
    const fine = sample('clinic-appointments');
    expect(waysOut(fine, computeProject(fine))).toEqual([]);
    expect(deadlinesToCompare(fine)).toEqual([9, 11, 12]);
  });
  it('turns months into dates when the start is known', () => {
    expect(moment(3.42, '')).toBe('Month 3.4');
    expect(moment(0, '2026-06-15')).toBe('15 Jun 2026');
    expect(moment(Infinity, '2026-06-15')).toBe('Not known');
  });
  it('shares the work done between the phases', () => {
    const e = computeProject(sample('clinic-appointments'));
    const m = milestones(e);
    expect(m.reduce((s, x) => s + x.done * (x.end - x.start), 0)).toBeCloseTo(e.timeline.doneMonths);
    expect(m[0].done).toBe(1);
    expect(m.at(-1)!.done).toBe(0);
  });
  it('splits long text without losing any', () => {
    const text = `One.\n\n${'word '.repeat(500).trim()}\n${'x'.repeat(2000)}`;
    const parts = paragraphs(text);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(900);
    expect(parts.join('').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
  });
});

describe('figures in AI text', () => {
  const facts = 'Most likely cost $469,594. Finish month 15.0. Chance 63%.';
  it('accepts sensible rounding and catches invented figures', () => {
    expect(unsupportedFigures('About $470k, or $469,600, by month 15, with a 63% chance.', facts)).toEqual([]);
    expect(unsupportedFigures('It costs $512,000 and ends in month 9.', facts)).toEqual(['$512,000', '9']);
  });
});
