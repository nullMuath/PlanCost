import { useEffect } from 'react';
import { projectPath } from '../router';
import type { TabId } from '../pages/project/tabs';
import { Icon } from './icons';
import { AiLabel } from './ui';
import { clearRevision, useUi } from './uiState';
import { say } from '../i18n';

/** After the assistant changes a project: what changed, where, and a way back. Marks the changed values on the page. */
export function ChangeBanner({ projectId, tab }: { projectId: string; tab: TabId }) {
  const { revision } = useUi();
  const shown = revision?.projectId === projectId ? revision : null;
  const key = shown?.key;

  useEffect(() => {
    if (!shown) return;
    // Wait for the section to open and for a part of it (such as "Size") to be selected.
    const timer = setTimeout(() => {
      const here = shown.changes.filter((c) => c.tab === tab).map((c) => c.field);
      const marked = [...document.querySelectorAll<HTMLElement>('main [data-field]')].filter((el) => here.includes(el.dataset.field!));
      marked.forEach((el) => {
        el.classList.remove('just-changed');
        void el.offsetWidth; // Restart the animation when the same value changes twice.
        el.classList.add('just-changed');
      });
      marked[0]?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 420);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tab]);

  if (!shown) return null;
  return (
    <section className="change-banner" role="status">
      <div>
        <AiLabel>{say('The assistant changed this project')}</AiLabel>
        <ul>
          {shown.changes.map((c) => (
            <li key={c.text}>{c.tab === tab ? c.text : <a href={projectPath(projectId, c.tab)}>{c.text}</a>}</li>
          ))}
        </ul>
      </div>
      <div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
        <button className="btn btn-sm" onClick={shown.undo}>{say('Undo')}</button>
        <button className="btn btn-ghost btn-icon" aria-label={say('Dismiss')} onClick={clearRevision}>
          <Icon name="close" />
        </button>
      </div>
    </section>
  );
}
