import { mark } from '../../i18n';

/** Project sections, in the order people need them. */
export const TABS = [
  { id: 'overview', label: mark('Overview') },
  { id: 'progress', label: mark('Progress') },
  { id: 'estimate', label: mark('Estimate') },
  { id: 'plan', label: mark('Deadline and team') },
  { id: 'risks', label: mark('Risks') },
  { id: 'economics', label: mark('Economics') },
  { id: 'reliability', label: mark('Reliability') },
] as const;
export type TabId = (typeof TABS)[number]['id'];

/** Old section names that may still be in links. */
export const LEGACY_TABS: Record<string, TabId> = { schedule: 'plan', activity: 'progress' };
