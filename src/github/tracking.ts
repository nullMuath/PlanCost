/**
 * Per-project tracking source (Manual or GitHub) and the cached last sync.
 * Stored in localStorage as data only: never tokens. Kept apart from the
 * project itself, so disconnecting never touches the estimate.
 */
import { useCallback, useSyncExternalStore } from 'react';
import {
  buildTimeline,
  computeGithubTracking,
  type CompletionMethod,
  type GithubTracking,
  type ProjectEstimate,
  type ProjectInput,
  type RepoSnapshot,
  type TimelineModel,
} from '../engine';
import { GitHubClient, GitHubError, chooseMode, detectServer, parseRepo, type ConnectionMode } from './client';
import { fetchRepoMeta, fetchSnapshot } from './sync';
import { SELF_REPO } from '../config/app';
import { SELF_PROJECT_ID } from '../data/sampleProjects';
import { mark, say } from '../i18n';

export const DEMO_REPO = 'demo-team/task-tracker';
export const DEFAULT_EXCLUDED_LANGUAGES = ['JSON', 'Markdown', 'HTML', 'CSS'];
export const AUTO_SYNC_AFTER_MS = 60 * 60 * 1000;

export interface GithubSettings {
  repo: string;
  demo: boolean;
  startDate: string;
  method: CompletionMethod;
  hoursPerWeek: number;
  excludedLanguages: string[];
  finished: boolean;
}

export type TrackingConfig = { source: 'manual' } | ({ source: 'github' } & GithubSettings);

export interface SyncCache {
  snapshot: RepoSnapshot;
  syncedAt: string;
  mode: ConnectionMode | 'offline';
}

export interface SyncState {
  status: 'idle' | 'syncing' | 'error';
  error?: string;
}

const CONFIG_KEY = 'app.tracking.v1';
const CACHE_KEY = 'app.github.sync.v1';

function read<T>(key: string): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    return (raw ? JSON.parse(raw) : {}) as T;
  } catch {
    return {} as T;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable: keep in memory */
  }
}

/**
 * Tracking a project starts with when nothing is saved. The self-tracking sample
 * is connected to this app's own repository; its start date (empty here) is
 * filled in from the repository's creation date on the first sync.
 */
const DEFAULT_TRACKING: Record<string, TrackingConfig> = SELF_REPO
  ? {
      [SELF_PROJECT_ID]: {
        source: 'github',
        repo: SELF_REPO,
        demo: false,
        startDate: '',
        method: 'auto',
        hoursPerWeek: 20,
        excludedLanguages: DEFAULT_EXCLUDED_LANGUAGES,
        finished: false,
      },
    }
  : {};

let configs = read<Record<string, TrackingConfig>>(CONFIG_KEY);
let caches = read<Record<string, SyncCache>>(CACHE_KEY);
let states: Record<string, SyncState> = {};
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

export function getTracking(projectId: string): TrackingConfig {
  return configs[projectId] ?? DEFAULT_TRACKING[projectId] ?? { source: 'manual' };
}

export function getCache(projectId: string): SyncCache | undefined {
  return caches[projectId];
}

export function getSyncState(projectId: string): SyncState {
  return states[projectId] ?? { status: 'idle' };
}

export function setTracking(projectId: string, config: TrackingConfig) {
  configs = { ...configs, [projectId]: config };
  write(CONFIG_KEY, configs);
  emit();
}

/** Back to manual tracking. The estimate is untouched; only GitHub data is forgotten. */
export function disconnect(projectId: string) {
  // Saved explicitly, so a project connected by default stays manual after disconnecting.
  const { [projectId]: _s, ...restCaches } = caches;
  configs = { ...configs, [projectId]: { source: 'manual' } };
  caches = restCaches;
  states = { ...states, [projectId]: { status: 'idle' } };
  write(CONFIG_KEY, configs);
  write(CACHE_KEY, caches);
  emit();
}

function setState(projectId: string, s: SyncState) {
  states = { ...states, [projectId]: s };
  emit();
}

export async function loadDemoSnapshot(): Promise<RepoSnapshot> {
  const mod = await import('../data/fixtures/github-demo.json');
  return (mod.default ?? mod) as unknown as RepoSnapshot;
}

