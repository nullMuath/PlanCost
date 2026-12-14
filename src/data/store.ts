/** Projects store: sample projects plus the user's own, saved in localStorage. */
import { useCallback, useSyncExternalStore } from 'react';
import { computeProject, type FpType, type ProjectInput } from '../engine';
import { onLangChange, say, stripMarks } from '../i18n';
import { inLanguage } from '../i18n/samples';
import { recordWorkHistory } from './history';
import { SAMPLE_PROJECTS } from './sampleProjects';

/** One saved progress update. */
export interface CheckIn {
  id: string;
  at: string;
  by: string;
  elapsed: number;
  percentComplete: number;
  actualCost: number;
  note?: string;
}

/** A project as the app stores it: the engine's input plus who, when and the original text. */
export interface StoredProject extends ProjectInput {
  ownerId?: string;
  requirements?: string;
  /** What was counted, in the project's own words. */
  parts?: Partial<Record<FpType, { label: string; items: string[] }>>;
  checkins?: CheckIn[];
  createdAt?: string;
  updatedAt?: string;
}

const KEY = 'app.projects.v1';
const HIDDEN_KEY = 'app.hiddenSamples.v1';
const listeners = new Set<() => void>();
const saveHooks = new Set<(project: StoredProject) => void>();
const deleteHooks = new Set<(id: string) => void>();

export function onProjectSaved(fn: (project: StoredProject) => void): () => void {
  saveHooks.add(fn);
  return () => saveHooks.delete(fn);
}

export function onProjectDeleted(fn: (id: string) => void): () => void {
  deleteHooks.add(fn);
  return () => deleteHooks.delete(fn);
}

export function getSavedProjects(): StoredProject[] {
  return saved;
}

/** Remove projects belonging to a signed-out cloud user so shared devices never leak data. */
export function clearOwnerProjects(ownerId: string) {
  commit(saved.filter((p) => p.ownerId !== ownerId));
}

/** Merge cloud-saved projects into local storage (newest updatedAt wins). */
export function mergeCloudProjects(remote: StoredProject[]) {
  const byId = new Map<string, StoredProject>();
  for (const p of saved) byId.set(p.id, p);
  for (const r of remote) {
    const local = byId.get(r.id);
    if (!local || (r.updatedAt ?? '') >= (local.updatedAt ?? '')) byId.set(r.id, r);
  }
  const merged = [...byId.values()].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  commit(merged);
}

