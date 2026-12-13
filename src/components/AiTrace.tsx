import type { AiSource } from '../ai/client';
import type { AiTrace as Trace } from '../ai/trace';
import { num } from './format';

const TOOLS: Record<string, string> = {
  run_what_if: 'The model asked the calculation engine to test a change',
  suggest_changes: 'The model asked the engine to check a plan before offering it',
  make_changes: 'You gave an instruction, so the model asked the app to save a change',
};

/** Opens to show which model answered, what it asked the engine, and what it used. */
export function AiTrace({ source, trace, quotes }: { source: AiSource; trace?: Trace; quotes?: number }) {
  return (
    <details className="trace small">
      <summary>How this was made</summary>
      {source === 'builtin' ? (
        <p>Keyword rules in this browser produced it. No AI model was used and nothing was sent anywhere. The calculation engine worked out every figure.</p>
      ) : (
        <ol>
          <li>
            The server sent the text to <strong>{trace?.model || 'the AI model'}</strong>
            {trace && trace.requests > 1 && ` in ${trace.requests} requests`}.
          </li>
          {trace?.engineCalls.map((c, i) => (
            <li key={i}>
              {TOOLS[c.tool] ?? c.tool}: <code>{JSON.stringify(c.input)}</code>
            </li>
          ))}
          {quotes !== undefined && <li>{quotes} quotes were checked and found word for word in your text. Any other quote was dropped.</li>}
          <li>The calculation engine worked out the cost, effort and dates. The model does no calculations.</li>
          {trace && (
            <li className="num">
              Tokens: {num(trace.inputTokens, 0)} read, {num(trace.outputTokens, 0)} written.
            </li>
          )}
        </ol>
      )}
    </details>
  );
}
