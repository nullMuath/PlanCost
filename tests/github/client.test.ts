import { describe, expect, it, vi } from 'vitest';
import { GitHubClient, GitHubError, chooseMode, detectServer, nextLink, parseRepo } from '../../src/github/client';
import { fetchSnapshot, mapIssue } from '../../src/github/sync';

type Reply = { status: number; body?: unknown; headers?: Record<string, string> };

/** Fake fetch: no network. Routes by URL substring, replies in order per route. */
function fakeFetch(routes: Record<string, Reply[]>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, headers: (init?.headers ?? {}) as Record<string, string> });
    const key = Object.keys(routes).find((k) => u.includes(k));
    if (!key) return new Response('{"message":"Not Found"}', { status: 404 });
    const list = routes[key];
    const r = list.length > 1 ? list.shift()! : list[0];
    return new Response(r.status === 304 || r.status === 202 ? null : JSON.stringify(r.body ?? {}), { status: r.status, headers: r.headers });
  });
  return { f: f as unknown as typeof fetch, calls };
}

const noSleep = async () => {};

describe('parseRepo', () => {
  it('accepts owner/name and URLs', () => {
    expect(parseRepo('octo/hello-world')).toEqual({ owner: 'octo', name: 'hello-world' });
    expect(parseRepo('https://github.com/octo/hello.js.git')).toEqual({ owner: 'octo', name: 'hello.js' });
    expect(parseRepo('github.com/octo/x/tree/main')).toEqual({ owner: 'octo', name: 'x' });
  });
  it('rejects bad input', () => {
    expect(parseRepo('octo')).toBeNull();
    expect(parseRepo('a b/c')).toBeNull();
    expect(parseRepo('https://gitlab.com/o/r')).toBeNull();
  });
});

describe('nextLink', () => {
  it('finds rel="next"', () => {
    expect(nextLink('<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=5>; rel="last"')).toBe('https://api.github.com/x?page=2');
    expect(nextLink('<https://api.github.com/x?page=1>; rel="prev"')).toBeNull();
    expect(nextLink(null)).toBeNull();
  });
});

