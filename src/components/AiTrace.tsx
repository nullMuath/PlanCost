import type { AiSource } from '../ai/client';
import type { AiTrace as Trace } from '../ai/trace';
import { num } from './format';
import { mark, say, sayx, tr } from '../i18n';

const TOOLS: Record<string, string> = {
  run_what_if: mark('The model asked the calculation engine to test a change'),
  suggest_changes: mark('The model asked the engine to check a plan before offering it'),
  make_changes: mark('You gave an instruction, so the model asked the app to save a change'),
};

/** Opens to show which model answered, what it asked the engine, and what it used. */
export function AiTrace({ source, trace, quotes }: { source: AiSource; trace?: Trace; quotes?: number }) {
  return (
    <details className="trace small">
      <summary>{say('How this was made')}</summary>
      {source === 'builtin' ? (
        <p>{say('Keyword rules in this browser produced it. No AI model was used and nothing was sent anywhere. The calculation engine worked out every figure.')}</p>
      ) : (
        <ol>
          <li>{sayx('The server sent the text to {0}{1}.', <strong>{trace?.model || say('the AI model')}</strong>, trace && trace.requests > 1 && say(' in {0} requests', trace.requests))}</li>
          {trace?.engineCalls.map((c, i) => (
            <li key={i}>
              {TOOLS[c.tool] ? tr(TOOLS[c.tool]) : c.tool}: <code dir="ltr">{JSON.stringify(c.input)}</code>
            </li>
          ))}
          {quotes !== undefined && <li>{quotes === 1 ? say('1 quote was checked and found word for word in your text. Any other quote was dropped.') : say('{0} quotes were checked and found word for word in your text. Any other quote was dropped.', quotes)}</li>}
          <li>{say('The calculation engine worked out the cost, effort and dates. The model does no calculations.')}</li>
          {trace && (
            <li className="num">{say('Tokens: {0} read, {1} written.', num(trace.inputTokens, 0), num(trace.outputTokens, 0))}</li>
          )}
        </ol>
      )}
    </details>
  );
}
