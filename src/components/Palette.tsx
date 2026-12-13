import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { activeProfile, updateProfile } from '../data/profiles';
import { useProjects } from '../data/store';
import { navigate, projectPath } from '../router';
import { TABS } from '../pages/project/tabs';
import { TOOLS } from '../pages/toolList';
import { Icon, type IconName } from './icons';
import { openAssistant, setPalette } from './uiState';

interface Command {
  label: string;
  kind: string;
  icon: IconName;
  run: () => void;
}

/** Search for a project, a section or an action (Ctrl+K). */
export function Palette() {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const projects = useProjects();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const commands = useMemo<Command[]>(() => {
    const go = (path: string) => () => navigate(path.replace(/^#/, ''));
    const list: Command[] = [
      { label: 'New estimate', kind: 'Action', icon: 'plus', run: go('/new') },
      { label: 'Ask the assistant', kind: 'Action', icon: 'assistant', run: () => openAssistant() },
      ...projects.map((p): Command => ({ label: p.name, kind: 'Project', icon: 'projects', run: go(projectPath(p.id)) })),
      ...TOOLS.map((t): Command => ({ label: t.label, kind: 'Tool', icon: 'tools', run: go(`/tools/${t.id}`) })),
      { label: 'Projects', kind: 'Page', icon: 'projects', run: go('/projects') },
      { label: 'Reports', kind: 'Page', icon: 'report', run: go('/reports') },
      { label: 'Validation', kind: 'Page', icon: 'check', run: go('/validation') },
      { label: 'Profile and settings', kind: 'Page', icon: 'user', run: go('/profile') },
    ];
    const me = activeProfile();
    if (me.id !== 'guest') {
      const dark = me.theme === 'dark';
      list.push({ label: dark ? 'Use light theme' : 'Use dark theme', kind: 'Action', icon: 'moon', run: () => updateProfile(me.id, { theme: dark ? 'light' : 'dark' }) });
    }
    if (query.trim()) list.push(...projects.flatMap((p) => TABS.filter((t) => t.id !== 'overview').map((t): Command => ({ label: `${p.name}: ${t.label}`, kind: 'Section', icon: 'projects', run: go(projectPath(p.id, t.id)) }))));
    return list;
  }, [projects, query]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = commands.filter((c) => words.every((w) => `${c.label} ${c.kind}`.toLowerCase().includes(w))).slice(0, 12);
  const active = Math.min(index, Math.max(0, shown.length - 1));
  const choose = (c?: Command) => {
    if (!c) return;
    dialog.current?.close();
    c.run();
  };

  return (
    <dialog ref={dialog} className="dialog palette" aria-label="Search" onClose={() => setPalette(false)} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <input
        autoFocus
        role="combobox"
        aria-expanded="true"
        aria-controls={`${id}-list`}
        aria-activedescendant={shown.length ? `${id}-${active}` : undefined}
        aria-label="Search projects, tools and actions"
        placeholder="Search projects, tools and actions"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setIndex((active + 1) % Math.max(1, shown.length));
          else if (e.key === 'ArrowUp') setIndex((active - 1 + shown.length) % Math.max(1, shown.length));
          else if (e.key === 'Enter') choose(shown[active]);
          else return;
          e.preventDefault();
        }}
      />
      <ul id={`${id}-list`} role="listbox" aria-label="Results">
        {shown.map((c, i) => (
          <li key={`${c.kind}-${c.label}-${i}`} id={`${id}-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setIndex(i)} onClick={() => choose(c)}>
            <Icon name={c.icon} />
            <span>{c.label}</span>
            <span>{c.kind}</span>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="empty">Nothing matches “{query}”.</p>}
    </dialog>
  );
}