function projectSnapshot(p: StoredProject) {
  try {
    const e = computeProject(p);
    return { p50: Math.round(e.simulation.p50), p80: Math.round(e.simulation.p80), duration: Number(e.duration.toFixed(1)), status: p.status };
  } catch {
    return { status: p.status };
  }
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

let saved = read<StoredProject[]>(KEY, []);
let hidden = read<string[]>(HIDDEN_KEY, []);
let snapshot = build();

/** Saved projects first. A saved copy of a sample replaces the original. Samples follow the language. */
function build(): StoredProject[] {
  const ids = new Set([...saved.map((p) => p.id), ...hidden]);
  return [...saved, ...SAMPLE_PROJECTS.filter((p) => !ids.has(p.id))].map((p) => (isSample(p.id) ? inLanguage(p) : p));
}

onLangChange(() => {
  snapshot = build();
  listeners.forEach((l) => l());
});

function commit(next: StoredProject[], nextHidden = hidden) {
  saved = next;
  hidden = nextHidden;
  snapshot = build();
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden));
  } catch {
    /* storage full or unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
}

const now = () => new Date().toISOString();

export function newProjectId(name: string): string {
  return (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project') + '-' + Date.now().toString(36);
}

export function getProject(id: string): StoredProject | undefined {
  return snapshot.find((p) => p.id === id);
}

export function addProject(p: StoredProject) {
  const next: StoredProject = { ...p, createdAt: p.createdAt ?? now(), updatedAt: now() };
  commit([next, ...saved.filter((x) => x.id !== p.id)]);
  saveHooks.forEach((fn) => fn(next));
  const snap = projectSnapshot(next);
  recordWorkHistory({
    projectId: next.id,
    projectName: next.name,
    action: 'created_estimate',
    summary: snap.p50 ? `Created estimate · P50 $${Math.round(snap.p50 / 1000)}k · ${snap.duration} mo` : `Created estimate (${next.status})`,
    snapshot: snap,
  });
}

/** Change a project. Editing a sample saves your own copy under the same id. Returns an undo function. */
export function updateProject(id: string, patch: Partial<StoredProject>): () => void {
  const current = getProject(id);
  if (!current) return () => {};
  const original = saved.find((p) => p.id === id);
  const next = { ...current, ...patch, id, updatedAt: now() };
  commit(original ? saved.map((p) => (p.id === id ? next : p)) : [next, ...saved]);
  saveHooks.forEach((fn) => fn(next));
  const snap = projectSnapshot(next);
  if (patch.status && patch.status !== current.status) {
    recordWorkHistory({
      projectId: next.id,
      projectName: next.name,
      action: 'status_changed',
      summary: `Status changed from ${current.status} to ${next.status}`,
      snapshot: snap,
    });
  } else if (patch.checkins && patch.checkins.length > (current.checkins?.length ?? 0)) {
    const latest = patch.checkins[0];
    recordWorkHistory({
      projectId: next.id,
      projectName: next.name,
      action: 'logged_progress',
      summary: latest ? `Month ${latest.elapsed} · ${Math.round(latest.percentComplete * 100)}% complete${latest.note ? ` — ${latest.note}` : ''}` : 'Logged progress update',
      snapshot: snap,
    });
  } else {
    recordWorkHistory({
      projectId: next.id,
      projectName: next.name,
      action: 'updated_estimate',
      summary: snap.p50 ? `Updated estimate · P50 $${Math.round(snap.p50 / 1000)}k · ${snap.duration} mo` : 'Updated project details',
      snapshot: snap,
    });
  }
  return () => commit(original ? saved.map((p) => (p.id === id ? original : p)) : saved.filter((p) => p.id !== id));
}

/** Delete a project (samples are hidden). Returns an undo function. */
export function removeProject(id: string): () => void {
  const gone = saved.find((p) => p.id === id);
  const target = getProject(id);
  commit(
    saved.filter((x) => x.id !== id),
    isSample(id) ? [...new Set([...hidden, id])] : hidden,
  );
  deleteHooks.forEach((fn) => fn(id));
  if (target) {
    recordWorkHistory({
      projectName: target.name,
      action: 'deleted_project',
      summary: `Removed ${target.name} from workspace`,
    });
  }
  return () =>
    commit(
      gone ? [gone, ...saved.filter((p) => p.id !== id)] : saved,
      hidden.filter((h) => h !== id),
    );
}

export function duplicateProject(id: string, ownerId?: string): string | null {
  const p = getProject(id);
  if (!p) return null;
  const name = stripMarks(say('{0} (copy)', p.name));
  const copyId = newProjectId(name);
  const copy: StoredProject = { ...p, id: copyId, name, status: 'Draft', ownerId, checkins: [], progress: { elapsed: 0, percentComplete: 0, actualCost: 0 }, createdAt: now(), updatedAt: now() };
  commit([copy, ...saved.filter((x) => x.id !== copyId)]);
  saveHooks.forEach((fn) => fn(copy));
  recordWorkHistory({
    projectId: copyId,
    projectName: name,
    action: 'duplicated_project',
    summary: `Duplicated from ${p.name}`,
    snapshot: projectSnapshot(copy),
  });
  return copyId;
}

export function hiddenSampleCount(): number {
  return hidden.length;
}

export function restoreSamples() {
  commit(saved, []);
}

/** Read an exported project file. Throws a readable error when it is not a usable project. */
export function parseProjectFile(text: string): StoredProject {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON. Choose a file downloaded from this app.');
  }
  const p = raw as StoredProject;
  if (!p || typeof p !== 'object' || typeof p.name !== 'string' || !p.name.trim()) throw new Error('This file does not contain a project.');
  let usable = false;
  try {
    const e = computeProject({ ...p, id: 'import-check' });
    usable = [e.simulation.p50, e.duration, e.timeline.scaleEnd].every(Number.isFinite) && Number.isFinite(p.economics.annualBenefit);
  } catch {
    /* reported below */
  }
  if (!usable) throw new Error('Some project values are missing or out of range, so it cannot be calculated.');
  return {
    ...p,
    id: newProjectId(p.name),
    description: String(p.description ?? ''),
    status: p.status === 'Final' || p.status === 'In review' ? p.status : 'Draft',
    checkins: Array.isArray(p.checkins) ? p.checkins : [],
  };
}

export function isSample(id: string) {
  return SAMPLE_PROJECTS.some((p) => p.id === id);
}

export function useProjects(): StoredProject[] {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  return useSyncExternalStore(subscribe, () => snapshot);
}
