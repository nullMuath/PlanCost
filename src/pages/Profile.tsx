import { useMemo, useState } from 'react';
import { useAiSource } from '../ai/client';
import { LOC_PER_FP, computeProject } from '../engine';
import { pushLocalProjectsToCloud, signOut, syncCloudNow, useAuth } from '../data/auth';
import { ACTION_LABELS, clearLocalHistory, useWorkHistory, type WorkAction } from '../data/history';
import { AVATAR_COLOURS, ROLES, TEAM_SKILLS, createProfile, deleteProfile, switchProfile, updateProfile, useProfiles, type Profile, type TeamSkill, type Theme } from '../data/profiles';
import { getSavedProjects, hiddenSampleCount, restoreSamples, useProjects } from '../data/store';
import { projectPath } from '../router';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/icons';
import { money, num } from '../components/format';
import { Card, KpiCard, NumberField, Segmented, StatusBadge } from '../components/ui';
import { toast } from '../components/uiState';
import { timeAgo } from '../github/tracking';

export function ProfilePage() {
  const { profiles, active } = useProfiles();
  const auth = useAuth();
  const [creating, setCreating] = useState(false);

  if (profiles.length === 0 || creating)
    return (
      <div className="page">
        {!auth.user && <CloudPromptBanner configured={auth.configured} />}
        <CreateProfile first={profiles.length === 0} onDone={() => setCreating(false)} />
      </div>
    );
  if (active.id === 'guest')
    return (
      <div className="page">
        {!auth.user && <CloudPromptBanner configured={auth.configured} />}
        <div className="card empty">
          <h2>Who is working?</h2>
          <p className="muted">Pick a local profile, or sign in with Supabase to sync your workspace.</p>
          <div className="row">
            {profiles.map((p) => (
              <button key={p.id} className="btn" onClick={() => switchProfile(p.id)}>
                <Avatar profile={p} size="sm" /> {p.name}
              </button>
            ))}
            <a className="btn btn-primary" href="#/login">
              Sign in with Supabase
            </a>
          </div>
        </div>
      </div>
    );
  return <Settings key={active.id} profile={active} others={profiles.filter((p) => p.id !== active.id)} onCreate={() => setCreating(true)} />;
}

function CloudPromptBanner({ configured }: { configured: boolean }) {
  return (
    <div className="card row spread" style={{ gap: 16 }}>
      <div>
        <h3>Save your projects &amp; work history in the cloud</h3>
        <p className="muted small" style={{ marginTop: 3 }}>
          {configured
            ? 'Sign in with your Supabase account to sync estimates, check-ins, and PDF report history across devices.'
            : 'Supabase login is ready — configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable cloud sync.'}
        </p>
      </div>
      <a className="btn btn-primary" href="#/login">
        {configured ? 'Sign in / Create account' : 'Supabase sign-in setup'}
      </a>
    </div>
  );
}

function CreateProfile({ first, onDone }: { first: boolean; onDone: () => void }) {
  const { profiles } = useProfiles();
  const [name, setName] = useState('');
  const [role, setRole] = useState(ROLES[0]);
  const [organization, setOrganization] = useState('');
  const [colour, setColour] = useState(profiles.length % AVATAR_COLOURS.length);
  const [skill, setSkill] = useState<TeamSkill>('steady');
  return (
    <Card>
      <form
        className="stack-lg"
        style={{ maxWidth: 560 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const p = createProfile({ name: name.trim(), role, organization: organization.trim(), colour, teamSkill: skill });
          toast(`Welcome, ${p.name}`);
          onDone();
        }}
      >
        <div className="row" style={{ gap: 20, flexWrap: 'nowrap' }}>
          <Avatar profile={{ name: name || '?', colour }} size="lg" />
          <div>
            <h1>{first ? 'Create a local profile' : 'Add a local profile'}</h1>
            <p className="muted">Your name and organization appear on progress check-ins and PDF reports, and your defaults pre-fill new estimates.</p>
          </div>
        </div>
        <div className="field">
          <label htmlFor="p-name">Full name</label>
          <input id="p-name" className="input" required maxLength={60} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid grid-2">
          <RoleField value={role} onChange={setRole} />
          <div className="field">
            <label htmlFor="p-org">Organization / Team</label>
            <input id="p-org" className="input" maxLength={80} placeholder="Optional" value={organization} onChange={(e) => setOrganization(e.target.value)} />
          </div>
        </div>
        <ColourField value={colour} onChange={setColour} />
        <div className="field">
          <span className="label">How experienced is your team?</span>
          <SkillField value={skill} onChange={setSkill} />
        </div>
        <div className="row">
          <button className="btn btn-primary" disabled={!name.trim()}>
            Create profile
          </button>
          {!first && (
            <button type="button" className="btn btn-ghost" onClick={onDone}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </Card>
  );
}

function RoleField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="p-role">Role</label>
      <select id="p-role" className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {ROLES.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
    </div>
  );
}

const COLOUR_NAMES = ['Blueprint Cobalt', 'Warm Brass', 'Deep Graphite', 'Forest Green', 'Signal Vermilion', 'Slate'];
function ColourField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="field">
      <span className="label">Avatar colour</span>
      <div className="row" role="group" aria-label="Avatar colour" style={{ gap: 8 }}>
        {AVATAR_COLOURS.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={COLOUR_NAMES[i] ?? `Colour ${i + 1}`}
            aria-pressed={i === value}
            onClick={() => onChange(i)}
            style={{ width: 40, height: 40, borderRadius: '50% 50% 50% 9px', border: 0, background: c, cursor: 'pointer', boxShadow: i === value ? '0 0 0 3px var(--surface), 0 0 0 6px var(--maybe)' : undefined }}
          />
        ))}
      </div>
    </div>
  );
}

