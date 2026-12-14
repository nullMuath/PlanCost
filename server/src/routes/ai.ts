import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { computeProject, type ProjectInput } from '../../../src/engine/index.ts';
import { projectFacts } from '../../../src/ai/facts.ts';
import { unsupportedFigures } from '../../../src/ai/figures.ts';
import { DRAFT_SCHEMA, MAX_REQUIREMENTS_CHARS, RISKS_SCHEMA, SIZING_SCHEMA, SUMMARY_SCHEMA, normalizeDraft, normalizeRisks, normalizeSizing } from '../../../src/ai/sizingSchema.ts';
import { cleanPatch, findWorkable, ignoredParts, patchToInputs, runWhatIf } from '../../../src/ai/whatIf.ts';
import { waysOut } from '../../../src/report/report.ts';
import { TABS } from '../../../src/pages/project/tabs.ts';
import { UserError } from '../ai/errors.ts';
import { CHAT_PROMPT, DRAFT_PROMPT, KINDS, RISKS_PROMPT, SIZING_PROMPT, SUMMARY_PROMPT, TOOLS, inLanguage } from '../ai/prompts.ts';
import { provider, type Provider } from '../ai/provider.ts';
import { rateLimit, sameOriginOnly } from '../security.ts';

/**
 * AI routes. The key stays on the server. The model proposes inputs and explains
 * results; every number comes from the calculation engine, which also runs here.
 */
export const aiName = () => provider()?.name ?? null;

/** A message people can act on. Details go to the server log, never the key. */
function explainError(e: unknown): { status: number; message: string } {
  if (e instanceof UserError) return { status: e.status, message: e.message };
  console.error('[ai]', e instanceof Error ? e.message : 'unknown error');
  return { status: 502, message: 'The AI answer could not be used.' };
}

/** Accept a project only if the engine can calculate it. */
function readProject(raw: unknown): ProjectInput {
  try {
    const p = raw as ProjectInput;
    if (Number.isFinite(computeProject(p).simulation.p50)) return p;
  } catch {
    /* reported below */
  }
  throw new UserError(400, 'The project could not be read.');
}

function readText(raw: unknown): string {
  if (typeof raw !== 'string' || raw.trim().length < 10) throw new UserError(400, 'Write at least a sentence first.');
  if (raw.length > MAX_REQUIREMENTS_CHARS) throw new UserError(413, `The text is longer than ${MAX_REQUIREMENTS_CHARS.toLocaleString('en-US')} characters. Split it into parts.`);
  return raw;
}

/** Cancel the upstream request when the browser goes away. */
function abortOnClose(res: Response): AbortSignal {
  const c = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) c.abort();
  });
  return c.signal;
}

interface ChatBody {
  /** The language of the app: 'ar' for Arabic. */
  lang?: unknown;
  project?: unknown;
  turns?: { role: string; text: string }[];
  role?: unknown;
  /** Where the person is in the app. */
  page?: unknown;
  /** Progress is read from GitHub, so it cannot be edited. */
  tracked?: unknown;
  /** Changes shown earlier in this conversation. */
  shown?: { patch?: unknown; applied?: unknown }[];
}

