import { describe, expect, it } from 'vitest';
import { llmMonthlyCost } from '../../../src/engine';

describe('LLM running cost', () => {
  it('multiplies tokens by price per million, requests and days', () => {
    // 1500 × 4 + 400 × 20 = 14,000 per million = $0.014; × 1000 × 30 = $420
    const r = llmMonthlyCost({ requestsPerDay: 1000, inputTokens: 1500, outputTokens: 400, inputPrice: 4, outputPrice: 20 });
    expect(r.value.perRequest).toBeCloseTo(0.014, 6);
    expect(r.value.perMonth).toBeCloseTo(420, 6);
    expect(r.steps.length).toBeGreaterThan(0);
  });
  it('is zero without requests', () => {
    expect(llmMonthlyCost({ requestsPerDay: 0, inputTokens: 1, outputTokens: 1, inputPrice: 1, outputPrice: 1 }).value.perMonth).toBe(0);
  });
});
