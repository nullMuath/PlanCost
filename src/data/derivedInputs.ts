import { HOURS_PER_PERSON_MONTH } from '../config/app';
import { functionPoints, type ProjectInput } from '../engine';
import { mockDelphiPanel } from '../ai/mockProvider';
import { DEFAULT_PRODUCTIVITY } from './sampleProjects';

/** Values that follow from the sizing inputs: productivity by project type and the expert panel's first round. */
export function derivedInputs(d: Pick<ProjectInput, 'name' | 'counts' | 'sumFi' | 'mode'>): Pick<ProjectInput, 'locProductivity' | 'fpProductivity' | 'delphiTasks'> {
  const fp = functionPoints({ counts: d.counts, gsc: d.sumFi }).value.fp;
  const prod = DEFAULT_PRODUCTIVITY[d.mode];
  return {
    locProductivity: prod.loc,
    fpProductivity: prod.fp,
    delphiTasks: mockDelphiPanel(d.name, (fp / prod.fp) * HOURS_PER_PERSON_MONTH).tasks,
  };
}
