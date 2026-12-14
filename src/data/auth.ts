/**
 * Supabase Authentication & Cloud Sync store.
 * Keeps PlanCost 100% offline-capable when unconfigured or signed out,
 * and seamlessly syncs profiles, projects, and work history when signed in.
 */
import { useSyncExternalStore } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { DEFAULT_LABOUR_RATE } from '../config/app';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { clearLocalHistory, mergeCloudHistory, onHistoryRecorded, type WorkHistoryEntry } from './history';
import { activeProfile, deleteProfile, onProfileUpdated, switchProfile, upsertCloudProfile, type Profile, type TeamSkill, type Theme } from './profiles';
import { clearOwnerProjects, getSavedProjects, mergeCloudProjects, onProjectDeleted, onProjectSaved, type StoredProject } from './store';

export type SyncStatus = 'offline' | 'idle' | 'syncing' | 'synced' | 'error';

export interface AuthState {
  configured: boolean;
  ready: boolean;
  user: User | null;
  session: Session | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
}

let state: AuthState = {
  configured: isSupabaseConfigured,
  ready: !isSupabaseConfigured,
  user: null,
  session: null,
  syncStatus: isSupabaseConfigured ? 'idle' : 'offline',
  lastSyncedAt: null,
  syncError: null,
};

const listeners = new Set<() => void>();
let initialized = false;

function emit(patch: Partial<AuthState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function rowToProfile(row: Record<string, unknown>, user: User): Profile {
  return {
    id: user.id,
    email: String(row.email ?? user.email ?? ''),
    name: String(row.full_name ?? user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? 'Project Manager'),
    role: String(row.role ?? user.user_metadata?.role ?? 'Project manager'),
    organization: String(row.organization ?? user.user_metadata?.organization ?? ''),
    department: String(row.department ?? ''),
    bio: String(row.bio ?? ''),
    cloudBacked: true,
    colour: typeof row.avatar_colour === 'number' ? row.avatar_colour : 0,
    rate: typeof row.default_rate === 'number' && row.default_rate > 0 ? row.default_rate : DEFAULT_LABOUR_RATE,
    language: String(row.default_language ?? 'Java'),
    teamSkill: (row.team_skill === 'new' || row.team_skill === 'strong' ? row.team_skill : 'steady') as TeamSkill,
    theme: (row.theme === 'dark' || row.theme === 'system' ? row.theme : 'light') as Theme,
    ai: row.ai_mode === 'builtin' ? 'builtin' : 'auto',
    createdAt: String(row.created_at ?? user.created_at ?? new Date().toISOString()),
  };
}

export async function pushProfileToCloud(profile: Profile) {
  if (!supabase || !state.user || profile.id !== state.user.id) return;
  try {
    await supabase.from('profiles').upsert({
      id: state.user.id,
      email: state.user.email ?? profile.email ?? '',
      full_name: profile.name,
      role: profile.role,
      organization: profile.organization ?? '',
      department: profile.department ?? '',
      bio: profile.bio ?? '',
      avatar_colour: profile.colour,
      default_rate: profile.rate,
      default_language: profile.language,
      team_skill: profile.teamSkill,
      theme: profile.theme,
      ai_mode: profile.ai,
      updated_at: new Date().toISOString(),
    });
  } catch {
    /* ignore transient offline errors */
  }
}

function errMsg(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
    const m = (e as { message: string; details?: string; hint?: string }).message;
    const h = (e as { hint?: string }).hint;
    return h ? `${m} (${h})` : m;
  }
  return fallback;
}

export async function pushProjectToCloud(project: StoredProject) {
  if (!supabase || !state.user) return;
  try {
    const { error } = await supabase.from('projects').upsert(
      {
        id: project.id,
        user_id: state.user.id,
        name: project.name,
        status: project.status,
        data: { ...project, ownerId: state.user.id },
        created_at: project.createdAt ?? new Date().toISOString(),
        updated_at: project.updatedAt ?? new Date().toISOString(),
      },
      { onConflict: 'user_id,id' },
    );
    if (error) throw error;
    emit({ syncStatus: 'synced', lastSyncedAt: new Date().toISOString(), syncError: null });
  } catch (e) {
    emit({ syncStatus: 'error', syncError: errMsg(e, 'Could not sync project') });
  }
}

export async function deleteProjectFromCloud(projectId: string) {
  if (!supabase || !state.user) return;
  try {
    await supabase.from('projects').delete().eq('user_id', state.user.id).eq('id', projectId);
  } catch {
    /* ignore */
  }
}

export async function pushHistoryToCloud(entry: WorkHistoryEntry) {
  if (!supabase || !state.user) return;
  try {
    await supabase.from('work_history').upsert(
      {
        id: entry.id,
        user_id: state.user.id,
        project_id: entry.projectId ?? null,
        project_name: entry.projectName,
        action: entry.action,
        summary: entry.summary,
        snapshot: entry.snapshot ?? null,
        created_at: entry.createdAt,
      },
      { onConflict: 'user_id,id' },
    );
  } catch {
    /* ignore */
  }
}

