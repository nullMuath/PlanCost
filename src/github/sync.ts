/** Fetch a repository snapshot (the shape the engine's GitHub metrics expect). */
import type { CommitInfo, IssueInfo, RepoSnapshot } from '../engine';
import { GitHubClient, GitHubError } from './client';

interface ApiRepo {
  full_name: string;
  created_at: string;
  default_branch: string;
  visibility?: 'public' | 'private' | 'internal';
  private: boolean;
  html_url: string;
}
interface ApiCommit {
  commit: { author: { date: string; name?: string } | null; committer?: { date: string } | null };
  author: { login: string } | null;
}
interface ApiIssue {
  number: number;
  title: string;
  created_at: string;
  closed_at: string | null;
  state: 'open' | 'closed';
  labels: (string | { name?: string })[];
  milestone: { title: string } | null;
  pull_request?: unknown;
}
interface ApiPull {
  merged_at: string | null;
}

export function mapCommit(c: ApiCommit): CommitInfo | null {
  const date = c.commit.author?.date ?? c.commit.committer?.date;
  if (!date) return null;
  return { date, author: c.author?.login ?? c.commit.author?.name ?? 'unknown' };
}

export function mapIssue(i: ApiIssue): IssueInfo | null {
  if (i.pull_request) return null; // the issues endpoint also returns pull requests
  return {
    number: i.number,
    title: i.title,
    createdAt: i.created_at,
    closedAt: i.closed_at,
    state: i.state,
    labels: i.labels.map((l) => (typeof l === 'string' ? l : (l.name ?? ''))).filter(Boolean),
    milestone: i.milestone?.title ?? null,
  };
}

export async function fetchRepoMeta(client: GitHubClient, owner: string, name: string) {
  const r = await client.get<ApiRepo>(`repos/${owner}/${name}`);
  return {
    fullName: r.full_name,
    createdAt: r.created_at,
    defaultBranch: r.default_branch,
    visibility: r.visibility ?? (r.private ? 'private' : 'public'),
    htmlUrl: r.html_url,
  } as RepoSnapshot['repo'];
}

/** Everything since the project start date. Code frequency failures degrade to the language-bytes fallback. */
export async function fetchSnapshot(client: GitHubClient, owner: string, name: string, sinceIso: string, now = new Date()): Promise<RepoSnapshot> {
  const base = `repos/${owner}/${name}`;
  const repo = await fetchRepoMeta(client, owner, name);
  const [languages, commitsRaw, issuesRaw, pullsRaw] = await Promise.all([
    client.get<Record<string, number>>(`${base}/languages`),
    client.paginate<ApiCommit>(`${base}/commits`, { since: sinceIso }),
    client.paginate<ApiIssue>(`${base}/issues`, { state: 'all', since: sinceIso }),
    client.paginate<ApiPull>(`${base}/pulls`, { state: 'closed', sort: 'updated', direction: 'desc' }),
  ]);
  let codeFrequency: RepoSnapshot['codeFrequency'] = [];
  try {
    const cf = await client.get<[number, number, number][] | Record<string, never>>(`${base}/stats/code_frequency`);
    codeFrequency = Array.isArray(cf) ? cf : [];
  } catch (e) {
    // Large repos or stats still computing: fall back to language bytes. Rate limits still surface.
    if (e instanceof GitHubError && (e.kind === 'rate-limit' || e.kind === 'network')) throw e;
  }
  const since = new Date(sinceIso).getTime();
  return {
    repo,
    languages,
    codeFrequency: codeFrequency.filter((w) => w[0] * 1000 + 7 * 86_400_000 > since),
    commits: commitsRaw.map(mapCommit).filter((c): c is CommitInfo => c !== null),
    issues: issuesRaw.map(mapIssue).filter((i): i is IssueInfo => i !== null),
    mergedPulls: pullsRaw.map((p) => p.merged_at).filter((d): d is string => !!d && new Date(d).getTime() >= since),
    fetchedAt: now.toISOString(),
  };
}
