import { describe, expect, it } from 'vitest';
import { matches, runValidation } from '../../src/engine/validation';

describe('validation cases (1% tolerance)', () => {
  const cases = runValidation();

  it('has all 17 reference cases', () => {
    expect(cases.map((c) => c.id)).toEqual(Array.from({ length: 17 }, (_, i) => i + 1));
  });

  for (const c of cases) {
    for (const check of c.checks) {
      it(`#${c.id} ${c.title}: ${check.label}`, () => {
        expect(matches(check), `expected ${check.expected}, got ${check.got}`).toBe(true);
      });
    }
  }
});
