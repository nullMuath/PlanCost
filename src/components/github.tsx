import { useEffect, useId, useRef, useState } from 'react';
import type { CompletionMethod, ProjectInput } from '../engine';
import { GitHubClient, chooseMode, detectServer, parseRepo, type ServerStatus } from '../github/client';
import { fetchRepoMeta } from '../github/sync';
import {
  DEFAULT_EXCLUDED_LANGUAGES,
  DEMO_REPO,
  disconnect,
  getTracking,
  loadDemoSnapshot,
  setTracking,
  syncProject,
  timeAgo,
  type GithubSettings,
  type SyncCache,
  type TrackingConfig,
} from '../github/tracking';
import { StatusBadge } from './ui';
import { mark, say, tr } from '../i18n';

const METHODS: { id: CompletionMethod; label: string; hint: string }[] = [
  { id: 'auto', label: mark('Automatic'), hint: mark('Issues if the repo has 10 or more, otherwise size') },
  { id: 'issues', label: mark('Issues'), hint: mark('Closed / total, weighted by size or story-point labels') },
  { id: 'milestones', label: mark('Milestones'), hint: mark('Each milestone weighted by its number of issues') },
  { id: 'size', label: mark('Size'), hint: mark('Actual KLOC / estimated KLOC (max 95% until finished)') },
];

export function TrackingChip({ config, cache }: { config: TrackingConfig; cache?: SyncCache }) {
  if (config.source !== 'github') return <StatusBadge tone="neutral">{say('Manual tracking')}</StatusBadge>;
  const label = config.demo ? say('{0} (demo)', DEMO_REPO) : config.repo;
  return (
    <StatusBadge tone="info">{say('GitHub: {0}, {1}', label, cache ? say('synced {0}', timeAgo(cache.syncedAt)) : say('not synced yet'))}
    </StatusBadge>
  );
}

function toDateInput(iso: string): string {
  return iso.slice(0, 10);
}

