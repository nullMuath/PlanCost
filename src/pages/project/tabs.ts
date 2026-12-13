/** Project sections, in the order people need them. */
export const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'progress', label: 'Progress' },
  { id: 'estimate', label: 'Estimate' },
  { id: 'plan', label: 'Deadline and team' },
  { id: 'risks', label: 'Risks' },
  { id: 'economics', label: 'Economics' },
  { id: 'reliability', label: 'Reliability' },
] as const;
export type TabId = (typeof TABS)[number]['id'];

/** Old section names that may still be in links. */
export const LEGACY_TABS: Record<string, TabId> = { schedule: 'plan', activity: 'progress' };
