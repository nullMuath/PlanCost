import type { AiTrace } from '../../../src/ai/trace.ts';

/** An error whose message is safe and useful to show. */
export class UserError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const MAX_TOOL_ROUNDS = 6;
export const newTrace = (): AiTrace => ({ model: '', inputTokens: 0, outputTokens: 0, requests: 0, engineCalls: [] });