/** Dialog to choose the tracking source and connect a repository. */
export function TrackingDialog({ project, open, onClose }: { project: ProjectInput; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const current = getTracking(project.id);
  const [source, setSource] = useState<'manual' | 'github'>(current.source);
  const [demo, setDemo] = useState(current.source === 'github' ? current.demo : false);
  const [repo, setRepo] = useState(current.source === 'github' && !current.demo ? current.repo : '');
  const [startDate, setStartDate] = useState(current.source === 'github' ? toDateInput(current.startDate) : '');
  const [method, setMethod] = useState<CompletionMethod>(current.source === 'github' ? current.method : 'auto');
  const [hours, setHours] = useState(current.source === 'github' ? current.hoursPerWeek : 20);
  const [excluded, setExcluded] = useState<string[]>(current.source === 'github' ? current.excludedLanguages : DEFAULT_EXCLUDED_LANGUAGES);
  const [languages, setLanguages] = useState<string[]>([]);
  const [server, setServer] = useState<ServerStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<string | null>(current.source === 'github' ? current.repo : null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (open) detectServer().then(setServer);
  }, [open]);

  /** Validate the repo; returns its creation date (yyyy-mm-dd) or null on failure. */
  async function checkRepo(useDemo = demo): Promise<string | null> {
    setError(null);
    if (useDemo) {
      const s = await loadDemoSnapshot();
      setLanguages(Object.keys(s.languages));
      const created = toDateInput(s.repo.createdAt);
      setStartDate((d) => d || created);
      setChecked(DEMO_REPO);
      return created;
    }
    const parsed = parseRepo(repo);
    if (!parsed) {
      setError(say('Use owner/name (for example octocat/hello-world) or a github.com URL.'));
      return null;
    }
    setChecking(true);
    try {
      const client = new GitHubClient({ mode: chooseMode(server ?? (await detectServer())) });
      const meta = await fetchRepoMeta(client, parsed.owner, parsed.name);
      const langs = await client.get<Record<string, number>>(`repos/${parsed.owner}/${parsed.name}/languages`);
      setLanguages(Object.keys(langs));
      const created = toDateInput(meta.createdAt);
      setStartDate((d) => d || created);
      setChecked(`${parsed.owner}/${parsed.name}`);
      return created;
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : say('Could not check the repository.'));
      return null;
    } finally {
      setChecking(false);
    }
  }

  async function save() {
    if (source === 'manual') {
      if (current.source === 'github') disconnect(project.id);
      onClose();
      return;
    }
    const parsed = parseRepo(repo);
    const alreadyChecked = checked && checked === (demo ? DEMO_REPO : `${parsed?.owner}/${parsed?.name}`);
    const created = alreadyChecked ? startDate : await checkRepo();
    if (created === null) return;
    const start = startDate || created;
    if (!start) {
      setError(say('Choose a project start date.'));
      return;
    }
    const settings: GithubSettings = {
      repo: demo ? DEMO_REPO : `${parsed!.owner}/${parsed!.name}`,
      demo,
      startDate: new Date(`${start}T00:00:00Z`).toISOString(),
      method,
      hoursPerWeek: hours,
      excludedLanguages: excluded,
      finished: current.source === 'github' ? current.finished : false,
    };
    setTracking(project.id, { source: 'github', ...settings });
    onClose();
    void syncProject(project.id);
  }

  const tokenNote = demo
    ? say('Offline demo: no network needed.')
    : server === null
      ? say('Checking for the server…')
      : server.tokenAvailable
        ? say('Server token available: private repositories can be read.')
        : say('No server token: public repositories only, limited to 60 GitHub requests per hour.');

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={`${id}-title`} onClose={onClose} onCancel={onClose}>
      <form
        method="dialog"
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="row spread">
          <h2 id={`${id}-title`}>{say('Tracking source')}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={say('Close')}>
            ✕
          </button>
        </div>
        <p className="muted small">{say('The estimate never changes here. Tracking only decides where progress comes from.')}</p>
        <div className="filter" role="radiogroup" aria-label={say('Tracking source')} style={{ justifySelf: 'start' }}>
          {(['manual', 'github'] as const).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={source === s} aria-pressed={source === s} onClick={() => setSource(s)}>
              {s === 'manual' ? say('Manual') : say('GitHub')}
            </button>
          ))}
        </div>

        {source === 'manual' ? (
          <p className="small">{say('Set months elapsed, % complete and money spent with the sliders on the timeline.{0}', current.source === 'github' && say(' Saving disconnects GitHub and forgets the synced data; the estimate stays.'))}
          </p>
        ) : (
          <>
            <label className="row small" style={{ gap: 8 }}>
              <input
                type="checkbox"
                checked={demo}
                onChange={(e) => {
                  setDemo(e.target.checked);
                  setChecked(null);
                  setStartDate('');
                  setLanguages([]);
                  if (e.target.checked) void checkRepo(true);
                }}
              />{say('Use the demo repository (offline sample data)')}</label>
            {!demo && (
              <div className="field">
                <label htmlFor={`${id}-repo`}>{say('Repository')}</label>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input
                    id={`${id}-repo`}
                    dir="ltr"
                    className="input"
                    placeholder={say('owner/name or https://github.com/owner/name')}
                    value={repo}
                    onChange={(e) => {
                      setRepo(e.target.value);
                      setChecked(null);
                    }}
                  />
                  <button type="button" className="btn" onClick={() => void checkRepo()} disabled={checking || !repo.trim()}>
                    {checking ? say('Checking…') : say('Check')}
                  </button>
                </div>
              </div>
            )}
            <p className="small muted" role="status">
              {tokenNote}
            </p>
            {checked && !error && <StatusBadge tone="good">{say('Found {0}', checked)}</StatusBadge>}
            {error && (
              <p className="notice" role="alert">
                {error}
              </p>
            )}
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor={`${id}-start`}>{say('Project start date')}</label>
                <input id={`${id}-start`} className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                <span className="small muted">{say('Defaults to the repository\'s creation date.')}</span>
              </div>
              <div className="field">
                <label htmlFor={`${id}-hours`}>{say('Hours per contributor per week')}</label>
                <input id={`${id}-hours`} className="input num" type="number" min={1} max={80} value={hours} onChange={(e) => setHours(Math.max(1, Number(e.target.value) || 1))} />
                <span className="small muted">{say('Used to approximate actual cost.')}</span>
              </div>
            </div>
            <div className="field">
              <label htmlFor={`${id}-method`}>{say('How to measure % complete')}</label>
              <select id={`${id}-method`} className="input" value={method} onChange={(e) => setMethod(e.target.value as CompletionMethod)}>
                {METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {tr(m.label)}: {tr(m.hint)}
                  </option>
                ))}
              </select>
            </div>
            <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label">{say('Languages not counted as code size')}</legend>
              <div className="row small">
                {[...new Set([...languages, ...excluded])].map((l) => (
                  <label key={l} className="row" style={{ gap: 4 }}>
                    <input type="checkbox" checked={excluded.includes(l)} onChange={(e) => setExcluded((x) => (e.target.checked ? [...x, l] : x.filter((y) => y !== l)))} />
                    {l}
                  </label>
                ))}
              </div>
              {languages.length === 0 && <span className="small muted">{say('Check the repository to list its languages.')}</span>}
            </fieldset>
          </>
        )}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {current.source === 'github' && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                disconnect(project.id);
                onClose();
              }}
            >{say('Disconnect')}</button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>{say('Cancel')}</button>
          <button type="submit" className="btn btn-primary" disabled={checking || (source === 'github' && !demo && !repo.trim())}>
            {source === 'manual' ? say('Use manual tracking') : current.source === 'github' ? say('Save and sync') : say('Connect')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
