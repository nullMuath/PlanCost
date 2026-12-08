import { describe, expect, it } from 'vitest';
import { defectsForDre, dre } from '../../../src/engine';

describe('DRE', () => {
  it('perfect removal and inverse', () => {
    expect(dre(10, 0).value).toBe(1);
    expect(defectsForDre(100, 1).value).toBe(0);
    expect(() => dre(0, 0)).toThrow();
  });
});
