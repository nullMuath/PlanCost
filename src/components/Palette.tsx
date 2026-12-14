import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { activeProfile, updateProfile } from '../data/profiles';
import { useProjects } from '../data/store';
import { navigate, projectPath } from '../router';
import { TABS } from '../pages/project/tabs';
import { TOOLS } from '../pages/toolList';
import { Icon, type IconName } from './icons';
import { openAssistant, setPalette } from './uiState';
import { getLang, say, tr } from '../i18n';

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
      { label: say('New estimate'), kind: say('Action'), icon: 'plus', run: go('/new') },
      { label: say('Ask the assistant'), kind: say('Action'), icon: 'assistant', run: () => openAssistant() },
      ...projects.map((p): Command => ({ label: p.name, kind: say('Project'), icon: 'projects', run: go(projectPath(p.id)) })),
      ...TOOLS.map((t): Command => ({ label: tr(t.label), kind: say('Tool'), icon: 'tools', run: go(`/tools/${t.id}`) })),
      { label: say('Projects'), kind: say('Page'), icon: 'projects', run: go('/projects') },
      { label: say('Reports'), kind: say('Page'), icon: 'report', run: go('/reports') },
      { label: say('Validation'), kind: say('Page'), icon: 'check', run: go('/validation') },
      { label: say('Profile and settings'), kind: say('Page'), icon: 'user', run: go('/profile') },
    ];
    const me = activeProfile();
    if (me.id !== 'guest') {
      const dark = me.theme === 'dark';
      list.push({ label: dark ? say('Use light theme') : say('Use dark theme'), kind: say('Action'), icon: 'moon', run: () => updateProfile(me.id, { theme: dark ? 'light' : 'dark' }) });
    }
    if (query.trim()) list.push(...projects.flatMap((p) => TABS.filter((t) => t.id !== 'overview').map((t): Command => ({ label: `${p.name}: ${tr(t.label)}`, kind: say('Section'), icon: 'projects', run: go(projectPath(p.id, t.id)) }))));
    return list;
  }, [projects, query, getLang()]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = commands.filter((c) => words.every((w) => `${c.label} ${c.kind}`.toLowerCase().includes(w))).slice(0, 12);
  const active = Math.min(index, Math.max(0, shown.length - 1));
  const choose = (c?: Command) => {
    if (!c) return;
    dialog.current?.close();
    c.run();
  };

  return (
    <dialog ref={dialog} className="dialog palette" aria-label={say('Search')} onClose={() => setPalette(false)} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <input
        autoFocus
        role="combobox"
        aria-expanded="true"
        aria-controls={`${id}-list`}
        aria-activedescendant={shown.length ? `${id}-${active}` : undefined}
        aria-label={say('Search projects, tools and actions')}
        placeholder={say('Search projects, tools and actions')}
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
      <ul id={`${id}-list`} role="listbox" aria-label={say('Results')}>
        {shown.map((c, i) => (
          <li key={`${c.kind}-${c.label}-${i}`} id={`${id}-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setIndex(i)} onClick={() => choose(c)}>
            <Icon name={c.icon} />
            <span>{c.label}</span>
            <span>{c.kind}</span>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="empty">{say('Nothing matches “{0}”.', query)}</p>}
    </dialog>
  );
}
