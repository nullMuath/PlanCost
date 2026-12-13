/** Gemini through its REST API. The key travels only in a request header, never in a URL or a log. */
import type { AiTrace } from '../../../src/ai/trace.ts';
import { MAX_TOOL_ROUNDS, UserError, newTrace } from './errors.ts';
import type { Provider } from './provider.ts';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const key = () => process.env.GEMINI_API_KEY?.trim() || undefined;
const model = () => process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
const base = () => process.env.GEMINI_BASE_URL?.trim() || 'https://generativelanguage.googleapis.com';
export const geminiConfigured = () => Boolean(key());

interface Part {
  text?: string;
  thought?: boolean;
  functionCall?: { id?: string; name: string; args?: unknown };
  [other: string]: unknown;
}
interface Chunk {
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  modelVersion?: string;
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((ok) => {
    const done = () => {
      clearTimeout(timer);
      ok();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });

/** Send a request, retrying a busy answer twice. */
async function call(method: string, body: object, signal: AbortSignal): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${base()}/v1beta/models/${encodeURIComponent(model())}:${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key()! },
        body: JSON.stringify(body),
        signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
      });
    } catch (e) {
      if (signal.aborted) throw e;
      throw new UserError(502, 'The server could not reach Gemini.');
    }
    if (res.ok) return res;
    const error = await res
      .json()
      .then((j: { error?: { message?: string; details?: { retryDelay?: string }[] } }) => j.error)
      .catch(() => undefined);
    const detail = error?.message ?? '';
    // Wait out a short overload. The free tier's limit per minute takes longer, so that is reported.
    const seconds = Math.ceil(parseFloat(error?.details?.find((d) => d.retryDelay)?.retryDelay ?? '')) || 2 * (attempt + 1);
    if ((res.status === 429 || res.status === 503) && attempt < 2 && seconds <= 5) {
      await wait(seconds * 1000, signal);
      if (!signal.aborted) continue;
    }
    console.error(`[ai] Gemini error ${res.status} ${detail.slice(0, 300)}`);
    if (res.status === 401 || res.status === 403 || /api key/i.test(detail)) throw new UserError(502, 'The Gemini key on the server was rejected.');
    if (res.status === 404) throw new UserError(502, `Gemini has no model called ${model()}. Check GEMINI_MODEL.`);
    if (res.status === 429) throw new UserError(429, /per day/i.test(detail) ? 'The Gemini limit for today is used up.' : `Too many Gemini requests this minute. Try again in ${seconds} seconds.`);
    if (res.status === 503) throw new UserError(503, 'Gemini is busy right now. Try again in a minute.');
    throw new UserError(502, 'Gemini could not answer this request.');
  }
}

function record(trace: AiTrace, last: Chunk) {
  trace.model = last.modelVersion ?? model();
  trace.inputTokens += last.usageMetadata?.promptTokenCount ?? 0;
  trace.outputTokens += (last.usageMetadata?.candidatesTokenCount ?? 0) + (last.usageMetadata?.thoughtsTokenCount ?? 0);
  trace.requests += 1;
}

const STOPPED = new Set(['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII']);
function checkFinish(chunk: Chunk, action: string) {
  const reason = chunk.candidates?.[0]?.finishReason;
  if (chunk.promptFeedback?.blockReason || (reason && STOPPED.has(reason))) throw new UserError(422, `Gemini declined to ${action}.`);
  if (reason === 'MAX_TOKENS') throw new UserError(502, 'The answer became too long. Try a shorter text or question.');
}

/** Server-sent events, one JSON object each. */
async function* events(res: Response): AsyncGenerator<Chunk> {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const bytes of res.body!) {
    buffer += decoder.decode(bytes as Uint8Array, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop()!;
    for (const line of lines) if (line.startsWith('data:')) yield JSON.parse(line.slice(5)) as Chunk;
  }
  if (buffer.startsWith('data:')) yield JSON.parse(buffer.slice(5)) as Chunk;
}

const thinkingConfig = { thinkingLevel: 'medium' };

export const gemini: Provider = {
  name: 'Gemini',
  company: 'Google',

  async structured(system, schema, content, signal) {
    const res = await call(
      'generateContent',
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: content }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: 16000, thinkingConfig },
      },
      signal,
    );
    const message = (await res.json()) as Chunk;
    checkFinish(message, 'analyse this text');
    const trace = newTrace();
    record(trace, message);
    const text = (message.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('');
    return { raw: JSON.parse(text), trace };
  },

  async chat({ system, turns, tools, runTool, onText, signal }) {
    const trace = newTrace();
    const functionDeclarations = tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters }));
    const contents: { role: string; parts: Part[] }[] = turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.text }] }));
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const lastRound = round === MAX_TOOL_ROUNDS - 1;
      const res = await call(
        'streamGenerateContent?alt=sse',
        {
          systemInstruction: { parts: [{ text: system }] },
          contents,
          tools: [{ functionDeclarations }],
          // The last round has to end in words.
          ...(lastRound ? { toolConfig: { functionCallingConfig: { mode: 'NONE' } } } : {}),
          generationConfig: { maxOutputTokens: 8000, thinkingConfig },
        },
        signal,
      );
      // Parts go back unchanged: they carry signatures the model needs to continue.
      const parts: Part[] = [];
      let last: Chunk = {};
      for await (const chunk of events(res)) {
        last = { ...chunk, usageMetadata: chunk.usageMetadata ?? last.usageMetadata };
        for (const p of chunk.candidates?.[0]?.content?.parts ?? []) {
          parts.push(p);
          if (p.text && !p.thought) onText(p.text);
        }
        checkFinish(chunk, 'answer this question');
      }
      record(trace, last);
      const calls = parts.filter((p) => p.functionCall);
      if (calls.length === 0) break;
      const results = calls.map(({ functionCall: c }) => {
        const { ok, output } = runTool(c!.name, c!.args ?? {});
        return { functionResponse: { ...(c!.id ? { id: c!.id } : {}), name: c!.name, response: ok ? { result: output } : { error: output } } };
      });
      contents.push({ role: 'model', parts }, { role: 'user', parts: results });
    }
    return trace;
  },
};
