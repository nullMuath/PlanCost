export interface NetworkTask {
  id: string;
  name: string;
  duration: number;
  /** IDs of tasks that must finish first. */
  dependsOn: string[];
}

export interface ScheduledTask extends NetworkTask {
  es: number;
  ef: number;
  ls: number;
  lf: number;
  slack: number;
  critical: boolean;
}

export interface CpmResult {
  tasks: ScheduledTask[];
  duration: number;
  /** Critical task IDs in schedule order. */
  criticalPath: string[];
}

function topoSort(tasks: NetworkTask[]): NetworkTask[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  for (const t of tasks)
    for (const d of t.dependsOn) if (!byId.has(d)) throw new RangeError(`Task ${t.id} depends on unknown task ${d}`);
  const state = new Map<string, 0 | 1 | 2>();
  const out: NetworkTask[] = [];
  const visit = (t: NetworkTask) => {
    const s = state.get(t.id) ?? 0;
    if (s === 2) return;
    if (s === 1) throw new RangeError(`Dependency cycle at task ${t.id}`);
    state.set(t.id, 1);
    for (const d of t.dependsOn) visit(byId.get(d)!);
    state.set(t.id, 2);
    out.push(t);
  };
  tasks.forEach(visit);
  return out;
}

/** CPM forward/backward pass. Critical tasks have zero slack. */
export function criticalPath(tasks: NetworkTask[]): CpmResult {
  const order = topoSort(tasks);
  const ef = new Map<string, number>();
  const es = new Map<string, number>();
  for (const t of order) {
    if (t.duration < 0) throw new RangeError(`Task ${t.id} has negative duration`);
    const start = t.dependsOn.length ? Math.max(...t.dependsOn.map((d) => ef.get(d)!)) : 0;
    es.set(t.id, start);
    ef.set(t.id, start + t.duration);
  }
  const duration = order.length ? Math.max(...order.map((t) => ef.get(t.id)!)) : 0;
  const successors = new Map<string, string[]>();
  for (const t of tasks) for (const d of t.dependsOn) successors.set(d, [...(successors.get(d) ?? []), t.id]);
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();
  for (const t of [...order].reverse()) {
    const succ = successors.get(t.id) ?? [];
    const finish = succ.length ? Math.min(...succ.map((s) => ls.get(s)!)) : duration;
    lf.set(t.id, finish);
    ls.set(t.id, finish - t.duration);
  }
  const eps = 1e-9;
  const scheduled: ScheduledTask[] = tasks.map((t) => {
    const slack = ls.get(t.id)! - es.get(t.id)!;
    return {
      ...t,
      es: es.get(t.id)!,
      ef: ef.get(t.id)!,
      ls: ls.get(t.id)!,
      lf: lf.get(t.id)!,
      slack,
      critical: Math.abs(slack) < eps,
    };
  });
  const byId = new Map(scheduled.map((s) => [s.id, s]));
  const path = order.filter((t) => byId.get(t.id)!.critical).map((t) => t.id);
  return { tasks: scheduled, duration, criticalPath: path };
}
