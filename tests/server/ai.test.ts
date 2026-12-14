import express from 'express';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { replayable } from '../../server/src/ai/claude';
import { aiRouter } from '../../server/src/routes/ai';
import { SAMPLE_PROJECTS } from '../../src/data/sampleProjects';
import { runWhatIf } from '../../src/ai/whatIf';

/** A stand-in for the model API, so the real SDK and routes run without a key or network. */
const requests: Record<string, any>[] = [];
let reply: (body: Record<string, any>) => { content: Record<string, any>[]; stop_reason: string };
const fake = createServer((req, res) => {
  let data = '';
  req.on('data', (c) => (data += c));
  req.on('end', () => {
    const body = JSON.parse(data);
    requests.push(body);
    const { content, stop_reason } = reply(body);
    const message = { id: 'm', type: 'message', role: 'assistant', model: 'test-model', content, stop_reason, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } };
    if (!body.stream) {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify(message));
    }
    res.setHeader('content-type', 'text/event-stream');
    const ev = (type: string, d: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    ev('message_start', { message: { ...message, content: [], stop_reason: null } });
    content.forEach((b, index) => {
      ev('content_block_start', { index, content_block: b.type === 'text' ? { type: 'text', text: '' } : { ...b, input: {} } });
      ev('content_block_delta', { index, delta: b.type === 'text' ? { type: 'text_delta', text: b.text } : { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } });
      ev('content_block_stop', { index });
    });
    ev('message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 5 } });
    ev('message_stop', {});
    res.end();
  });
});

let app: Server;
let url = '';
const listen = (s: Server) => new Promise<number>((ok) => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port)));
const post = (path: string, body: unknown) => fetch(`${url}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const NAMES = ['AI_API_KEY', 'ANTHROPIC_BASE_URL', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_BASE_URL'];
const env = Object.fromEntries(NAMES.map((n) => [n, process.env[n]]));

beforeAll(async () => {
  NAMES.forEach((n) => delete process.env[n]);
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${await listen(fake)}`;
  process.env.AI_API_KEY = 'test-key';
  app = createServer(express().use('/ai', aiRouter()));
  url = `http://127.0.0.1:${await listen(app)}/ai`;
});
afterAll(() => {
  fake.close();
  app.close();
  for (const n of NAMES) {
    if (env[n] === undefined) delete process.env[n];
    else process.env[n] = env[n];
  }
});

const project = SAMPLE_PROJECTS.find((x) => x.id === 'ticketing-portal')!;

describe('AI routes with Claude', () => {
  it('runs the what-if the model asks for in the engine and returns the result to the model', async () => {
    const input = { deadline: 12 };
    let round = 0;
    reply = () => (round++ === 0 ? { content: [{ type: 'tool_use', id: 't1', name: 'run_what_if', input }], stop_reason: 'tool_use' } : { content: [{ type: 'text', text: 'It fits.' }], stop_reason: 'end_turn' });
    requests.length = 0;
    const lines = (await (await post('chat', { project, turns: [{ role: 'user', text: 'Give us a year' }] })).text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(lines.map((l) => l.type)).toEqual(['whatif', 'text', 'trace']);
    expect(lines[0].result).toEqual(JSON.parse(JSON.stringify(runWhatIf(project, input))));
    expect(lines[2].trace).toEqual({ model: 'test-model', inputTokens: 20, outputTokens: 10, requests: 2, engineCalls: [{ tool: 'run_what_if', input }] });
    const returned = requests[1].messages.at(-1).content[0];
    expect(returned.type).toBe('tool_result');
    expect(JSON.parse(returned.content).after.p50).toBe(lines[0].result.after.p50);
  });
  it('suggests risks, dropping invented quotes and risks already recorded', async () => {
    const risk = (name: string, evidence: string | null) => ({ name, probability: 0.3, cost: 1000, reason: 'r', evidence });
    reply = () => ({ content: [{ type: 'text', text: JSON.stringify({ risks: [risk('New risk', 'never written'), risk(project.risks[0].name, null)] }) }], stop_reason: 'end_turn' });
    const body = await (await post('risks', { project })).json();
    expect(body.value).toHaveLength(1);
    expect(body.value[0].evidence).toBeUndefined();
    expect(body.trace.model).toBe('test-model');
  });
  it('answers unusable model output and refusals with a plain message', async () => {
    reply = () => ({ content: [{ type: 'text', text: '{}' }], stop_reason: 'end_turn' });
    expect((await post('sizing', { requirements: 'Members book classes.' })).status).toBe(502);
    reply = () => ({ content: [], stop_reason: 'refusal' });
    expect((await post('sizing', { requirements: 'Members book classes.' })).status).toBe(422);
  });
  it('rejects bad requests without a stack trace', async () => {
    const bad = await post('sizing', '{bad');
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ message: 'The request could not be read.' });
    expect((await post('chat', { project: {}, turns: [{ role: 'user', text: 'x' }] })).status).toBe(400);
  });
  it('drops the declined part of an answer before replaying it', () => {
    const kept = replayable([{ type: 'thinking' }, { type: 'text' }, { type: 'tool_use' }, { type: 'fallback' }, { type: 'tool_use' }] as never);
    expect(kept.map((b) => b.type)).toEqual(['text', 'fallback', 'tool_use']);
  });
});

