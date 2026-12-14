import { useEffect, useMemo } from 'react';
import { APP_NAME } from './config/app';
import { computeProject } from './engine';
import { useAuth, signOut } from './data/auth';
import { useProfiles, switchProfile } from './data/profiles';
import { useProjects } from './data/store';
import { useTrackingVersion, withLiveProgress } from './github/tracking';
import { navigate, projectPath, useRoute, type Route } from './router';
import { Assistant } from './components/Assistant';
import { Avatar } from './components/Avatar';
import { Icon } from './components/icons';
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

const routeProject = (r: Route) => (r.name === 'project' || r.name === 'edit' || r.name === 'report' ? (r.id ?? null) : null);

function pageTitle(route: Route, projectName?: string): string {
  if (route.name === 'landing') return `${APP_NAME} — Software Estimation & Economics`;
  if (route.name === 'login') return `Sign in | ${APP_NAME}`;
  const titles: Record<Exclude<Route['name'], 'landing' | 'login'>, string> = {
    projects: 'Projects',
    project: projectName ?? 'Project',
    edit: `Edit ${projectName ?? 'estimate'}`,
    report: projectName ? `Report: ${projectName}` : 'Reports',
    new: 'New estimate',
    tools: 'Tools',
    validation: 'Validation',
    profile: 'Profile',
  };
  return `${titles[route.name]} | ${APP_NAME}`;
}

export function App() {
  const route = useRoute();
  const ui = useUi();
  const projects = useProjects();
  const id = routeProject(route);
  const title = pageTitle(route, projects.find((p) => p.id === id)?.name);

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
      >
        Skip to content
      </a>
      {route.name === 'landing' ? (
        <Landing />
      ) : route.name === 'login' ? (
        <LoginPage />
      ) : (
        <>
          <div className={`shell ${ui.assistant.open ? 'with-assistant' : ''}`}>
            <MobileBar />
            <Rail route={route} />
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
  const { assistant } = useUi();
  const id = routeProject(route);
  const tones = useMemo(
    () =>
      projects.map((p) => {
        const e = computeProject(p);
        const live = withLiveProgress(p, e);
        return verdict(live, live === p ? e : computeProject(live));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projects, tracking],
  );
  return (
    <div className="rail">
      <a className="brand" href="#/">
        <Mark />
        <Wordmark />
      </a>
      <nav aria-label="Main">
        <a className="rail-link" href="#/projects" aria-current={current(route.name === 'projects')}>
          <Icon name="projects" /> Projects
        </a>
        <a className="rail-link" href="#/new" aria-current={current(route.name === 'new')}>
          <Icon name="plus" /> New estimate
        </a>
        <a className="rail-link" href="#/reports" aria-current={current(route.name === 'report')}>
          <Icon name="report" /> Reports
        </a>
        <a className="rail-link" href="#/tools" aria-current={current(route.name === 'tools')}>
          <Icon name="tools" /> Tools
        </a>
        <a className="rail-link" href="#/validation" aria-current={current(route.name === 'validation')}>
          <Icon name="check" /> Validation
        </a>
        <button className="rail-link" onClick={() => setPalette(true)}>
          <Icon name="search" /> Search <kbd>Ctrl K</kbd>
        </button>
        <button className="rail-link" aria-expanded={assistant.open} onClick={() => toggleAssistant(assistant.open, id)}>
          <Icon name="assistant" /> Assistant
        </button>
      </nav>
      <nav className="rail-projects" aria-label="Your projects">
        <h2>Open a project</h2>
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
      <ProfileMenu />
    </div>
  );
}

function ProfileMenu() {
  const { profiles, active } = useProfiles();
  const auth = useAuth();
  return (
    <div className="profile-button">
      <Menu
        label={`Profile: ${active.name}`}
        className="up"
        buttonClass="rail-link"
        trigger={
          <>
            <Avatar profile={active} />
            <span className="who">
              <span className="clip" style={{ display: 'block' }}>{active.name}</span>
              <small>{auth.user ? (auth.syncStatus === 'synced' ? 'Cloud synced' : auth.user.email) : active.role || 'Sign in or set profile'}</small>
            </span>
          </>
        }
      >
        {!auth.user && (
          <MenuItem icon="user" onClick={() => navigate('/login')}>
            Sign in with Supabase
          </MenuItem>
        )}
        <MenuItem icon="user" onClick={() => navigate('/profile')}>
          {profiles.length || auth.user ? 'Profile & work history' : 'Create local profile'}
        </MenuItem>
        {profiles.filter((p) => p.id !== active.id).length > 0 && <hr />}
        {profiles
          .filter((p) => p.id !== active.id)
          .map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                switchProfile(p.id);
                toast(`Working as ${p.name}`);
              }}
            >
              <Avatar profile={p} size="sm" /> Switch to {p.name}
            </button>
          ))}
        {auth.user && (
          <>
            <hr />
            <MenuItem
              icon="trash"
              danger
              onClick={async () => {
                await signOut();
                toast('Signed out');
              }}
            >
              Sign out
            </MenuItem>
          </>
        )}
      </Menu>
    </div>
  );
}

function MobileBar() {
  const { active } = useProfiles();
  return (
    <div className="mobile-bar">
      <a className="brand" href="#/">
        <Mark />
        <Wordmark />
      </a>
      <div className="row" style={{ gap: 4 }}>
        <button className="btn btn-ghost btn-icon" aria-label="Search" onClick={() => setPalette(true)}>
          <Icon name="search" />
        </button>
        <a href="#/profile" aria-label={`Profile: ${active.name}`} style={{ display: 'inline-flex', padding: 4 }}>
          <Avatar profile={active} />
        </a>
      </div>
    </div>
  );
}

function MobileNav({ route }: { route: Route }) {
  const { assistant } = useUi();
  return (
    <nav className="mobile-nav" aria-label="Main, compact">
      <a href="#/projects" aria-current={current(route.name === 'projects' || route.name === 'project')}>
        <Icon name="projects" /> Projects
      </a>
      <a href="#/tools" aria-current={current(route.name === 'tools')}>
        <Icon name="tools" /> Tools
      </a>
      <a href="#/new" aria-current={current(route.name === 'new')}>
        <Icon name="plus" /> New
      </a>
      <a href="#/reports" aria-current={current(route.name === 'report')}>
        <Icon name="report" /> Reports
      </a>
      <button aria-expanded={assistant.open} onClick={() => toggleAssistant(assistant.open, routeProject(route))}>
        <Icon name="assistant" /> Assistant
      </button>
    </nav>
  );
}
