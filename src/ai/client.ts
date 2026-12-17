/**
 * The app's single entry point to AI. Uses the model configured on the server
 * when the profile allows it, otherwise the built-in rules.
 */
import { useEffect, useState } from 'react';
import type { ProjectInput } from '../engine';
import { activeProfile, useProfiles } from '../data/profiles';
import { answerLocally } from './localAssistant';
import { mockProvider, suggestRisks as localRisks } from './mockProvider';
import type { ReportSummary, RequirementsDraft, RiskIdea, SizingSuggestion, Suggestion } from './types';
import type { AiTrace } from './trace';
import { describeChanges, patchToInputs, type ActionKind, type WhatIfPatch, type WhatIfResult } from './whatIf';
import type { TabId } from '../pages/project/tabs';
import { getLang, say, tr } from '../i18n';

export type AiSource = 'model' | 'builtin';

/** The model on the server, for example Gemini from Google. Null when no key is set. */
export interface AiModel {
  name: string;
  company: string;
}

let status: Promise<AiModel | null> | null = null;

/** Asked once per page load: does the server have a model configured? */
export function configuredModel(): Promise<AiModel | null> {
  status ??= fetch('/api/ai/status', { signal: AbortSignal.timeout(4000) })
    .then(async (r) => {
      const j = (await r.json()) as { available?: boolean; name?: string; company?: string };
      return r.ok && j.available ? { name: j.name ?? say('The AI model'), company: j.company ?? say('its provider') } : null;
    })
    .catch(() => null);
  return status;
}

const modelInUse = async () => (activeProfile().ai === 'auto' ? await configuredModel() : null);

/** Which assistant answers right now, and the model that could be used. */
export function useAiSource(): { source: AiSource; model: AiModel | null } {
  const { active } = useProfiles();
  const [model, setModel] = useState<AiModel | null>(null);
  useEffect(() => {
    let live = true;
    void configuredModel().then((m) => live && setModel(m));
    return () => {
      live = false;
    };
  }, []);
  return { source: model && active.ai === 'auto' ? 'model' : 'builtin', model };
}

/** The app never shows the long dash (U+2014); a model may still write one, so it becomes a comma. */
export function noLongDash<T>(value: T): T {
  if (typeof value === 'string') return value.replace(/\s*\u2014\s*/g, ', ') as T;
  if (Array.isArray(value)) return value.map(noLongDash) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, noLongDash(v)])) as T;
  return value;
}

/** Reads a JSON answer from the server with any long dash replaced. */
async function readJson<T>(res: Response): Promise<T> {
  return noLongDash((await res.json()) as T);
}

async function post(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const res = await fetch(`/api/ai/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...(body as object), lang: getLang() }), signal });
  if (!res.ok) {
    const message = await res
      .json()
      .then((j: { message?: string }) => j.message)
      .catch(() => undefined);
    throw new Error(message ? tr(message) : say('The AI service answered with an error ({0}).', res.status));
  }
  return res;
}

export interface Sourced<T> {
  value: T;
  source: AiSource;
  /** Set when the model was tried and failed, so the built-in rules answered. */
  note?: string;
  trace?: AiTrace;
}

async function withFallback<T>(remote: () => Promise<{ value: T; trace: AiTrace }>, local: () => Promise<T> | T): Promise<Sourced<T>> {
  if (!(await modelInUse())) return { value: await local(), source: 'builtin' };
  try {
    return { ...(await remote()), source: 'model' };
  } catch (e) {
    return { value: await local(), source: 'builtin', note: say('{0} These suggestions come from the built-in rules instead.', e instanceof Error ? e.message : say('The AI could not be reached.')) };
  }
}

export function suggestSizing(requirements: string): Promise<Sourced<SizingSuggestion>> {
  return withFallback(
    async () => readJson<{ value: SizingSuggestion; trace: AiTrace }>(await post('sizing', { requirements })),
    () => mockProvider.suggestSizing(requirements),
  );
}

/** Write requirements from a rough idea. Needs a model; there is no rule-based version. */
export async function draftRequirements(idea: string): Promise<{ value: RequirementsDraft; trace: AiTrace }> {
  return readJson<{ value: RequirementsDraft; trace: AiTrace }>(await post('draft', { idea }));
}

/** Write a report summary from the project's facts. Needs a model; the report has its own standard text. */
export async function writeSummary(project: ProjectInput): Promise<{ value: ReportSummary; trace: AiTrace }> {
  return readJson<{ value: ReportSummary; trace: AiTrace }>(await post('summary', { project }));
}

export function suggestRisks(project: ProjectInput & { requirements?: string }): Promise<Sourced<Suggestion<RiskIdea>[]>> {
  const text = [project.requirements || project.description, ...Object.values(project.evidence ?? {})].join('\n');
  return withFallback(
    async () => readJson<{ value: Suggestion<RiskIdea>[]; trace: AiTrace }>(await post('risks', { project, text })),
    () => localRisks(text, project.risks.map((r) => r.name)),
  );
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

/** What the assistant should know besides the project's numbers. */
export interface ChatContext {
  page?: string;
  /** Progress comes from GitHub. */
  tracked?: boolean;
  /** Changes already shown in this conversation. */
  shown?: { patch: WhatIfPatch; applied: boolean }[];
}

export type ChatEvent = { type: 'text'; text: string } | { type: 'whatif'; kind: ActionKind; result: WhatIfResult } | { type: 'open'; tab: TabId | 'report' } | { type: 'trace'; trace: AiTrace } | { type: 'source'; source: AiSource; note?: string };

/** Ask about a project. Text arrives in pieces; tested, suggested and saved changes arrive as engine output. */
export async function ask(project: ProjectInput, turns: ChatTurn[], context: ChatContext, onEvent: (e: ChatEvent) => void, signal?: AbortSignal): Promise<void> {
  const question = turns[turns.length - 1].text;
  const local = (note?: string) => {
    const a = answerLocally(question, project);
    onEvent({ type: 'source', source: 'builtin', note });
    if (a.whatIf) onEvent({ type: 'whatif', kind: 'suggest', result: a.whatIf });
    onEvent({ type: 'text', text: a.text });
  };
  if (!(await modelInUse())) return local();

  let received = false;
  let now = project;
  try {
    const res = await post('chat', { project, turns: turns.slice(-12), role: activeProfile().role, ...context }, signal);
    onEvent({ type: 'source', source: 'model' });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line) continue;
        const e = noLongDash(JSON.parse(line) as ChatEvent | { type: 'error'; message: string });
        if (e.type === 'error') throw new Error(tr(e.message));
        // The server words changes in English; here they are worded again in the person's language.
        if (e.type === 'whatif' && getLang() !== 'en') e.result.changes = describeChanges(now, e.result.patch);
        if (e.type === 'whatif' && e.kind === 'make') now = { ...now, ...patchToInputs(now, e.result.patch) };
        if (e.type !== 'trace') received = true;
        onEvent(e);
      }
    }
  } catch (e) {
    if (signal?.aborted) return;
    const message = e instanceof Error ? e.message : say('The AI could not be reached.');
    if (received) onEvent({ type: 'text', text: `\n\n${say('(The answer stopped early: {0})', message)}` });
    else local(say('{0} The built-in assistant answered instead.', message));
  }
}
