import { patchToInputs, type WhatIfPatch } from '../ai/whatIf';
import { getTracking } from '../github/tracking';
import { activeProfile } from './profiles';
import { getProject, updateProject, type StoredProject } from './store';
import { mark, tr } from '../i18n';

export const ASSISTANT_NOTE = mark('Entered through the assistant');
/** A note as it should be shown. Only our own text is translated, not what people wrote. */
export const noteText = (note = '') => (note === ASSISTANT_NOTE ? tr(note) : note);

/** Save the assistant's changes. Returns an undo that restores only these fields, or null when there was nothing to save. */
export function applyChanges(projectId: string, patch: WhatIfPatch): (() => void) | null {
  const project = getProject(projectId);
  if (!project) return null;
  const inputs: Partial<StoredProject> = patchToInputs(project, patch);
  // A connected repository is the source of progress.
  if (getTracking(projectId).source === 'github') delete inputs.progress;
  if (Object.keys(inputs).length === 0) return null;
  if (inputs.progress) {
    const entry = { id: Date.now().toString(36), at: new Date().toISOString(), by: activeProfile().name, ...inputs.progress, note: ASSISTANT_NOTE };
    inputs.checkins = [entry, ...(project.checkins ?? [])];
  }
  const before = Object.fromEntries(Object.keys(inputs).map((k) => [k, project[k as keyof StoredProject]]));
  updateProject(projectId, inputs);
  return () => void updateProject(projectId, before);
}
