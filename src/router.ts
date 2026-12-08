import { useSyncExternalStore } from 'react';

/** Tiny hash router: #/, #/project/:id, #/new, #/tools, #/validation */
export type Route =
  | { name: 'projects' }
  | { name: 'project'; id: string; tab?: string }
  | { name: 'new' }
  | { name: 'tools' }
  | { name: 'validation' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'project':
      return parts[1] ? { name: 'project', id: parts[1], tab: parts[2] } : { name: 'projects' };
    case 'new':
      return { name: 'new' };
    case 'tools':
      return { name: 'tools' };
    case 'validation':
      return { name: 'validation' };
    default:
      return { name: 'projects' };
  }
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseHash(hash);
}

export function navigate(path: string) {
  window.location.hash = path;
}
