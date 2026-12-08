import { useEffect } from 'react';
import { APP_NAME } from './config/app';
import { useRoute } from './router';
import { Projects } from './pages/Projects';
import { ProjectDetail } from './pages/ProjectDetail';
import { NewEstimate } from './pages/NewEstimate';
import { Tools } from './pages/Tools';
import { Validation } from './pages/Validation';

export function App() {
  const route = useRoute();
  const section = route.name === 'project' || route.name === 'new' ? 'projects' : route.name;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.name, route.name === 'project' ? route.id : '']);

  return (
    <>
      <a href="#main" className="sr-only">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#/">
            <span className="brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 32 32">
                <path d="M6 24 L13 15 L18 19 L26 8" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            {APP_NAME}
          </a>
          <nav className="nav" aria-label="Main">
            <a href="#/" aria-current={section === 'projects' ? 'page' : undefined}>
              Projects
            </a>
            <a href="#/tools" aria-current={section === 'tools' ? 'page' : undefined}>
              Tools
            </a>
            <a href="#/validation" aria-current={section === 'validation' ? 'page' : undefined}>
              Validation
            </a>
          </nav>
        </div>
      </header>
      <main id="main">
        {route.name === 'projects' && <Projects />}
        {route.name === 'project' && <ProjectDetail key={route.id} id={route.id} initialTab={route.tab} />}
        {route.name === 'new' && <NewEstimate />}
        {route.name === 'tools' && <Tools />}
        {route.name === 'validation' && <Validation />}
      </main>
    </>
  );
}
