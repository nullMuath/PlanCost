/** Small app-wide UI state: the assistant panel, the search palette and toasts. */
import { useEffect, useSyncExternalStore } from 'react';
import type { Change } from '../ai/whatIf';
import type { TabId } from '../pages/project/tabs';

export interface Toast {
  id: number;
  message: string;
  undo?: () => void;
}

/** The assistant's latest saved change, shown on the project page until it is dismissed. */
export interface Revision {
  key: number;
  projectId: string;
  changes: Change[];
  undo: () => void;
}

interface UiState {
  assistant: { open: boolean; projectId: string | null; question: { text: string; key: number } | null };
  palette: boolean;
  toasts: Toast[];
  revision: Revision | null;
}

let state: UiState = { assistant: { open: false, projectId: null, question: null }, palette: false, toasts: [], revision: null };
let nextId = 1;
const listeners = new Set<() => void>();

function set(patch: Partial<UiState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** Open the assistant, optionally about a project and with a question to ask straight away. */
export function openAssistant(projectId?: string, question?: string) {
  set({ assistant: { open: true, projectId: projectId ?? state.assistant.projectId, question: question ? { text: question, key: nextId++ } : null } });
}
export function closeAssistant() {
  set({ assistant: { ...state.assistant, open: false, question: null } });
}
export function setAssistantProject(projectId: string | null) {
  if (state.assistant.projectId !== projectId) set({ assistant: { ...state.assistant, projectId } });
}
export function setPalette(open: boolean) {
  set({ palette: open });
}

export function showRevision(projectId: string, changes: Change[], undo: () => void) {
  set({ revision: { key: nextId++, projectId, changes, undo } });
}
/** Opens the part of a tab that shows a fresh change. `views` maps a change's field to the view that shows it. */
export function useChangedView<V>(tab: TabId, views: Record<string, V>, show: (view: V) => void) {
  const { revision } = useUi();
  useEffect(() => {
    const field = revision?.changes.find((c) => c.tab === tab && c.field in views)?.field;
    if (field) show(views[field]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision?.key]);
}
export function clearRevision() {
  if (state.revision) set({ revision: null });
}

export function dismissToast(id: number) {
  set({ toasts: state.toasts.filter((t) => t.id !== id) });
}
export function toast(message: string, undo?: () => void) {
  const id = nextId++;
  set({ toasts: [...state.toasts.slice(-2), { id, message, undo }] });
  setTimeout(() => dismissToast(id), undo ? 9000 : 4000);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export function useUi(): UiState {
  return useSyncExternalStore(subscribe, () => state);
}
