/**
 * Work history audit trail: tracks estimates created, edits, progress check-ins,
 * status changes, and PDF report exports. Stored locally and synced to Supabase when signed in.
 */
import { useSyncExternalStore } from 'react';
import { mark } from '../i18n';

export type WorkAction =
  | 'created_estimate'
  | 'updated_estimate'
  | 'logged_progress'
  | 'status_changed'
  | 'exported_report'
  | 'duplicated_project'
  | 'deleted_project';

export interface WorkHistoryEntry {
  id: string;
  projectId?: string;
  projectName: string;
  action: WorkAction;
  summary: string;
  snapshot?: {
    p50?: number;
    p80?: number;
    duration?: number;
    status?: string;
  };
  createdAt: string;
}

export const ACTION_LABELS: Record<WorkAction, string> = {
  created_estimate: mark('Created estimate'),
  updated_estimate: mark('Updated estimate'),
  logged_progress: mark('Logged progress'),
  status_changed: mark('Changed status'),
  exported_report: mark('Exported PDF report'),
  duplicated_project: mark('Duplicated project'),
  deleted_project: mark('Deleted project'),
};

const KEY = 'app.workHistory.v1';
const MAX_ENTRIES = 120;
const listeners = new Set<() => void>();
const recorders = new Set<(entry: WorkHistoryEntry) => void>();

function load(): WorkHistoryEntry[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const parsed = raw ? (JSON.parse(raw) as WorkHistoryEntry[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let entries: WorkHistoryEntry[] = load();

function commit(next: WorkHistoryEntry[]) {
  entries = next.slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}

/** Register a cloud sink (used by auth.ts) without circular imports. */
export function onHistoryRecorded(fn: (entry: WorkHistoryEntry) => void): () => void {
  recorders.add(fn);
  return () => recorders.delete(fn);
}

/** Record a new work history event locally and forward to cloud sync if connected. */
export function recordWorkHistory(input: Omit<WorkHistoryEntry, 'id' | 'createdAt'>): WorkHistoryEntry {
  const entry: WorkHistoryEntry = {
    ...input,
    id: `wh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  commit([entry, ...entries]);
  recorders.forEach((fn) => fn(entry));
  return entry;
}

/** Merge cloud history rows with local history (deduplicated by id, newest first). */
export function mergeCloudHistory(remote: WorkHistoryEntry[]) {
  const map = new Map<string, WorkHistoryEntry>();
  for (const e of [...entries, ...remote]) map.set(e.id, e);
  const merged = [...map.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  commit(merged);
}

export function getWorkHistory(): WorkHistoryEntry[] {
  return entries;
}

export function clearLocalHistory() {
  commit([]);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useWorkHistory(): WorkHistoryEntry[] {
  return useSyncExternalStore(subscribe, () => entries);
}
