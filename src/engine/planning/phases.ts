export type PhaseId = 'requirements' | 'design' | 'coding' | 'testing' | 'deployment';

export const PHASE_LABELS: Record<PhaseId, string> = {
  requirements: 'Requirements',
  design: 'Design',
  coding: 'Coding',
  testing: 'Testing',
  deployment: 'Deployment',
};

/** 40-20-40 rule: 40% analysis and design, 20% coding, 40% testing and deployment. */
export const DEFAULT_PHASE_SPLIT: Record<PhaseId, number> = {
  requirements: 0.1,
  design: 0.3,
  coding: 0.2,
  testing: 0.3,
  deployment: 0.1,
};

export interface Phase {
  id: PhaseId;
  label: string;
  share: number;
  start: number;
  end: number;
  effort: number;
}

/** Split a duration and effort into phases (shares must sum to 1). */
export function splitPhases(
  duration: number,
  effort: number,
  split: Record<PhaseId, number> = DEFAULT_PHASE_SPLIT,
): Phase[] {
  const ids = Object.keys(PHASE_LABELS) as PhaseId[];
  const total = ids.reduce((a, id) => a + split[id], 0);
  if (Math.abs(total - 1) > 1e-6) throw new RangeError(`Phase shares must sum to 100% (got ${(total * 100).toFixed(1)}%)`);
  let t = 0;
  return ids.map((id) => {
    const share = split[id];
    const start = t;
    t += share * duration;
    return { id, label: PHASE_LABELS[id], share, start, end: t, effort: share * effort };
  });
}
