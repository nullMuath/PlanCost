/**
 * Pure helpers for the GitHub proxy (kept separate so they can be unit-tested
 * without starting a server or touching the network).
 */

export const GITHUB_API = 'https://api.github.com';

/** Only read-only repository endpoints and the rate-limit endpoint are proxied. */
const ALLOWED = [/^repos\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(\/[A-Za-z0-9_./-]*)?$/, /^rate_limit$/];

export function isAllowedPath(path: string): boolean {
  if (!path || path.includes('..') || path.includes('//') || path.startsWith('/')) return false;
  return ALLOWED.some((re) => re.test(path));
}

/** Rewrite GitHub's pagination Link header so the next pages also go through the proxy. */
export function rewriteLink(link: string | null, proxyBase = '/api/github'): string | null {
  if (!link) return null;
  return link.split(`${GITHUB_API}/`).join(`${proxyBase}/`);
}

/** Response headers passed back to the browser. Never includes anything token-related. */
export const PASS_HEADERS = [
  'etag',
  'link',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset',
  'x-ratelimit-used',
  'retry-after',
  'content-type',
];

/** Build headers for the upstream request. The token is only ever used here, server-side. */
export function upstreamHeaders(token: string | undefined, ifNoneMatch: string | undefined): Record<string, string> {
  const h: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'living-estimate-server',
  };
  if (token) h.Authorization = `Bearer ${token}`;
  if (ifNoneMatch) h['If-None-Match'] = ifNoneMatch;
  return h;
}