describe('GitHubClient', () => {
  it('direct mode calls api.github.com; server mode calls the proxy', () => {
    expect(new GitHubClient({ mode: 'direct' }).url('repos/o/r', { a: 1 })).toBe('https://api.github.com/repos/o/r?a=1');
    expect(new GitHubClient({ mode: 'server' }).url('repos/o/r')).toBe('/api/github/repos/o/r');
  });

  it('follows pagination', async () => {
    const { f } = fakeFetch({
      'page=2': [{ status: 200, body: [3] }],
      'repos/o/r/commits': [{ status: 200, body: [1, 2], headers: { link: '<https://api.github.com/repos/o/r/commits?per_page=100&page=2>; rel="next"' } }],
    });
    const c = new GitHubClient({ mode: 'direct', fetch: f });
    expect(await c.paginate('repos/o/r/commits')).toEqual([1, 2, 3]);
  });

  it('sends If-None-Match and reuses the cached body on 304', async () => {
    const { f, calls } = fakeFetch({ 'repos/o/r': [{ status: 200, body: { a: 1 }, headers: { etag: '"abc"' } }, { status: 304 }] });
    const c = new GitHubClient({ mode: 'direct', fetch: f });
    expect(await c.get('repos/o/r')).toEqual({ a: 1 });
    expect(await c.get('repos/o/r')).toEqual({ a: 1 });
    expect(calls[1].headers['If-None-Match']).toBe('"abc"');
  });

  it('retries /stats endpoints while GitHub answers 202', async () => {
    const { f, calls } = fakeFetch({ 'stats/code_frequency': [{ status: 202 }, { status: 202 }, { status: 200, body: [[1, 2, -1]] }] });
    const c = new GitHubClient({ mode: 'direct', fetch: f, sleep: noSleep });
    expect(await c.get('repos/o/r/stats/code_frequency')).toEqual([[1, 2, -1]]);
    expect(calls).toHaveLength(3);
  });

  it('gives up with a friendly "computing" error', async () => {
    const { f } = fakeFetch({ 'stats/': [{ status: 202 }] });
    const c = new GitHubClient({ mode: 'direct', fetch: f, sleep: noSleep, statsRetries: 2 });
    await expect(c.get('repos/o/r/stats/code_frequency')).rejects.toMatchObject({ kind: 'computing' });
  });

  it('turns rate limits into a message with the reset time', async () => {
    const reset = Math.floor(Date.now() / 1000) + 600;
    const { f } = fakeFetch({ 'repos/o/r': [{ status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } }] });
    const c = new GitHubClient({ mode: 'direct', fetch: f });
    const err = (await c.get('repos/o/r').catch((e) => e)) as GitHubError;
    expect(err.kind).toBe('rate-limit');
    expect(err.resetAt!.getTime()).toBe(reset * 1000);
    expect(err.message).toMatch(/resets at .* \(in about 10 minutes\)/);
    expect(err.message).toMatch(/60 requests per hour/);
  });

  it('explains 404s, mentioning private repos without a token', async () => {
    const { f } = fakeFetch({});
    const err = (await new GitHubClient({ mode: 'direct', fetch: f }).get('repos/o/missing').catch((e) => e)) as GitHubError;
    expect(err.kind).toBe('not-found');
    expect(err.message).toMatch(/private/);
  });

  it('reports network failures', async () => {
    const f = (async () => {
      throw new TypeError('offline');
    }) as unknown as typeof fetch;
    await expect(new GitHubClient({ mode: 'direct', fetch: f }).get('repos/o/r')).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('server detection', () => {
  it('uses the server only when it has a token', async () => {
    const withToken = fakeFetch({ '/api/github/status': [{ status: 200, body: { ok: true, tokenAvailable: true } }] });
    expect(chooseMode(await detectServer(withToken.f))).toBe('server');
    const noToken = fakeFetch({ '/api/github/status': [{ status: 200, body: { ok: true, tokenAvailable: false } }] });
    expect(chooseMode(await detectServer(noToken.f))).toBe('direct');
    const down = (async () => {
      throw new TypeError('refused');
    }) as unknown as typeof fetch;
    expect(await detectServer(down)).toEqual({ available: false, tokenAvailable: false });
  });
});

describe('fetchSnapshot', () => {
  it('maps API responses and drops pull requests from issues', async () => {
    const { f } = fakeFetch({
      'stats/code_frequency': [{ status: 200, body: [[Date.parse('2026-01-04T00:00:00Z') / 1000, 100, -10]] }],
      '/languages': [{ status: 200, body: { TypeScript: 4000 } }],
      '/commits': [{ status: 200, body: [{ commit: { author: { date: '2026-01-05T00:00:00Z', name: 'X' } }, author: { login: 'x' } }] }],
      '/issues': [
        {
          status: 200,
          body: [
            { number: 1, title: 'a', created_at: '2026-01-05T00:00:00Z', closed_at: null, state: 'open', labels: [{ name: 'size:M' }], milestone: { title: 'M1' } },
            { number: 2, title: 'pr', created_at: '2026-01-05T00:00:00Z', closed_at: null, state: 'open', labels: [], milestone: null, pull_request: {} },
          ],
        },
      ],
      '/pulls': [{ status: 200, body: [{ merged_at: '2026-01-06T00:00:00Z' }, { merged_at: null }, { merged_at: '2025-01-01T00:00:00Z' }] }],
      'repos/o/r': [{ status: 200, body: { full_name: 'o/r', created_at: '2026-01-05T00:00:00Z', default_branch: 'main', private: false, visibility: 'public', html_url: 'https://github.com/o/r' } }],
    });
    const s = await fetchSnapshot(new GitHubClient({ mode: 'direct', fetch: f }), 'o', 'r', '2026-01-05T00:00:00Z', new Date('2026-01-10T00:00:00Z'));
    expect(s.repo.fullName).toBe('o/r');
    expect(s.issues).toHaveLength(1);
    expect(s.issues[0]).toMatchObject({ labels: ['size:M'], milestone: 'M1' });
    expect(s.commits).toEqual([{ date: '2026-01-05T00:00:00Z', author: 'x' }]);
    expect(s.mergedPulls).toEqual(['2026-01-06T00:00:00Z']);
    expect(s.codeFrequency).toHaveLength(1);
    expect(s.fetchedAt).toBe('2026-01-10T00:00:00.000Z');
  });
  it('mapIssue handles string labels', () => {
    expect(mapIssue({ number: 1, title: 't', created_at: 'x', closed_at: null, state: 'open', labels: ['bug'], milestone: null })!.labels).toEqual(['bug']);
  });
});
