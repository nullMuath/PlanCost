import type { StoredProject } from './store';

/** Save one project as a JSON file that "Import" can read back. */
export function downloadProject(p: StoredProject) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${p.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'project'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
