import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

/** Tiny hash router. Old links keep working (see LEGACY_TABS in ProjectDetail). */
export type Route =
  | { name: 'landing' }
  | { name: 'login' }
  | { name: 'projects' }
  | { name: 'project'; id: string; tab?: string }
  /** Without an id, the first project is shown. */
  | { name: 'report'; id?: string }
  | { name: 'edit'; id: string }
  | { name: 'new' }
  | { name: 'tools'; tool?: string }
  | { name: 'validation' }
  | { name: 'profile' };

function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decode);
  switch (parts[0]) {
    case 'login':
      return { name: 'login' };
    case 'projects':
      return { name: 'projects' };
    case 'project':
      if (!parts[1]) return { name: 'projects' };
      if (parts[2] === 'report' || parts[2] === 'edit') return { name: parts[2], id: parts[1] };
      return { name: 'project', id: parts[1], tab: parts[2] };
    case 'reports':
      return { name: 'report' };
    case 'new':
      return { name: 'new' };
    case 'tools':
      return { name: 'tools', tool: parts[1] };
    case 'validation':
      return { name: 'validation' };
    case 'profile':
      return { name: 'profile' };
    default:
      return { name: 'landing' };
  }
}

/** Run a state change as an animated page change where the browser supports it. */
export function withTransition(change: () => void) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;
  if (still || !document.startViewTransition) {
    change();
    return;
  }
  const t = document.startViewTransition(() => flushSync(change));
  // A quick second navigation skips the first animation; that is not an error.
  t.ready.catch(() => {});
  t.finished.catch(() => {});
}

export function useRoute(): Route {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () =>
      withTransition(() => {
        setHash(window.location.hash);
        window.scrollTo(0, 0);
      });
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return parseHash(hash);
}

export function navigate(path: string) {
  window.location.hash = path;
}

export const projectPath = (id: string, tab?: string) => `#/project/${encodeURIComponent(id)}${tab ? `/${tab}` : ''}`;

/** A CSS-safe name so a project's title glides from its card to its page. */
export const titleTransition = (id: string) => ({ viewTransitionName: `title-${id.replace(/[^a-zA-Z0-9_-]/g, '-')}` });