/** Fetch a fresh snapshot for a GitHub-tracked project and cache it. */
export async function syncProject(projectId: string): Promise<void> {
  const cfg = getTracking(projectId);
  if (cfg.source !== 'github') return;
  if (states[projectId]?.status === 'syncing') return;
  setState(projectId, { status: 'syncing' });
  try {
    let snapshot: RepoSnapshot;
    let mode: SyncCache['mode'];
    if (cfg.demo) {
      snapshot = await loadDemoSnapshot();
      mode = 'offline';
    } else {
      const repo = parseRepo(cfg.repo);
      if (!repo) throw new GitHubError('invalid', mark('The repository should look like owner/name.'));
      mode = chooseMode(await detectServer());
      const client = new GitHubClient({ mode });
      let startDate = cfg.startDate;
      if (!startDate) {
        // No start date yet (a project connected by default): use the repository's creation date.
        startDate = (await fetchRepoMeta(client, repo.owner, repo.name)).createdAt;
        setTracking(projectId, { ...cfg, startDate });
      }
      snapshot = await fetchSnapshot(client, repo.owner, repo.name, startDate);
    }
    caches = { ...caches, [projectId]: { snapshot, syncedAt: new Date().toISOString(), mode } };
    write(CACHE_KEY, caches);
    setState(projectId, { status: 'idle' });
  } catch (e) {
    setState(projectId, { status: 'error', error: e instanceof Error ? e.message : mark('Sync failed.') });
  }
}

export function needsAutoSync(projectId: string, now = Date.now()): boolean {
  const cfg = getTracking(projectId);
  if (cfg.source !== 'github') return false;
  if (states[projectId]?.status === 'syncing' || states[projectId]?.status === 'error') return false;
  const c = caches[projectId];
  if (!c) return true;
  if (cfg.demo) return false;
  return now - new Date(c.syncedAt).getTime() > AUTO_SYNC_AFTER_MS;
}

/** React hook: tracking config, cache and sync state for one project. */
export function useTracking(projectId: string) {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  useSyncExternalStore(subscribe, () => version);
  return { config: getTracking(projectId), cache: getCache(projectId), state: getSyncState(projectId) };
}

/** React hook: re-render when any tracking data changes (for the projects list). */
export function useTrackingVersion(): number {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  return useSyncExternalStore(subscribe, () => version);
}

export interface GithubView {
  settings: GithubSettings;
  cache: SyncCache;
  tracking: GithubTracking;
  timeline: TimelineModel;
}

/** Combine the estimate with GitHub progress: the timeline and EVA come from the repository. */
export function githubView(project: ProjectInput, estimate: ProjectEstimate, config: TrackingConfig, cache: SyncCache | undefined): GithubView | null {
  if (config.source !== 'github' || !cache) return null;
  const tracking = computeGithubTracking(cache.snapshot, config, { estimatedLoc: estimate.loc.value, rate: project.rate });
  const timeline = buildTimeline({
    plannedDuration: estimate.duration,
    effort: estimate.final.value.effort,
    bac: estimate.budget,
    deadline: project.deadline,
    elapsed: tracking.elapsed.value,
    percentComplete: tracking.completion.value.fraction,
    actualCost: tracking.cost.value.cost,
  });
  return { settings: config, cache, tracking, timeline };
}

/** The project with its real progress: read from the repository when one is connected, otherwise as entered. */
export function withLiveProgress<P extends ProjectInput>(project: P, estimate: ProjectEstimate): P {
  const view = githubView(project, estimate, getTracking(project.id), getCache(project.id));
  if (!view) return project;
  const t = view.tracking;
  return { ...project, progress: { elapsed: t.elapsed.value, percentComplete: t.completion.value.fraction, actualCost: t.cost.value.cost } };
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return say('just now');
  const m = Math.round(s / 60);
  if (m < 60) return say('{0} min ago', m);
  const h = Math.round(m / 60);
  if (h < 48) return say('{0} h ago', h);
  return say('{0} days ago', Math.round(h / 24));
}
