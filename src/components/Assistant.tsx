import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ask, useAiSource, type AiSource } from '../ai/client';
import type { ActionKind, Headline, WhatIfResult } from '../ai/whatIf';
import { computeProject } from '../engine';
import { applyChanges } from '../data/applyChanges';
import { useProjects } from '../data/store';
import { getTracking, withLiveProgress, useTrackingVersion } from '../github/tracking';
import { navigate, parseHash } from '../router';
import { TABS } from '../pages/project/tabs';
import { money, num, pct } from './format';
import { AiTrace } from './AiTrace';
import type { AiTrace as Trace } from '../ai/trace';
import { useSvgId } from './charts/useSvgId';
import { Icon } from './icons';
import { AiLabel } from './ui';
import { clearRevision, closeAssistant, setAssistantProject, showRevision, toast, useUi } from './uiState';
import { arrow, getLang, mark, say, textDir, tr } from '../i18n';

/** A tested, suggested or saved change shown in the conversation. */
interface Card {
  id: number;
  kind: ActionKind;
  result: WhatIfResult;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
  cards?: Card[];
  source?: AiSource;
  note?: string;
  trace?: Trace;
}

/** Conversations last until the page is reloaded, one per project. */
const history = new Map<string, Message[]>();

/** Undo functions of the cards that are saved in their project right now. */
const applied = new Map<number, () => void>();
let nextCard = 1;

const PROMPTS = {
  model: [mark('Should we shorten the deadline by 2 months?'), mark('What should we fix first?'), mark('Add a risk that a key person leaves'), mark('What if we cut scope by 20%?'), mark('Write a status update')],
  builtin: [mark('Write a status update'), mark('What if the deadline is 2 months longer?'), mark('What if we add 2 people?'), mark('What if we cut scope by 20%?'), mark('Which risk should we tackle first?')],
};

/** On a small screen the assistant covers the page, so it steps aside before showing something. */
const coversPage = () => window.matchMedia('(max-width: 860px)').matches;

/** Where the person is, in words the model can use. Always in English, like the rest of its instructions. */
function currentPage(): string {
  const route = parseHash(window.location.hash);
  if (route.name === 'project') return `${TABS.find((t) => t.id === route.tab)?.label ?? 'Overview'} section of a project`;
  return { landing: 'the home page', login: 'the sign-in page', projects: 'the list of projects', report: 'the report builder', edit: 'the form for editing an estimate', new: 'the form for a new estimate', tools: 'the standalone calculators', validation: 'the validation page', profile: 'their profile' }[route.name];
}

