import Anthropic from '@anthropic-ai/sdk';
import type { AiTrace } from '../../../src/ai/trace.ts';
import { MAX_TOOL_ROUNDS, UserError, newTrace } from './errors.ts';
import type { Provider } from './provider.ts';

const DEFAULT_MODEL = 'claude-opus-5-5';
const apiKey = () => process.env.AI_API_KEY?.trim() || undefined;
/** Off unless asked for: a key in AI_API_KEY, or AI_USE_LOGIN=1 to use this machine's Anthropic sign-in. */
export const claudeConfigured = () => Boolean(apiKey()) || process.env.AI_USE_LOGIN === '1';

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  client ??= new Anthropic({ ...(apiKey() ? { apiKey: apiKey() } : {}), timeout: 120_000 });
  return client;
}

const common = () => ({
  model: process.env.AI_MODEL?.trim() || DEFAULT_MODEL,
  // If a safety check declines a request, let the API retry it on the recommended model.
  betas: ['server-side-fallback-2026-07-01' as const],
  fallbacks: 'default' as const,
});

function record(trace: AiTrace, message: Anthropic.Beta.BetaMessage) {
  trace.model = message.model;
  trace.inputTokens += message.usage.input_tokens;
  trace.outputTokens += message.usage.output_tokens;
  trace.requests += 1;
}

/** After a mid-answer fallback, drop the declined model's thinking and tool calls before replaying the turn. */
export function replayable(content: Anthropic.Beta.BetaContentBlock[]): Anthropic.Beta.BetaContentBlock[] {
  const last = content.map((b) => b.type as string).lastIndexOf('fallback');
  return content.filter((b, i) => i >= last || b.type === 'text' || (b.type as string) === 'fallback');
}

/** Turn SDK errors into messages people can act on. */
async function friendly<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new UserError(502, 'The AI key on the server was rejected.');
    if (e instanceof Anthropic.RateLimitError) throw new UserError(429, 'Claude is busy right now. Try again in a minute.');
    if (e instanceof Anthropic.APIConnectionError) throw new UserError(502, 'The server could not reach Claude.');
    if (e instanceof Anthropic.APIError) {
      console.error(`[ai] API error ${e.status ?? ''} ${e.message}`);
      throw new UserError(502, 'Claude could not answer this request.');
    }
    throw e;
  }
}

export const claude: Provider = {
  name: 'Claude',
  company: 'Anthropic',

  structured: (system, schema, content, signal) =>
    friendly(async () => {
      const message = await anthropic().beta.messages.create(
        {
          ...common(),
          max_tokens: 16000,
          system,
          output_config: { effort: 'medium', format: { type: 'json_schema', schema: schema as { [k: string]: unknown } } },
          messages: [{ role: 'user', content }],
        },
        { signal },
      );
      if (message.stop_reason === 'refusal') throw new UserError(422, 'Claude declined to analyse this text.');
      if (message.stop_reason === 'max_tokens') throw new UserError(502, 'The text needs a longer analysis than allowed. Try a shorter version.');
      const text = message.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('');
      const trace = newTrace();
      record(trace, message);
      return { raw: JSON.parse(text), trace };
    }),

  chat: ({ system, turns, tools, runTool, onText, signal }) =>
    friendly(async () => {
      const trace = newTrace();
      const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((t) => ({ role: t.role, content: t.text }));
      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const stream = anthropic().beta.messages.stream(
          {
            ...common(),
            max_tokens: 16000,
            system,
            output_config: { effort: 'low' },
            tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters as Anthropic.Beta.BetaTool.InputSchema })),
            messages,
          },
          { signal },
        );
        stream.on('text', onText);
        const message = await stream.finalMessage();
        record(trace, message);
        if (message.stop_reason === 'refusal') throw new UserError(422, 'Claude declined to answer this question.');
        if (message.stop_reason !== 'tool_use') break;

        const content = replayable(message.content);
        const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
        for (const block of content) {
          if (block.type !== 'tool_use') continue;
          const { ok, output } = runTool(block.name, block.input);
          results.push({ type: 'tool_result', tool_use_id: block.id, ...(ok ? {} : { is_error: true }), content: typeof output === 'string' ? output : JSON.stringify(output) });
        }
        if (results.length === 0) break;
        messages.push({ role: 'assistant', content: content as Anthropic.Beta.BetaContentBlockParam[] }, { role: 'user', content: results });
      }
      return trace;
    }),
};