/** Pull profile, projects, and work history from Supabase and merge with local state. */
export async function syncCloudNow(): Promise<{ ok: boolean; error?: string }> {
  if (!supabase || !state.user) return { ok: false, error: 'Not signed in' };
  emit({ syncStatus: 'syncing', syncError: null });
  try {
    const user = state.user;
    const [profRes, projRes, histRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('projects').select('*').eq('user_id', user.id).order('updated_at', { ascending: false }),
      supabase.from('work_history').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100),
    ]);

    if (profRes.error) throw profRes.error;
    if (projRes.error) throw projRes.error;
    if (histRes.error) throw histRes.error;

    if (profRes.data) {
      upsertCloudProfile(rowToProfile(profRes.data as Record<string, unknown>, user));
    } else {
      const fresh = rowToProfile({}, user);
      upsertCloudProfile(fresh);
      await pushProfileToCloud(fresh);
    }

    const remoteProjects: StoredProject[] = (projRes.data ?? [])
      .map((r: Record<string, unknown>) => r.data as StoredProject)
      .filter((p): p is StoredProject => Boolean(p && typeof p.id === 'string'));
    if (remoteProjects.length) mergeCloudProjects(remoteProjects);

    const remoteHistory: WorkHistoryEntry[] = (histRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.id),
      projectId: r.project_id ? String(r.project_id) : undefined,
      projectName: String(r.project_name ?? 'Project'),
      action: String(r.action ?? 'updated_estimate') as WorkHistoryEntry['action'],
      summary: String(r.summary ?? ''),
      snapshot: (r.snapshot as WorkHistoryEntry['snapshot']) ?? undefined,
      createdAt: String(r.created_at ?? new Date().toISOString()),
    }));
    if (remoteHistory.length) mergeCloudHistory(remoteHistory);

    emit({ syncStatus: 'synced', lastSyncedAt: new Date().toISOString(), syncError: null });
    return { ok: true };
  } catch (e) {
    const message = errMsg(e, 'Sync failed. Make sure supabase/schema.sql has been run.');
    emit({ syncStatus: 'error', syncError: message });
    return { ok: false, error: message };
  }
}

/** Upload all locally saved projects to the signed-in user's Supabase workspace. */
export async function pushLocalProjectsToCloud(): Promise<number> {
  if (!supabase || !state.user) return 0;
  const local = getSavedProjects();
  if (!local.length) return 0;
  emit({ syncStatus: 'syncing', syncError: null });
  const rows = local.map((p) => ({
    id: p.id,
    user_id: state.user!.id,
    name: p.name,
    status: p.status,
    data: { ...p, ownerId: state.user!.id },
    created_at: p.createdAt ?? new Date().toISOString(),
    updated_at: p.updatedAt ?? new Date().toISOString(),
  }));
  const { error } = await supabase.from('projects').upsert(rows, { onConflict: 'user_id,id' });
  if (error) {
    emit({ syncStatus: 'error', syncError: error.message });
    throw error;
  }
  emit({ syncStatus: 'synced', lastSyncedAt: new Date().toISOString(), syncError: null });
  return rows.length;
}

export async function signInWithPassword(email: string, password: string) {
  if (!supabase) return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.' };
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return { error: error.message };
  if (data.session) {
    emit({ session: data.session, user: data.session.user });
    void syncCloudNow();
  }
  return { error: null };
}

export async function signUpWithPassword(input: { email: string; password: string; fullName: string; role: string; organization: string }) {
  if (!supabase) return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.' };
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: {
        full_name: input.fullName.trim(),
        role: input.role,
        organization: input.organization.trim(),
      },
    },
  });
  if (error) return { error: error.message };
  if (data.session) {
    emit({ session: data.session, user: data.session.user });
    void syncCloudNow();
    return { error: null, needsConfirmation: false };
  }
  return { error: null, needsConfirmation: true };
}

export async function signInWithMagicLink(email: string) {
  if (!supabase) return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.' };
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}#/profile` },
  });
  return { error: error ? error.message : null };
}

export async function sendPasswordReset(email: string) {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}${window.location.pathname}#/profile`,
  });
  return { error: error ? error.message : null };
}

export async function signOut() {
  const uid = state.user?.id;
  if (supabase) await supabase.auth.signOut();
  if (uid) {
    clearOwnerProjects(uid);
    clearLocalHistory();
    deleteProfile(uid);
  }
  const current = activeProfile();
  if (current.cloudBacked) switchProfile(null);
  emit({ user: null, session: null, syncStatus: isSupabaseConfigured ? 'idle' : 'offline', lastSyncedAt: null, syncError: null });
}

/** Initialize auth listener and background cloud sync hooks once on app startup. */
export function initAuth() {
  if (initialized) return;
  initialized = true;

  onProfileUpdated((p) => void pushProfileToCloud(p));
  onProjectSaved((p) => void pushProjectToCloud(p));
  onProjectDeleted((id) => void deleteProjectFromCloud(id));
  onHistoryRecorded((e) => void pushHistoryToCloud(e));

  if (!supabase) {
    emit({ ready: true, configured: false, syncStatus: 'offline' });
    return;
  }

  void supabase.auth.getSession().then(({ data }) => {
    emit({ ready: true, session: data.session, user: data.session?.user ?? null });
    if (data.session?.user) void syncCloudNow();
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    const prevId = state.user?.id;
    emit({ ready: true, session, user: session?.user ?? null });
    if (session?.user && session.user.id !== prevId) {
      void syncCloudNow();
    }
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, () => state);
}
