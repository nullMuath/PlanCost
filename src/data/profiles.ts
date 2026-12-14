/**
 * Profiles on this device: who is working, their defaults for new estimates
 * and their preferences. There are no accounts or passwords; nothing leaves the browser.
 */
import { useSyncExternalStore } from 'react';
import { DEFAULT_LABOUR_RATE } from '../config/app';
import type { Rating } from '../engine';
import { mark, tr } from '../i18n';

export type TeamSkill = 'new' | 'steady' | 'strong';
export type Theme = 'system' | 'light' | 'dark';

export interface Profile {
  id: string;
  name: string;
  role: string;
  email?: string;
  organization?: string;
  department?: string;
  bio?: string;
  cloudBacked?: boolean;
  /** Index into AVATAR_COLOURS. */
  colour: number;
  rate: number;
  language: string;
  teamSkill: TeamSkill;
  theme: Theme;
  /** auto: use the AI model when the server has a key. builtin: never send anything out. */
  ai: 'auto' | 'builtin';
  createdAt: string;
}

export const ROLES = [mark('Project manager'), mark('Engineering lead'), mark('Product owner'), mark('Analyst'), mark('Developer'), mark('Executive / Client')];
/** Dark enough for white initials (4.5:1). */
export const AVATAR_COLOURS = ['#2563eb', '#c58f36', '#14161a', '#15803d', '#dc2626', '#525660'];
export const TEAM_SKILLS: Record<TeamSkill, { label: string; rating: Rating }> = {
  new: { label: mark('Still learning'), rating: 'L' },
  steady: { label: mark('Average'), rating: 'N' },
  strong: { label: mark('Experienced'), rating: 'H' },
};

/** Used until someone creates a profile. */
export const GUEST: Profile = {
  id: 'guest',
  name: mark('Guest'),
  role: '',
  colour: 5,
  rate: DEFAULT_LABOUR_RATE,
  language: 'Java',
  teamSkill: 'steady',
  theme: 'light',
  ai: 'auto',
  createdAt: '',
};

const KEY = 'app.profiles.v1';
interface State {
  profiles: Profile[];
  activeId: string | null;
}

function load(): State {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const s = raw ? (JSON.parse(raw) as State) : null;
    if (s && Array.isArray(s.profiles)) return { profiles: s.profiles.map((p) => ({ ...GUEST, ...p })), activeId: s.activeId };
  } catch {
    /* unreadable: start empty */
  }
  return { profiles: [], activeId: null };
}

let state = load();
const listeners = new Set<() => void>();
const profileHooks = new Set<(profile: Profile) => void>();

export function onProfileUpdated(fn: (profile: Profile) => void): () => void {
  profileHooks.add(fn);
  return () => profileHooks.delete(fn);
}

function commit(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* keep in memory */
  }
  applyTheme();
  listeners.forEach((l) => l());
}

export function activeProfile(): Profile {
  return state.profiles.find((p) => p.id === state.activeId) ?? GUEST;
}

export function applyTheme() {
  if (typeof document === 'undefined') return;
  const t = activeProfile().theme;
  if (t === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

export function createProfile(p: Partial<Profile> & { name: string }): Profile {
  const profile: Profile = {
    ...GUEST,
    colour: state.profiles.length % AVATAR_COLOURS.length,
    role: ROLES[0],
    ...p,
    id: `u-${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
  };
  commit({ profiles: [...state.profiles, profile], activeId: profile.id });
  return profile;
}

export function updateProfile(id: string, patch: Partial<Profile>) {
  let updated: Profile | null = null;
  const profiles = state.profiles.map((p) => {
    if (p.id !== id) return p;
    updated = { ...p, ...patch, id };
    return updated;
  });
  commit({ ...state, profiles });
  if (updated) profileHooks.forEach((fn) => fn(updated!));
}

/** Insert or update a cloud-backed profile and make it active. */
export function upsertCloudProfile(profile: Profile) {
  const exists = state.profiles.some((p) => p.id === profile.id);
  const profiles = exists ? state.profiles.map((p) => (p.id === profile.id ? { ...p, ...profile } : p)) : [profile, ...state.profiles];
  commit({ profiles, activeId: profile.id });
}

export function switchProfile(id: string | null) {
  commit({ ...state, activeId: id });
}

export function deleteProfile(id: string) {
  const profiles = state.profiles.filter((p) => p.id !== id);
  commit({ profiles, activeId: state.activeId === id ? (profiles[0]?.id ?? null) : state.activeId });
}

/** The name to show. "Guest" is ours, every other name is somebody's. */
export const profileName = (p: Pick<Profile, 'id' | 'name'>) => (p.id === 'guest' ? tr(p.name) : p.name);

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? '?') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useProfiles() {
  const s = useSyncExternalStore(subscribe, () => state);
  return { profiles: s.profiles, active: s.profiles.find((p) => p.id === s.activeId) ?? GUEST };
}
