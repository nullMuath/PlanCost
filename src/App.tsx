import { useEffect, useMemo } from 'react';
import { APP_NAME } from './config/app';
import { computeProject } from './engine';
import { useAuth, signOut } from './data/auth';
import { profileName, useProfiles, switchProfile, updateProfile } from './data/profiles';
import { useProjects } from './data/store';
import { useTrackingVersion, withLiveProgress } from './github/tracking';
import { navigate, projectPath, useRoute, type Route } from './router';
import { Assistant } from './components/Assistant';
import { Avatar } from './components/Avatar';
import { Icon } from './components/icons';
import { LangSwitch } from './components/LangSwitch';
import { Mark, Wordmark } from './components/Logo';
import { Palette } from './components/Palette';
import { Toasts } from './components/Toasts';
import { Menu, MenuItem } from './components/ui';
import { closeAssistant, openAssistant, setPalette, toast, useUi } from './components/uiState';
import { verdict } from './components/verdict';
import { Landing } from './pages/Landing';
import { LoginPage } from './pages/Login';
import { Projects } from './pages/Projects';
import { ProjectDetail } from './pages/ProjectDetail';
import { EditEstimate, NewEstimate } from './pages/NewEstimate';
import { Report } from './pages/Report';
import { Tools } from './pages/Tools';
import { Validation } from './pages/Validation';
import { ProfilePage } from './pages/Profile';
import { getLang, say, stripMarks, tr, useLang } from './i18n';

const routeProject = (r: Route) => (r.name === 'project' || r.name === 'edit' || r.name === 'report' ? (r.id ?? null) : null);

function pageTitle(route: Route, projectName?: string): string {
  if (route.name === 'landing') return stripMarks(say('{0} | Software Estimation & Economics', APP_NAME));
  if (route.name === 'login') return stripMarks(say('Sign in | {0}', APP_NAME));
  const titles: Record<Exclude<Route['name'], 'landing' | 'login'>, string> = {
    projects: say('Projects'),
    project: projectName ?? say('Project'),
    edit: projectName ? say('Edit {0}', projectName) : say('Edit estimate'),
    report: projectName ? say('Report: {0}', projectName) : say('Reports'),
    new: say('New estimate'),
    tools: say('Tools'),
    validation: say('Validation'),
    profile: say('Profile'),
  };
  return stripMarks(`${titles[route.name]} | ${APP_NAME}`);
}

export function App() {
  // A change of language redraws everything below, and nothing typed is lost.
  useLang();
  const route = useRoute();
  const ui = useUi();
  const projects = useProjects();
  const id = routeProject(route);
  const projectName = projects.find((p) => p.id === id)?.name;
  const title = pageTitle(route, projectName);

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!document.querySelector('dialog[open]')) setPalette(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >{say('Skip to content')}</a>
      {route.name === 'landing' ? (
        <Landing />
      ) : route.name === 'login' ? (
        <LoginPage />
      ) : (
        <>
          <div className={`shell ${ui.assistant.open ? 'with-assistant' : ''}`}>
            <MobileBar />
            <Rail route={route} />
            <div className="shell-content">
              <TopBar route={route} projectName={projectName} />
              <main id="main" tabIndex={-1}>
                {route.name === 'projects' && <Projects />}
                {route.name === 'project' && <ProjectDetail key={route.id} id={route.id} tab={route.tab} />}
                {route.name === 'report' && <Report id={route.id} />}
                {route.name === 'edit' && <EditEstimate key={route.id} id={route.id} />}
                {route.name === 'new' && <NewEstimate />}
                {route.name === 'tools' && <Tools tool={route.tool} />}
                {route.name === 'validation' && <Validation />}
                {route.name === 'profile' && <ProfilePage />}
              </main>
            </div>
          </div>
          <MobileNav route={route} />
          {ui.assistant.open && <Assistant />}
        </>
      )}
      {ui.palette && <Palette />}
      <Toasts />
    </>
  );
}

const current = (on: boolean) => (on ? ('page' as const) : undefined);
const toggleAssistant = (open: boolean, id: string | null) => (open ? closeAssistant() : openAssistant(id ?? undefined));