/** Everything the assistant knows, added to its instructions. */
function chatContext(body: ChatBody, project: ProjectInput): string {
  const requirements = (project as { requirements?: unknown }).requirements;
  const shown = (Array.isArray(body.shown) ? body.shown : []).slice(-6).map((s) => `${JSON.stringify(s?.patch ?? {}).slice(0, 1500)} (${s?.applied ? 'applied' : 'not applied'})`);
  return [
    typeof body.role === 'string' && body.role && `The person asking works as: ${body.role.slice(0, 60)}`,
    typeof body.page === 'string' && body.page && `They are looking at: ${body.page.slice(0, 80)}`,
    body.tracked === true && 'Progress is read from a connected GitHub repository, so it cannot be changed here.',
    shown.length > 0 && `Changes already shown in this conversation, oldest first. "Apply that" means the latest one that is not applied:\n${shown.join('\n')}`,
    `<project_facts>\n${projectFacts(project)}\n</project_facts>`,
    typeof requirements === 'string' && requirements.trim() && `<requirements>\n${requirements.slice(0, 20_000)}\n</requirements>`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function aiRouter(): Router {
  const router = Router();
  router.use(sameOriginOnly);
  router.use(express.json({ limit: '256kb' }));

  router.get('/status', (_req: Request, res: Response) => {
    const p = provider();
    res.json({ ok: true, available: Boolean(p), name: p?.name, company: p?.company });
  });

  router.use((_req, res, next) => {
    if (provider()) next();
    else res.status(503).json({ message: 'AI features are not enabled on this server.' });
  });

  router.use(rateLimit({ max: 20, windowMs: 60_000 }));

  /** A route that answers with one checked JSON value. */
  const json = (path: string, run: (body: Record<string, unknown>, ai: Provider, signal: AbortSignal) => Promise<object>) =>
    router.post(path, async (req: Request, res: Response) => {
      try {
        res.json(await run((req.body ?? {}) as Record<string, unknown>, provider()!, abortOnClose(res)));
      } catch (e) {
        if (res.destroyed) return;
        const { status, message } = explainError(e);
        res.status(status).json({ message });
      }
    });

  json('/draft', async (body, ai, signal) => {
    const { raw, trace } = await ai.structured(inLanguage(DRAFT_PROMPT, body.lang), DRAFT_SCHEMA, `<idea>\n${readText(body.idea)}\n</idea>`, signal);
    return { value: normalizeDraft(raw), trace };
  });

  json('/sizing', async (body, ai, signal) => {
    const requirements = readText(body.requirements);
    const { raw, trace } = await ai.structured(inLanguage(SIZING_PROMPT, body.lang), SIZING_SCHEMA, `<requirements>\n${requirements}\n</requirements>`, signal);
    return { value: normalizeSizing(raw, requirements), trace };
  });

  json('/risks', async (body, ai, signal) => {
    const project = readProject(body.project);
    const text = typeof body.text === 'string' ? body.text : project.description;
    if (text.length > MAX_REQUIREMENTS_CHARS) throw new UserError(413, 'The project text is too long.');
    const { raw, trace } = await ai.structured(inLanguage(RISKS_PROMPT, body.lang), RISKS_SCHEMA, `<project_facts>\n${projectFacts(project)}\n</project_facts>\n<project_text>\n${text}\n</project_text>`, signal);
    const known = new Set(project.risks.map((r) => r.name.toLowerCase()));
    return { value: normalizeRisks((raw as { risks?: unknown }).risks, text).filter((r) => !known.has(r.value.name.toLowerCase())), trace };
  });

  json('/summary', async (body, ai, signal) => {
    const project = readProject(body.project);
    const estimate = computeProject(project);
    const options = waysOut(project, estimate);
    const catchUp = estimate.timeline.status.kind === 'behind' ? ' These assume the late work catches up with the plan, which must be said.' : '';
    const facts = [projectFacts(project), options.length && `Options that would probably meet the deadline: ${options.join(' Or: ')}${catchUp}`].filter(Boolean).join('\n');
    const { raw, trace } = await ai.structured(inLanguage(SUMMARY_PROMPT, body.lang), SUMMARY_SCHEMA, `<project_facts>\n${facts}\n</project_facts>`, signal);
    const list = (raw as { paragraphs?: unknown } | null)?.paragraphs;
    const paragraphs = (Array.isArray(list) ? list : [])
      .filter((p): p is string => typeof p === 'string' && Boolean(p.trim()))
      .map((p) => p.trim().slice(0, 900))
      .slice(0, 4);
    if (paragraphs.length === 0) throw new UserError(502, 'The AI returned an empty summary. Try again.');
    return { value: { paragraphs, unsupported: unsupportedFigures(paragraphs.join('\n'), facts) }, trace };
  });

  // Streams one JSON event per line: text, whatif, open, trace or error.
  router.post('/chat', async (req: Request, res: Response) => {
    const send = (event: object) => res.write(`${JSON.stringify(event)}\n`);
    try {
      const body = (req.body ?? {}) as ChatBody;
      let project = readProject(body.project);
      const turns = (Array.isArray(body.turns) ? body.turns : [])
        .filter((t): t is { role: 'user' | 'assistant'; text: string } => (t?.role === 'user' || t?.role === 'assistant') && typeof t.text === 'string' && Boolean(t.text.trim()))
        .slice(-24);
      while (turns.length && turns[0].role !== 'user') turns.shift();
      if (turns.length === 0 || turns[turns.length - 1].role !== 'user') throw new UserError(400, 'Ask a question first.');
      if (turns.some((t) => t.text.length > 8000)) throw new UserError(413, 'The question is too long.');

      const signal = abortOnClose(res);
      res.setHeader('content-type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('cache-control', 'no-store');

      const engineCalls: { tool: string; input: unknown }[] = [];
      const runTool = (name: string, input: unknown): { ok: boolean; output: unknown } => {
        if (name === 'open_tab') {
          const tab = [...TABS, { id: 'report', label: 'the report' } as const].find((t) => t.id === (input as { tab?: unknown } | null)?.tab);
          if (!tab) return { ok: false, output: 'There is no such section.' };
          send({ type: 'open', tab: tab.id });
          return { ok: true, output: `Opened ${tab.label}.` };
        }
        const kind = KINDS[name];
        if (!kind) return { ok: false, output: 'There is no such tool.' };
        const before = project;
        const patch = cleanPatch(input, project);
        if (kind !== 'test') delete patch.teamSize;
        if (body.tracked === true) delete patch.progress;
        const result = runWhatIf(project, patch);
        if (!result) return { ok: false, output: 'No usable change was given. Give at least one valid value that differs from the project now, and use the exact names of recorded risks.' };
        engineCalls.push({ tool: name, input: result.patch });
        send({ type: 'whatif', kind, result });
        // Later calls in the same answer must see the saved change.
        if (kind === 'make') project = { ...project, ...patchToInputs(project, result.patch) };
        const ignored = ignoredParts(input, result.patch);
        const timing = kind === 'test' && (patch.deadline !== undefined || patch.scopePercent !== undefined);
        return {
          ok: true,
          output: {
            [kind === 'make' ? 'saved' : kind === 'suggest' ? 'offered' : 'tested']: result.changes.map((c) => c.text),
            ...(ignored.length ? { ignored } : {}),
            before: result.before,
            after: result.after,
            team: result.team,
            workable: (timing && findWorkable(before, result.patch)) || undefined,
          },
        };
      };
      const trace = await provider()!.chat({ system: `${inLanguage(CHAT_PROMPT, body.lang)}\n\n${chatContext(body, project)}`, turns, tools: TOOLS, runTool, onText: (text) => send({ type: 'text', text }), signal });
      send({ type: 'trace', trace: { ...trace, engineCalls } });
      res.end();
    } catch (e) {
      if (res.destroyed) return;
      const { status, message } = explainError(e);
      if (res.headersSent) {
        send({ type: 'error', message });
        res.end();
      } else {
        res.status(status).json({ message });
      }
    }
  });

  // Bad or oversized JSON: answer plainly instead of with a stack trace.
  router.use((err: { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    const tooLarge = err.status === 413;
    res.status(tooLarge ? 413 : 400).json({ message: tooLarge ? 'The request is too large.' : 'The request could not be read.' });
  });

  return router;
}