export function Assistant() {
  const { assistant } = useUi();
  const projects = useProjects();
  useTrackingVersion();
  const { source, model } = useAiSource();
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const project = projects.find((p) => p.id === assistant.projectId) ?? projects[0];
  const id = project?.id ?? '';
  const [messages, setMessages] = useState<Message[]>(() => history.get(id) ?? []);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const asked = useRef(0);

  useEffect(() => {
    setMessages(history.get(id) ?? []);
    setBusy(false);
    return () => abort.current?.abort();
  }, [id]);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('dialog[open]') && closeAssistant();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages]);

  const openTab = (tab: string) => navigate(`/project/${encodeURIComponent(id)}/${tab}`);

  /** Save a card's changes, then go to the section that shows them. */
  function apply(card: Card, byInstruction = false) {
    const undo = applyChanges(id, card.result.patch);
    if (!undo) return toast(say('There was nothing left to change.'));
    const revert = () => {
      undo();
      applied.delete(card.id);
      clearRevision();
      refresh();
      toast(say('Change undone'));
    };
    applied.set(card.id, revert);
    showRevision(id, card.result.changes, revert);
    refresh();
    if (byInstruction && coversPage()) return; // Let the person read the answer first.
    if (coversPage()) closeAssistant();
    openTab(card.result.changes[0].tab);
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy || !project) return;
    setInput('');
    const before = [...(history.get(id) ?? []), { role: 'user' as const, text: question }];
    let reply: Message = { role: 'assistant', text: '' };
    const controller = new AbortController();
    abort.current = controller;
    const show = () => {
      if (controller.signal.aborted) return;
      history.set(id, [...before, reply]);
      setMessages([...before, reply]);
    };
    show();
    setBusy(true);
    const live = withLiveProgress(project, computeProject(project));
    await ask(
      live,
      before.filter((m) => m.text).map((m) => ({ role: m.role, text: m.text })),
      {
        page: currentPage(),
        tracked: getTracking(id).source === 'github',
        shown: before.flatMap((m) => m.cards ?? []).map((c) => ({ patch: c.result.patch, applied: applied.has(c.id) })),
      },
      (e) => {
        if (e.type === 'text') reply = { ...reply, text: reply.text + e.text };
        if (e.type === 'whatif') {
          const card: Card = { id: nextCard++, kind: e.kind, result: e.result };
          reply = { ...reply, cards: [...(reply.cards ?? []), card], text: reply.text ? `${reply.text.trimEnd()}\n\n` : '' };
          if (e.kind === 'make' && !controller.signal.aborted) apply(card, true);
        }
        if (e.type === 'open' && !controller.signal.aborted) {
          if (coversPage()) closeAssistant();
          openTab(e.tab);
        }
        if (e.type === 'source') reply = { ...reply, source: e.source, note: e.note };
        if (e.type === 'trace') reply = { ...reply, trace: e.trace };
        show();
      },
      controller.signal,
    );
    if (controller.signal.aborted) {
      // Keep the question out of the way of the next one when it was cancelled before any answer.
      if (!reply.text) history.set(id, before.slice(0, -1));
      return;
    }
    if (!reply.text && !reply.cards) {
      reply = { ...reply, text: say('No answer came back. Try asking again.') };
      show();
    }
    setBusy(false);
  }

  // A question handed over from a chart or a button.
  const pending = assistant.question;
  useEffect(() => {
    if (!pending || pending.key === asked.current) return;
    asked.current = pending.key;
    void send(pending.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.key, id]);

  const last = messages[messages.length - 1];
  return (
    <aside className="assistant" aria-label={say('Assistant')}>
      <header>
        <div className="row spread" style={{ flexWrap: 'nowrap' }}>
          <h2>{say('Assistant')}</h2>
          <button className="btn btn-ghost btn-icon" aria-label={say('Close assistant')} onClick={closeAssistant}>
            <Icon name="close" />
          </button>
        </div>
        {projects.length > 0 && (
          <div className="field">
            <label htmlFor="assistant-project">{say('About this project')}</label>
            <select id="assistant-project" className="input" value={id} onChange={(e) => setAssistantProject(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      <div className="chat" ref={scroller} aria-live="polite">
        {!project && <p>{say('Create an estimate first. Then you can ask about its budget, deadline and risks here.')}</p>}
        {project && messages.length === 0 && (
          <div className="stack">
            <p>{source === 'model' ? say('Ask for advice, or say what to change. I know this project’s size, deadline, risks, progress and business case.') : say('Ask what would happen if something changed. The calculation engine works out the new numbers, and you decide whether to keep them.')}</p>
            <div className="prompts">
              {PROMPTS[source].map((q) => (
                <button key={q} className="btn btn-ai btn-sm" onClick={() => void send(tr(q))}>
                  {tr(q)}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <p key={i} className="bubble me" dir={textDir(m.text)}>
              {m.text}
            </p>
          ) : (
            <div key={i} className="stack">
              {m.note && <p className="notice">{m.note}</p>}
              {m.cards?.map((c) => (
                <ChangeCard key={c.id} card={c} undo={applied.get(c.id)} onApply={() => apply(c)} onShow={() => (coversPage() && closeAssistant(), openTab(c.result.changes[0].tab))} />
              ))}
              {m.text && <p className="bubble them" dir={textDir(m.text)}>{m.text}</p>}
              {busy && m === last && !m.text && (
                <span className="thinking" role="img" aria-label={say('Working on an answer')}>
                  <i />
                  <i />
                  <i />
                </span>
              )}
              {m.text && m.source && !(busy && m === last) && <AiTrace source={m.source} trace={m.trace} />}
              {m.text && !(busy && m === last) && (
                <div className="row small muted" style={{ justifyContent: 'space-between' }}>
                  {m.source === 'model' ? say('Answered by {0}', model?.name ?? say('the AI model')) : say('Built-in answer')}
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      navigator.clipboard.writeText(m.text).then(
                        () => toast(say('Answer copied')),
                        () => toast(say('Copying is blocked in this browser')),
                      )
                    }
                  >
                    <Icon name="copy" />{' '}{say('Copy')}</button>
                </div>
              )}
            </div>
          ),
        )}
      </div>

      <div className="composer">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <textarea
            ref={box}
            className="input"
            rows={1}
            dir="auto"
            aria-label={say('Your question')}
            placeholder={source === 'model' ? say('Ask, or say what to change') : say('What if the deadline is 8 months?')}
            value={input}
            disabled={!project}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(input);
              }
            }}
          />
          <button className="btn btn-primary btn-icon" aria-label={say('Send')} disabled={busy || !input.trim()}>
            <Icon name="send" />
          </button>
        </form>
        <p className="small muted">
          {source === 'model'
            ? say('{0} is on. Your question and this project are sent to {1}.', model!.name, model!.company)
            : model
              ? say('{0} is turned off in your profile. Answers come from built-in rules.', model.name)
              : say('Working offline with built-in rules. Add an AI key on the server for real answers.')}
        </p>
      </div>
    </aside>
  );
}

const ROWS: { label: string; show: (h: Headline) => string }[] = [
  { label: mark('Most likely cost'), show: (h) => money(h.p50, true) },
  { label: mark('80% sure under'), show: (h) => money(h.p80, true) },
  { label: mark('Effort'), show: (h) => say('{0} PM', num(h.effort, 0)) },
  { label: mark('Duration'), show: (h) => say('{0} mo', num(h.duration)) },
  { label: mark('Deadline'), show: (h) => tr(h.feasibility) },
  { label: mark('Chance to meet it'), show: (h) => pct(h.deadlineChance) },
  { label: mark('Value over time (NPV)'), show: (h) => money(h.npv, true) },
];
const CARD_TITLES: Record<ActionKind, string> = { test: mark('Tested, not saved'), suggest: mark('Suggested plan'), make: mark('Your change') };

function ChangeCard({ card, undo, onApply, onShow }: { card: Card; undo?: () => void; onApply: () => void; onShow: () => void }) {
  const { result, kind } = card;
  // Only what moved: a new risk does not change the duration, for example.
  const rows = useMemo(() => ROWS.map((r) => ({ label: r.label, a: r.show(result.before), b: r.show(result.after) })).filter((r) => r.a !== r.b), [result, getLang()]);
  const t = result.team;
  const moved = result.before.duration !== result.after.duration || Math.abs(result.before.p50 - result.after.p50) > result.before.p50 * 0.02;
  return (
    <div className={`whatif ${undo ? 'saved' : kind}`}>
      <div>
        <AiLabel>{undo ? say('Saved in the project') : tr(CARD_TITLES[kind])}</AiLabel>
        <ul className="change-list">
          {result.changes.map((c) => (
            <li key={c.text}>{c.text}</li>
          ))}
        </ul>
      </div>
      {moved && <BeforeAfter before={result.before} after={result.after} />}
      {rows.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>{say('Result')}</th>
              <th className="num">{say('Before')}</th>
              <th className="num">{say('After')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{tr(r.label)}</td>
                <td className="num muted">{r.a}</td>
                <td className="num">
                  <strong>{r.b}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        result.applicable && <p className="small muted">{say('The cost and the dates stay the same.')}</p>
      )}
      {t && (
        <div className="facts small">
          <div>
            <span>{say('Effort ÷ {0} people', t.size)}</span>
            <strong className="num">{say('{0} months', num(t.months))}</strong>
          </div>
          <div>
            <span>{say('Schedule model says')}</span>
            <strong>{tr(t.feasibility)}</strong>
          </div>
          <div>
            <span>{say('Communication channels')}</span>
            <strong className="num">
              {t.channelsBefore} {arrow()} {t.channelsAfter}
            </strong>
          </div>
        </div>
      )}
      {result.applicable && (
        <div className="row" style={{ gap: 8 }}>
          {undo ? (
            <>
              <button className="btn btn-sm" onClick={onShow}>{say('Show me')}</button>
              <button className="btn btn-ghost btn-sm" onClick={undo}>{say('Undo')}</button>
            </>
          ) : (
            <button className={`btn btn-sm ${kind === 'suggest' ? 'btn-primary' : ''}`} onClick={onApply}>
              {kind === 'test' ? say('Use these values') : kind === 'make' ? say('Change it again') : say('Apply this plan')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The old forecast in outline, the new one in colour. Each runs from today to its own finish date and cost. */
function BeforeAfter({ before, after }: { before: Headline; after: Headline }) {
  const id = useSvgId('ba');
  const xMax = Math.max(before.duration, after.duration);
  const yMax = Math.max(before.p80, after.p80);
  const at = (h: Headline) => {
    const x = 8 + (h.duration / xMax) * 284;
    const y = (v: number) => 96 - (v / yMax) * 82;
    return { x, mid: y(h.p50), high: y(h.p80), low: y(Math.max(0, 2 * h.p50 - h.p80)) };
  };
  const [b, a] = [at(before), at(after)];
  return (
    <figure style={{ margin: 0 }}>
      <svg className="before-after" viewBox="0 0 300 104" role="img" aria-label={say('Forecast before: {0} in {1} months. After: {2} in {3} months.', money(before.p50, true), num(before.duration), money(after.p50, true), num(after.duration))}>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="8" y1="0" x2={a.x} y2="0">
          <stop offset="0" style={{ stopColor: 'var(--fan-1)' }} />
          <stop offset="0.38" style={{ stopColor: 'var(--fan-2)' }} />
          <stop offset="0.7" style={{ stopColor: 'var(--fan-3)' }} />
          <stop offset="1" style={{ stopColor: 'var(--fan-4)' }} />
        </linearGradient>
        <path d={`M8,96 L${a.x},${a.high} L${a.x},${a.low} Z`} fill={`url(#${id})`} opacity={0.75} />
        <line x1={8} y1={96} x2={a.x} y2={a.mid} stroke="var(--text)" strokeWidth={2} />
        <path d={`M8,96 L${b.x},${b.high} L${b.x},${b.low} Z`} fill="none" stroke="var(--text-2)" strokeWidth={1.5} strokeDasharray="4 3" />
      </svg>
      <figcaption className="small muted">{say('Dashed: before. Colour: after.')}</figcaption>
    </figure>
  );
}
