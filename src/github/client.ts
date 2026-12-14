/**
 * Small GitHub REST client for the browser.
 *
 * - Goes through our server (/api/github, token kept server-side) when it is
 *   running and has a token; otherwise calls api.github.com directly without
 *   authentication (public repositories only, 60 requests per hour).
 * - Follows pagination (Link: rel="next"), caches by ETag (If-None-Match),
 *   turns rate limits into a friendly error with the reset time, and retries
 *   /stats/* endpoints that answer 202 while GitHub computes them.
 * - Never sees, stores or logs a token.
 */

export type ConnectionMode = 'server' | 'direct';

export type GitHubErrorKind = 'not-found' | 'rate-limit' | 'auth' | 'computing' | 'network' | 'invalid' | 'http';

export class GitHubError extends Error {
  constructor(
    public kind: GitHubErrorKind,
    message: string,
    public resetAt?: Date,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

export interface ClientOptions {
  mode: ConnectionMode;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Retries for 202 responses from /stats/* endpoints. */
  statsRetries?: number;
  statsDelayMs?: number;
  maxPages?: number;
}

const DIRECT = 'https://api.github.com';
const PROXY = '/api/github';

export function formatReset(resetAt: Date, now = new Date()): string {
  const mins = Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 60000));
  const time = resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `at ${time} (in about ${mins} ${mins === 1 ? 'minute' : 'minutes'})`;
}

export class GitHubClient {
  readonly mode: ConnectionMode;
  private f: typeof fetch;
  private sleep: (ms: number) => Promise<void>;
  private etags = new Map<string, { etag: string; body: unknown; link: string | null }>();
  private statsRetries: number;
  private statsDelayMs: number;
  private maxPages: number;

  constructor(opts: ClientOptions) {
    this.mode = opts.mode;
    this.f = opts.fetch ?? ((...a) => fetch(...a));
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.statsRetries = opts.statsRetries ?? 6;
    this.statsDelayMs = opts.statsDelayMs ?? 1500;
    this.maxPages = opts.maxPages ?? 10;
  }

  get base(): string {
    return this.mode === 'server' ? PROXY : DIRECT;
  }

  url(path: string, params: Record<string, string | number | undefined> = {}): string {
    const q = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
    return `${this.base}/${path}${q ? `?${q}` : ''}`;
  }

  /** One request (absolute URL). Handles ETag, rate limit, errors and 202 retries. */
  async raw(url: string): Promise<{ body: unknown; link: string | null; status: number }> {
    const isStats = /\/stats\//.test(url);
    for (let attempt = 0; ; attempt++) {
      const cached = this.etags.get(url);
      const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
      if (cached) headers['If-None-Match'] = cached.etag;
      let res: Response;
      try {
        res = await this.f(url, { headers });
      } catch {
        throw new GitHubError('network', 'Could not reach GitHub. Check your connection and try again.');
      }
      if (res.status === 304 && cached) return { body: cached.body, link: cached.link, status: 200 };
      if (res.status === 202 && isStats) {
        if (attempt >= this.statsRetries) {
          throw new GitHubError('computing', 'GitHub is still computing statistics for this repository. Try "Sync now" again in a minute.');
        }
        await this.sleep(this.statsDelayMs * (attempt + 1));
        continue;
      }
      if (res.ok) {
        const body = res.status === 204 ? [] : await res.json();
        const link = res.headers.get('link');
        const etag = res.headers.get('etag');
        if (etag) this.etags.set(url, { etag, body, link });
        return { body, link, status: res.status };
      }
      throw await this.toError(res);
    }
  }

  private async toError(res: Response): Promise<GitHubError> {
    const remaining = res.headers.get('x-ratelimit-remaining');
    const reset = res.headers.get('x-ratelimit-reset');
    if ((res.status === 403 || res.status === 429) && (remaining === '0' || res.headers.get('retry-after'))) {
      const resetAt = reset ? new Date(Number(reset) * 1000) : new Date(Date.now() + Number(res.headers.get('retry-after') ?? 60) * 1000);
      const limit = this.mode === 'direct' ? ' Without a server token GitHub allows 60 requests per hour.' : '';
      return new GitHubError('rate-limit', `GitHub's request limit is reached. It resets ${formatReset(resetAt)}.${limit}`, resetAt);
    }
    if (res.status === 404) {
      return new GitHubError(
        'not-found',
        this.mode === 'direct'
          ? 'Repository not found. Check the name. If it is private, add a GITHUB_TOKEN on the server (see the README).'
          : 'Repository not found, or the server token cannot read it. Check the name and the token permissions.',
      );
    }
    if (res.status === 401) return new GitHubError('auth', 'The server token was rejected by GitHub. Check GITHUB_TOKEN.');
    if (res.status === 403) return new GitHubError('auth', 'GitHub refused access to this repository.');
    let msg = `GitHub answered ${res.status}.`;
    try {
      const j = (await res.json()) as { message?: string };
      if (j?.message) msg = `GitHub: ${j.message}`;
    } catch {
      /* not JSON */
    }
    return new GitHubError('http', msg);
  }

  async get<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
    return (await this.raw(this.url(path, params))).body as T;
  }

  /** Follow rel="next" links up to maxPages. */
  async paginate<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T[]> {
    const out: T[] = [];
    let next: string | null = this.url(path, { per_page: 100, ...params });
    for (let page = 0; next && page < this.maxPages; page++) {
      const r: { body: unknown; link: string | null } = await this.raw(next);
      out.push(...(r.body as T[]));
      next = nextLink(r.link);
      if (next && next.startsWith(`${DIRECT}/`) && this.mode === 'server') next = next.replace(`${DIRECT}/`, `${PROXY}/`);
    }
    return out;
  }
}

/** Extract the rel="next" URL from a Link header. */
export function nextLink(link: string | null): string | null {
  if (!link) return null;
  for (const part of link.split(',')) {
    const m = part.match(/<([^>]+)>\s*;\s*rel="([^"]+)"/);
    if (m && m[2] === 'next') return m[1];
  }
  return null;
}

/** Accepts "owner/name" or a github.com URL. Returns null if the format is wrong. */
export function parseRepo(input: string): { owner: string; name: string } | null {
  const s = input.trim().replace(/\.git$/, '').replace(/\/+$/, '');
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)/i) ?? s.match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)$/);
  if (!m) return null;
  const owner = m[1];
  const name = m[2];
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(name)) return null;
  return { owner, name };
}

export interface ServerStatus {
  available: boolean;
  tokenAvailable: boolean;
}

/** Ask our server whether it is running and holds a token. Never throws. */
export async function detectServer(f: typeof fetch = (...a) => fetch(...a), timeoutMs = 1500): Promise<ServerStatus> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await f(`${PROXY}/status`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return { available: false, tokenAvailable: false };
    const j = (await res.json()) as { tokenAvailable?: boolean };
    return { available: true, tokenAvailable: Boolean(j.tokenAvailable) };
  } catch {
    return { available: false, tokenAvailable: false };
  }
}

/** Use the server only when it can add something (a token); otherwise go direct. */
export function chooseMode(status: ServerStatus): ConnectionMode {
  return status.available && status.tokenAvailable ? 'server' : 'direct';
}