describe('AI routes with Gemini', () => {
  const seen: { url: string; key: string | undefined; body: Record<string, any> }[] = [];
  /** One entry per request: the parts to answer with, or a status to fail with. */
  let script: (object[] | { status: number; retry?: string })[] = [];
  let gemini: Server;
  beforeEach(async () => {
    seen.length = 0;
    gemini = createServer((req, res) => {
      let data = '';
      req.on('data', (c) => (data += c));
      req.on('end', () => {
        seen.push({ url: req.url!, key: req.headers['x-goog-api-key'] as string | undefined, body: JSON.parse(data) });
        const step = script[seen.length - 1];
        if (!Array.isArray(step)) {
          res.statusCode = step.status;
          return res.end(JSON.stringify({ error: { message: 'Quota per minute', details: [{ retryDelay: step.retry }] } }));
        }
        const chunk = { candidates: [{ content: { parts: step }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4, thoughtsTokenCount: 1 }, modelVersion: 'gemini-test' };
        res.end(req.url!.includes('alt=sse') ? `data: ${JSON.stringify(chunk)}\r\n\r\n` : JSON.stringify(chunk));
      });
    });
    process.env.GEMINI_API_KEY = 'gemini-secret';
    process.env.GEMINI_MODEL = 'gemini-test';
    process.env.GEMINI_BASE_URL = `http://127.0.0.1:${await listen(gemini)}`;
  });
  afterEach(() => {
    gemini.close();
    for (const n of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_BASE_URL']) delete process.env[n];
  });
  const call = (name: string, args: object) => ({ functionCall: { id: name, name, args }, thoughtSignature: 'sig' });
  const chat = async (extra: object = {}) =>
    (await (await post('chat', { project, turns: [{ role: 'user', text: 'Do it' }], ...extra })).text())
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));

  it('is preferred when its key is set, and never sends the key to the browser or in a URL', async () => {
    const status = await (await fetch(`${url}/status`)).text();
    expect(JSON.parse(status)).toEqual({ ok: true, available: true, name: 'Gemini', company: 'Google' });
    script = [[{ text: 'Hello' }]];
    const lines = await chat();
    expect(seen[0].key).toBe('gemini-secret');
    expect(seen[0].url).toContain('/models/gemini-test:streamGenerateContent');
    expect(status + JSON.stringify(lines) + seen[0].url).not.toContain('gemini-secret');
  });
  it('saves what it was told to, and lets the next step see the saved project', async () => {
    script = [[call('make_changes', { deadline: 12 })], [call('make_changes', { deadline: 12 })], [{ text: 'Done.' }]];
    const lines = await chat();
    expect(lines.map((l) => [l.type, l.kind])).toEqual([['whatif', 'make'], ['text', undefined], ['trace', undefined]]);
    expect(lines.at(-1).trace).toEqual({ model: 'gemini-test', inputTokens: 30, outputTokens: 15, requests: 3, engineCalls: [{ tool: 'make_changes', input: { deadline: 12 } }] });
    const [model, result] = seen[1].body.contents.slice(-2);
    expect(model.parts[0].thoughtSignature).toBe('sig');
    expect(result.parts[0].functionResponse.response.result.saved).toEqual(['Deadline 3 to 12 months']);
    // The second identical order changes nothing any more, and the model is told so.
    expect(seen[2].body.contents.at(-1).parts[0].functionResponse.response.error).toContain('No usable change');
  });
  it('gives the model plans that work when a test misses the deadline, and reports ignored parts', async () => {
    script = [[call('run_what_if', { deadline: 6, mode: 'nonsense' })], [{ text: 'No.' }]];
    await chat();
    const result = seen[1].body.contents.at(-1).parts[0].functionResponse.response.result;
    expect(result.after.feasibility).toBe('Impossible');
    expect(result.ignored).toEqual(['mode']);
    expect(runWhatIf(project, { deadline: result.workable.deadlineAtThisScope })!.after.deadlineChance).toBeGreaterThanOrEqual(0.5);
  });
  it('opens a section, and leaves progress alone when GitHub supplies it', async () => {
    script = [[call('open_tab', { tab: 'risks' }), call('make_changes', { progress: { percentDone: 50 } })], [{ text: 'Here.' }]];
    const lines = await chat({ tracked: true });
    expect(lines.map((l) => l.type)).toEqual(['open', 'text', 'trace']);
    expect(lines[0].tab).toBe('risks');
  });
  it('asks for Arabic only when the app is in Arabic', async () => {
    const body = { project, turns: [{ role: 'user', text: 'مرحبا' }] };
    const instructions = async (path: string, extra: object) => {
      seen.length = 0;
      script = [[{ text: 'ok' }], [{ text: 'ok' }], [{ text: 'ok' }]];
      await (await post(path, { ...body, idea: 'A library where members borrow books', requirements: 'Members borrow books every day', ...extra })).text();
      return seen[0].body.systemInstruction.parts[0].text as string;
    };
    for (const path of ['chat', 'draft', 'sizing', 'risks', 'summary']) {
      expect(await instructions(path, { lang: 'ar' }), path).toContain('Modern Standard Arabic');
      expect(await instructions(path, {}), path).not.toContain('Modern Standard Arabic');
    }
  });
  it('drafts requirements and marks what it assumed', async () => {
    script = [[{ text: JSON.stringify({ name: 'Tools', requirements: [{ text: 'FR-01: Members can add a tool.', assumed: false }, { text: 'Members can search.', assumed: true }, { text: ' ' }], constraints: ['Needed in 5 months.'], questions: [] }) }]];
    const { value } = (await (await post('draft', { idea: 'Neighbours lend tools' })).json()) as { value: object };
    expect(value).toEqual({ name: 'Tools', requirements: [{ text: 'Members can add a tool.', assumed: false }, { text: 'Members can search.', assumed: true }], constraints: ['Needed in 5 months.'], questions: [] });
  });
  it('writes a report summary and points out figures that are not in the facts', async () => {
    script = [[{ text: JSON.stringify({ paragraphs: ['The deadline is month 3.', 'It will cost $987,654.', ' '] }) }]];
    const { value } = (await (await post('summary', { project })).json()) as { value: object };
    expect(value).toEqual({ paragraphs: ['The deadline is month 3.', 'It will cost $987,654.'], unsupported: ['$987,654'] });
    expect(JSON.stringify(seen[0].body)).toContain('Options that would probably meet the deadline');
  });
  it('says how long to wait when the limit per minute is reached', async () => {
    script = [{ status: 429, retry: '43s' }];
    const res = await post('draft', { idea: 'Neighbours lend tools' });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ message: 'Too many Gemini requests this minute. Try again in 43 seconds.' });
  });
});