function Rail({ route }: { route: Route }) {
  const projects = useProjects();
  const tracking = useTrackingVersion();
  const id = routeProject(route);
  const tones = useMemo(
    () =>
      projects.map((p) => {
        const e = computeProject(p);
        const live = withLiveProgress(p, e);
        return verdict(live, live === p ? e : computeProject(live));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projects, tracking, getLang()],
  );
  return (
    <div className="rail">
      <a className="brand" href="#/" title={say('Go to the landing page')}>
        <Mark />
        <Wordmark />
      </a>
      <nav aria-label={say('Main')}>
        <a className="rail-link" href="#/projects" aria-current={current(route.name === 'projects')}>
          <Icon name="projects" />{' '}{say('Dashboard')}</a>
        <a className="rail-link" href="#/new" aria-current={current(route.name === 'new')}>
          <Icon name="plus" />{' '}{say('New estimate')}</a>
        <a className="rail-link" href="#/reports" aria-current={current(route.name === 'report')}>
          <Icon name="report" />{' '}{say('Reports')}</a>
        <a className="rail-link" href="#/tools" aria-current={current(route.name === 'tools')}>
          <Icon name="tools" />{' '}{say('Tools')}</a>
        <a className="rail-link" href="#/validation" aria-current={current(route.name === 'validation')}>
          <Icon name="check" />{' '}{say('Validation')}</a>
      </nav>
      <nav className="rail-projects" aria-label={say('Your projects')}>
        <h2>{say('Open a project')}</h2>
        <ul>
          {projects.map((p, i) => (
            <li key={p.id}>
              <a className="rail-link" href={projectPath(p.id)} aria-current={current(id === p.id)} title={`${p.name}: ${tones[i].badge}`}>
                <span className={`status-dot ${tones[i].tone}`} aria-hidden="true" />
                <span className="clip">{p.name}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

/** Sticky workspace top bar: breadcrumbs (with 1-click Home), quick search, assistant, and top-right profile menu. */
function TopBar({ route, projectName }: { route: Route; projectName?: string }) {
  const { assistant } = useUi();
  const auth = useAuth();
  const id = routeProject(route);

  const crumbs: { label: string; href?: string }[] =
    route.name === 'projects' ? [{ label: say('Dashboard') }] : [{ label: say('Dashboard'), href: '#/projects' }];
  if (route.name === 'project') {
    crumbs.push({ label: projectName ?? say('Project') });
  } else if (route.name === 'edit') {
    crumbs.push({ label: projectName ?? say('Project'), href: projectPath(route.id) });
    crumbs.push({ label: say('Edit estimate') });
  } else if (route.name === 'report') {
    crumbs.push({ label: say('Reports'), href: route.id ? '#/reports' : undefined });
    if (projectName) crumbs.push({ label: projectName });
  } else if (route.name === 'new') crumbs.push({ label: say('New estimate') });
  else if (route.name === 'tools') crumbs.push({ label: say('Tools') });
  else if (route.name === 'validation') crumbs.push({ label: say('Validation') });
  else if (route.name === 'profile') crumbs.push({ label: say('Profile & Work History') });

  const syncTone = auth.syncStatus === 'synced' ? 'good' : auth.syncStatus === 'error' ? 'bad' : 'warn';

  return (
    <header className="topbar no-print" aria-label={say('Workspace bar')}>
      <nav className="crumbs" aria-label={say('Breadcrumb')}>
        {crumbs.map((c, i) => (
          <span key={`${c.label}-${i}`} className="crumb">
            {i > 0 && <span className="crumb-sep" aria-hidden="true">/</span>}
            {c.href ? (
              <a href={c.href} className={i === 0 ? 'crumb-home' : ''}>
                {i === 0 && <Icon name="projects" />}
                <span>{c.label}</span>
              </a>
            ) : (
              <span aria-current="page" className="crumb-current">
                {i === 0 && <Icon name="projects" />} {c.label}
              </span>
            )}
          </span>
        ))}
      </nav>

      <div className="topbar-actions">
        <button type="button" className="topbar-search" aria-label={say('Search')} onClick={() => setPalette(true)}>
          <Icon name="search" />
          <span>{say('Search')}</span>
          <kbd>{say('Ctrl K')}</kbd>
        </button>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={assistant.open}
          aria-pressed={assistant.open}
          onClick={() => toggleAssistant(assistant.open, id)}
        >
          <Icon name="assistant" />{' '}{say('Assistant')}</button>

        <LangSwitch />

        {auth.user ? (
          <a href="#/profile" className={`sync-pill ${syncTone}`} title={auth.syncError ? tr(auth.syncError) : say('Cloud sync status')}>
            <span className="sync-dot" aria-hidden="true" />
            <span>{auth.syncStatus === 'syncing' ? say('Syncing…') : auth.syncStatus === 'error' ? say('Sync issue') : say('Synced')}</span>
          </a>
        ) : (
          <a className="btn btn-sm" href="#/login">{say('Sign in')}</a>
        )}

        <ProfileMenu />
      </div>
    </header>
  );
}

function ProfileMenu({ compact = false }: { compact?: boolean }) {
  const { profiles, active } = useProfiles();
  const auth = useAuth();
  const isDark = active.theme === 'dark';

  return (
    <div className="topbar-profile">
      <Menu
        label={say('Account menu: {0}', profileName(active))}
        buttonClass={compact ? 'profile-trigger compact' : 'profile-trigger'}
        trigger={
          <>
            <Avatar profile={active} size="sm" />
            {!compact && <span className="profile-trigger-name">{profileName(active)}</span>}
          </>
        }
      >
        <div className="menu-account-head">
          <strong>{profileName(active)}</strong>
          <small>{auth.user?.email ?? (active.role ? tr(active.role) : say('Local guest profile'))}</small>
        </div>
        <hr />
        <MenuItem icon="user" onClick={() => navigate('/profile')}>{say('Profile & work history')}</MenuItem>
        <MenuItem icon="home" onClick={() => navigate('/')}>{say('Landing page')}</MenuItem>
        {active.id !== 'guest' && (
          <MenuItem
            icon="moon"
            onClick={() => {
              const next = isDark ? 'light' : 'dark';
              updateProfile(active.id, { theme: next });
              toast(next === 'light' ? say('Switched to light mode') : say('Switched to dark mode'));
            }}
          >
            {isDark ? say('Switch to light mode') : say('Switch to dark mode')}
          </MenuItem>
        )}
        {profiles.filter((p) => p.id !== active.id).length > 0 && <hr />}
        {profiles
          .filter((p) => p.id !== active.id)
          .map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                switchProfile(p.id);
                toast(say('Working as {0}', p.name));
              }}
            >
              <Avatar profile={p} size="sm" />{' '}{say('Switch to {0}', p.name)}
            </button>
          ))}
        <hr />
        {auth.user ? (
          <MenuItem
            icon="logout"
            danger
            onClick={async () => {
              await signOut();
              toast(say('Signed out'));
            }}
          >{say('Sign out')}</MenuItem>
        ) : (
          <MenuItem icon="user" onClick={() => navigate('/login')}>{say('Sign in with Supabase')}</MenuItem>
        )}
      </Menu>
    </div>
  );
}

function MobileBar() {
  return (
    <div className="mobile-bar">
      <a className="brand" href="#/" title={say('Back to Home')}>
        <Mark />
        <Wordmark />
      </a>
      <div className="row" style={{ gap: 6 }}>
        <LangSwitch />
        <button className="btn btn-ghost btn-icon" aria-label={say('Search')} onClick={() => setPalette(true)}>
          <Icon name="search" />
        </button>
        <ProfileMenu compact />
      </div>
    </div>
  );
}

function MobileNav({ route }: { route: Route }) {
  const { assistant } = useUi();
  return (
    <nav className="mobile-nav" aria-label={say('Main, compact')}>
      <a href="#/projects" aria-current={current(route.name === 'projects' || route.name === 'project')}>
        <Icon name="projects" />{' '}{say('Projects')}</a>
      <a href="#/tools" aria-current={current(route.name === 'tools')}>
        <Icon name="tools" />{' '}{say('Tools')}</a>
      <a href="#/new" aria-current={current(route.name === 'new')}>
        <Icon name="plus" />{' '}{say('New')}</a>
      <a href="#/reports" aria-current={current(route.name === 'report')}>
        <Icon name="report" />{' '}{say('Reports')}</a>
      <button aria-expanded={assistant.open} onClick={() => toggleAssistant(assistant.open, routeProject(route))}>
        <Icon name="assistant" />{' '}{say('Assistant')}</button>
    </nav>
  );
}
