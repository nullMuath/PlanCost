import { fmt, requireNonNegative, step, traced, type Traced } from '../formulaTrace';

export interface LlmCostInput {
  requestsPerDay: number;
  inputTokens: number;
  outputTokens: number;
  /** Price per million tokens. */
  inputPrice: number;
  outputPrice: number;
  daysPerMonth?: number;
}

/** Monthly cost of a language-model feature: requests × tokens × price per million. */
export function llmMonthlyCost(i: LlmCostInput): Traced<{ perRequest: number; perMonth: number }> {
  const days = i.daysPerMonth ?? 30;
  for (const [k, v] of Object.entries({ ...i, daysPerMonth: days })) requireNonNegative(k, v);
  const perRequest = (i.inputTokens * i.inputPrice + i.outputTokens * i.outputPrice) / 1e6;
  const perMonth = perRequest * i.requestsPerDay * days;
  return traced({ perRequest, perMonth }, [
    step(
      'Cost per request',
      'c = (T_in × P_in + T_out × P_out) / 1,000,000',
      `(${fmt(i.inputTokens, 0)} × ${fmt(i.inputPrice)} + ${fmt(i.outputTokens, 0)} × ${fmt(i.outputPrice)}) / 1,000,000`,
      perRequest,
      '$',
    ),
    step('Cost per month', 'C = c × requests per day × days', `${fmt(perRequest, 5)} × ${fmt(i.requestsPerDay, 0)} × ${fmt(days, 0)}`, perMonth, '$'),
  ]);
}