function SkillField({ value, onChange }: { value: TeamSkill; onChange: (v: TeamSkill) => void }) {
  return <Segmented label="Team experience" value={value} onChange={onChange} options={(Object.keys(TEAM_SKILLS) as TeamSkill[]).map((k) => ({ id: k, label: TEAM_SKILLS[k].label }))} />;
}

type HistoryFilter = 'all' | 'estimates' | 'progress' | 'reports';

function Settings({ profile, others, onCreate }: { profile: Profile; others: Profile[]; onCreate: () => void }) {
  const projects = useProjects();
  const auth = useAuth();
  const history = useWorkHistory();
  const { source, model } = useAiSource();
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [syncingLocal, setSyncingLocal] = useState(false);

  const set = (patch: Partial<Profile>) => updateProfile(profile.id, patch);
  const mine = projects.filter((p) => p.ownerId === profile.id);
  const estimates = useMemo(() => mine.map((p) => computeProject(p)), [mine]);
  const updates = projects.flatMap((p) => (p.checkins ?? []).filter((c) => c.by === profile.name).map((c) => ({ ...c, p }))).sort((a, b) => b.at.localeCompare(a.at));
  const localCount = getSavedProjects().length;

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return history;
    if (historyFilter === 'estimates') return history.filter((h) => h.action === 'created_estimate' || h.action === 'updated_estimate' || h.action === 'duplicated_project' || h.action === 'status_changed');
    if (historyFilter === 'progress') return history.filter((h) => h.action === 'logged_progress');
    return history.filter((h) => h.action === 'exported_report');
  }, [history, historyFilter]);

  const syncTone = auth.syncStatus === 'synced' ? 'good' : auth.syncStatus === 'error' ? 'bad' : auth.syncStatus === 'syncing' ? 'info' : 'neutral';
  const syncLabel =
    auth.user
      ? auth.syncStatus === 'syncing'
        ? 'Syncing…'
        : auth.syncStatus === 'synced'
          ? `Synced ${auth.lastSyncedAt ? timeAgo(auth.lastSyncedAt) : 'with Supabase'}`
          : auth.syncStatus === 'error'
            ? 'Sync error'
            : 'Connected to Supabase'
      : 'Local browser only';

  return (
    <div className="page">
      {/* PM Profile Header + Cloud Account Status */}
      <div className="row spread" style={{ gap: 20 }}>
        <div className="row" style={{ gap: 20 }}>
          <Avatar profile={profile} size="lg" />
          <div>
            <div className="row" style={{ gap: 10 }}>
              <h1>{profile.name}</h1>
              <StatusBadge tone={syncTone}>{syncLabel}</StatusBadge>
            </div>
            <p className="muted" style={{ marginTop: 4 }}>
              {profile.role}
              {profile.organization ? ` · ${profile.organization}` : ''}
              {profile.department ? ` (${profile.department})` : ''}
              {auth.user?.email ? ` · ${auth.user.email}` : ''}
            </p>
          </div>
        </div>
        <div className="row">
          {auth.user ? (
            <>
              <button
                type="button"
                className="btn"
                disabled={auth.syncStatus === 'syncing'}
                onClick={async () => {
                  const res = await syncCloudNow();
                  toast(res.ok ? 'Workspace synced with Supabase' : (res.error ?? 'Sync failed'));
                }}
              >
                {auth.syncStatus === 'syncing' ? 'Syncing…' : 'Sync now'}
              </button>
              {localCount > 0 && (
                <button
                  type="button"
                  className="btn"
                  disabled={syncingLocal}
                  onClick={async () => {
                    setSyncingLocal(true);
                    try {
                      const n = await pushLocalProjectsToCloud();
                      toast(`Uploaded ${n} ${n === 1 ? 'project' : 'projects'} to Supabase`);
                    } catch (e) {
                      toast(e instanceof Error ? e.message : 'Upload failed');
                    } finally {
                      setSyncingLocal(false);
                    }
                  }}
                >
                  <Icon name="upload" /> Push local ({localCount})
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-danger"
                onClick={async () => {
                  await signOut();
                  toast('Signed out of Supabase');
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <a className="btn btn-primary" href="#/login">
              Sign in with Supabase
            </a>
          )}
        </div>
      </div>

      {auth.syncError && (
        <div className="notice" role="alert">
          <strong>Supabase sync notice:</strong> {auth.syncError}
        </div>
      )}

      {/* Portfolio KPIs */}
      <div className="figures">
        <KpiCard label="Your projects" value={mine.length} sub={`${projects.length} total in workspace`} />
        <KpiCard label="Work estimated" value={`${num(estimates.reduce((a, e) => a + e.final.value.effort, 0), 0)} PM`} sub="Person-months" />
        <KpiCard label="Portfolio P50 cost" value={money(estimates.reduce((a, e) => a + e.simulation.p50, 0), true)} sub="Most likely total" />
        <KpiCard label="Work history" value={history.length} sub={history[0] ? `Last activity ${timeAgo(history[0].createdAt)}` : updates[0] ? `Last check-in ${timeAgo(updates[0].at)}` : 'No activity yet'} />
      </div>

      {/* PM Identity & Defaults */}
      <div className="grid grid-2">
        <Card>
          <h2>Project manager profile</h2>
          <div className="stack" style={{ marginTop: 14 }}>
            <div className="field">
              <label htmlFor="s-name">Full name</label>
              <TextBlurInput id="s-name" key={`n-${profile.id}`} value={profile.name} onSave={(name) => name && set({ name })} />
            </div>
            <div className="grid grid-2">
              <RoleField value={profile.role} onChange={(role) => set({ role })} />
              <div className="field">
                <label htmlFor="s-org">Organization</label>
                <TextBlurInput id="s-org" key={`o-${profile.id}`} value={profile.organization ?? ''} placeholder="Company or studio" onSave={(organization) => set({ organization })} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="s-dept">Department / Program</label>
              <TextBlurInput id="s-dept" key={`d-${profile.id}`} value={profile.department ?? ''} placeholder="e.g. Platform Engineering, PMO" onSave={(department) => set({ department })} />
            </div>
            <div className="field">
              <label htmlFor="s-bio">Short bio / Sign-off note</label>
              <TextBlurInput id="s-bio" key={`b-${profile.id}`} value={profile.bio ?? ''} placeholder="Shown on executive reports and team handoffs" onSave={(bio) => set({ bio })} />
            </div>
            <ColourField value={profile.colour} onChange={(colour) => set({ colour })} />
          </div>
        </Card>

        <Card>
          <h2>Defaults for new estimates</h2>
          <div className="stack" style={{ marginTop: 14 }}>
            <NumberField label="Default labour rate" suffix="$ per person-month" value={profile.rate} min={1} step={500} onChange={(rate) => rate > 0 && set({ rate })} />
            <div className="field">
              <label htmlFor="s-lang">Primary language</label>
              <select id="s-lang" className="input" value={profile.language} onChange={(e) => set({ language: e.target.value })}>
                {Object.keys(LOC_PER_FP).map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <span className="label">Default team experience</span>
              <SkillField value={profile.teamSkill} onChange={(teamSkill) => set({ teamSkill })} />
            </div>
            <div className="field" style={{ paddingTop: 6 }}>
              <span className="label">Appearance</span>
              <Segmented<Theme>
                label="Theme"
                value={profile.theme}
                onChange={(theme) => set({ theme })}
                options={[
                  { id: 'light', label: 'Light (Studio Bone)' },
                  { id: 'dark', label: 'Dark (Graphite)' },
                  { id: 'system', label: 'Match device' },
                ]}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Active Projects owned by this user */}
      {mine.length > 0 && (
        <Card>
          <div className="card-head">
            <div>
              <h2>Projects you are working on</h2>
              <p className="muted small">Synced automatically when signed in with Supabase.</p>
            </div>
            <a className="btn btn-primary btn-sm" href="#/new">
              <Icon name="plus" /> New estimate
            </a>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th className="num">P50 cost</th>
                  <th className="num">P80 cost</th>
                  <th className="num">Duration</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {mine.map((p, i) => (
                  <tr key={p.id}>
                    <td>
                      <a href={projectPath(p.id)} style={{ fontWeight: 620 }}>
                        {p.name}
                      </a>
                      {p.updatedAt && <div className="small muted">Updated {timeAgo(p.updatedAt)}</div>}
                    </td>
                    <td>{p.status}</td>
                    <td className="num">{money(estimates[i].simulation.p50, true)}</td>
                    <td className="num">{money(estimates[i].simulation.p80, true)}</td>
                    <td className="num">{num(estimates[i].duration)} mo</td>
                    <td className="num">
                      <a className="btn btn-ghost btn-sm" href={projectPath(p.id, 'report')}>
                        PDF Report
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Work History Audit Trail */}
      <Card>
        <div className="card-head">
          <div>
            <h2>Work history</h2>
            <p className="muted small">Chronological audit trail of estimates, progress updates, status changes, and exported reports.</p>
          </div>
          <div className="card-actions">
            <Segmented<HistoryFilter>
              label="Filter work history"
              value={historyFilter}
              onChange={setHistoryFilter}
              options={[
                { id: 'all', label: 'All' },
                { id: 'estimates', label: 'Estimates' },
                { id: 'progress', label: 'Progress' },
                { id: 'reports', label: 'Reports' },
              ]}
            />
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="empty" style={{ padding: '26px 12px' }}>
            <p className="muted">No recorded work history in this category yet. Create an estimate, log progress, or export a PDF report to see it tracked here.</p>
          </div>
        ) : (
          <ul className="history-list">
            {filteredHistory.slice(0, 25).map((item) => (
              <li key={item.id} className="history-item">
                <div className="history-head">
                  <span className={`history-tag tag-${item.action}`}>{ACTION_LABELS[item.action as WorkAction] ?? item.action}</span>
                  {item.projectId ? (
                    <a href={projectPath(item.projectId)} className="history-project">
                      {item.projectName}
                    </a>
                  ) : (
                    <span className="history-project">{item.projectName}</span>
                  )}
                  <span className="small muted" style={{ marginLeft: 'auto' }}>
                    {timeAgo(item.createdAt)}
                  </span>
                </div>
                <div className="history-body">
                  <span>{item.summary}</span>
                  {item.snapshot?.p50 && (
                    <span className="mono small muted">
                      P50 {money(item.snapshot.p50, true)}
                      {item.snapshot.duration ? ` · ${item.snapshot.duration} mo` : ''}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {history.length > 0 && !auth.user && (
          <div className="row" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                clearLocalHistory();
                toast('Cleared local work history');
              }}
            >
              Clear local history
            </button>
          </div>
        )}
      </Card>

      {/* AI Assistant & Device Settings */}
      <div className="grid grid-2">
        <Card>
          <h2>AI Assistant</h2>
          <div className="stack" style={{ marginTop: 14 }}>
            <Segmented
              label="Assistant"
              value={profile.ai}
              onChange={(ai) => set({ ai })}
              options={[
                { id: 'auto', label: model ? `Use ${model.name}` : 'AI when available' },
                { id: 'builtin', label: 'Built-in only' },
              ]}
            />
            <p className="small muted">
              {source === 'model'
                ? `${model!.name} is on. Requirements text and project figures are sent to ${model!.company} when you ask for suggestions.`
                : model
                  ? `Nothing leaves this device. ${model.name} is available if you switch it on.`
                  : 'The server has no AI key, so the built-in rules answer. Nothing leaves this device.'}
            </p>
          </div>
        </Card>

        <Card>
          <h2>Profiles on this device</h2>
          <div className="row" style={{ marginTop: 14 }}>
            {others.map((p) => (
              <button key={p.id} className="btn" onClick={() => switchProfile(p.id)}>
                <Avatar profile={p} size="sm" /> Switch to {p.name}
              </button>
            ))}
            <button className="btn" onClick={onCreate}>
              <Icon name="plus" /> Add local profile
            </button>
            {hiddenSampleCount() > 0 && (
              <button
                className="btn"
                onClick={() => {
                  restoreSamples();
                  toast('Sample projects restored');
                }}
              >
                Restore sample projects
              </button>
            )}
            {!profile.cloudBacked && (
              <button
                className="btn btn-ghost btn-danger"
                onClick={() => {
                  if (confirm(`Delete the local profile “${profile.name}”? Projects stay on this device.`)) deleteProfile(profile.id);
                }}
              >
                <Icon name="trash" /> Delete local profile
              </button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

/** Saves when the field loses focus, avoiding noisy cloud writes on every keystroke. */
function TextBlurInput({ id, value, placeholder, onSave }: { id: string; value: string; placeholder?: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <input
      id={id}
      className="input"
      maxLength={120}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        const v = text.trim();
        if (v !== value) onSave(v);
        else setText(value);
      }}
    />
  );
}
