/** Projects store: sample projects plus the user's own, saved in localStorage. */
import { useCallback, useSyncExternalStore } from 'react';
import type { ProjectInput } from '../engine';
import { SAMPLE_PROJECTS } from './sampleProjects';

const KEY = 'app.projects.v1';
const listeners = new Set<() => void>();

function readSaved(): ProjectInput[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as ProjectInput[]) : [];
  } catch {
    return [];
  }
}

let saved = readSaved();
let snapshot: ProjectInput[] = [...saved, ...SAMPLE_PROJECTS];

function commit(next: ProjectInput[]) {
  saved = next;
  snapshot = [...saved, ...SAMPLE_PROJECTS];
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* storage full or unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
}

export function addProject(p: ProjectInput) {
  commit([p, ...saved.filter((x) => x.id !== p.id)]);
}

export function removeProject(id: string) {
  commit(saved.filter((x) => x.id !== id));
}

export function isSample(id: string) {
  return SAMPLE_PROJECTS.some((p) => p.id === id);
}

export function useProjects(): ProjectInput[] {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  return useSyncExternalStore(subscribe, () => snapshot);
}
