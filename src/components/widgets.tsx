/**
 * Calculator widgets used both inside a project and on the Tools page.
 * Each one keeps its own inputs and calls only the engine.
 */
import { useMemo, useState } from 'react';
import {
  allowedDowntime,
  mm1,
  npv,
  pathProbability,
  pert,
  payback,
  responseCurve,
  roi,
  serversNeeded,
  systemAvailability,
  llmMonthlyCost,
  type PertEstimate,
  type ProjectInput,
  type Tier,
} from '../engine';
import { ChartCard, NumberField, Slider, StatusBadge } from './ui';
import { AvailabilityDiagram } from './charts/AvailabilityDiagram';
import { LineCurve } from './charts/LineCurve';
import { CashflowChart } from './charts/CashflowChart';
import { Gauge } from './charts/Gauge';
import { money, num, pct } from './format';
import { ltr, mark, say, tr } from '../i18n';

const DEFAULT_TIERS: Tier[] = [
  { name: mark('Load balancer'), availability: 0.9995, instances: 1 },
  { name: mark('App servers'), availability: 0.995, instances: 1 },
  { name: mark('Database'), availability: 0.999, instances: 1 },
];

export function AvailabilityWidget({ initial = DEFAULT_TIERS }: { initial?: Tier[] }) {
  const [tiers, setTiers] = useState<Tier[]>(initial);
  const r = systemAvailability(tiers);
  const downtime = allowedDowntime(r.value.total, 30);
  const update = (i: number, patch: Partial<Tier>) => setTiers((ts) => ts.map((t, k) => (k === i ? { ...t, ...patch } : t)));
  return (
    <ChartCard
      title={say('Availability of the architecture')}
      subtitle={say('Load balancer → app servers → database. Toggle redundancy and edit each node.')}
      steps={[...r.steps, ...downtime.steps]}
      explain={{ topic: 'availability', context: { total: r.value.total * 100, downtime: downtime.value } }}
    >
      <AvailabilityDiagram tiers={tiers} perTier={r.value.perTier} />
      <div className="grid grid-3" style={{ marginTop: 12 }}>
        {tiers.map((t, i) => (
          <div key={t.name} className="stack">
            <NumberField label={say('{0} availability', tr(t.name))} suffix="%" value={Number((t.availability * 100).toFixed(3))} step={0.01} min={90} max={99.999} onChange={(v) => update(i, { availability: Math.min(0.99999, Math.max(0.5, v / 100)) })} />
            <button className="btn btn-sm" aria-pressed={t.instances > 1} onClick={() => update(i, { instances: t.instances > 1 ? 1 : 2 })}>
              {t.instances > 1 ? say('Remove redundancy') : say('Add a redundant copy')}
            </button>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 14, gap: 24 }}>
        <div>
          <div className="muted small">{say('Total availability')}</div>
          <div className="num" style={{ fontSize: '1.4rem', fontWeight: 700 }}>{pct(r.value.total, 3)}</div>
        </div>
        <div>
          <div className="muted small">{say('Downtime per 30-day month')}</div>
          <div className="num" style={{ fontSize: '1.4rem', fontWeight: 700 }}>{say('{0} min', num(downtime.value, 1))}</div>
        </div>
      </div>
    </ChartCard>
  );
}

export function CapacityWidget({ initialRate = 40, initialService = 0.05 }: { initialRate?: number; initialService?: number }) {
  const [lambda, setLambda] = useState(initialRate);
  const [service, setService] = useState(initialService);
  const [target, setTarget] = useState(0.7);
  const [running, setRunning] = useState(() => serversNeeded(initialRate, initialService, 0.7).value);
  const servers = serversNeeded(lambda, service, target);
  const q = mm1(lambda, service, running);
  const curve = useMemo(() => responseCurve(service), [service]);
  const markerRho = Math.min(0.97, q.value.rho);
  return (
    <ChartCard
      title={say('Response time vs utilization')}
      subtitle={say('Per server: response time stays flat, then explodes as utilization nears 100%.')}
      steps={[...q.steps, ...servers.steps]}
      explain={{ topic: 'capacity', context: { rho: q.value.rho * 100, r: q.value.responseTime, servers: servers.value } }}
    >
      <div className="grid grid-2" style={{ alignItems: 'center' }}>
        <LineCurve
          points={curve.map((p) => ({ x: p.rho * 100, y: p.r }))}
          marker={{
            x: markerRho * 100,
            y: service / (1 - markerRho),
            label: q.value.stable ? say('ρ {0}, R {1} ms', pct(q.value.rho), num(q.value.responseTime * 1000, 0)) : say('Overloaded (ρ ≥ 100%)'),
          }}
          zones={[{ from: 85, to: 97, label: say('Danger'), color: 'color-mix(in srgb, var(--bad) 12%, transparent)' }]}
          xLabel={say('Utilization per server (%)')}
          yLabel={say('Response time (s)')}
          formatX={(v) => `${v.toFixed(0)}%`}
          formatY={(v) => v.toFixed(2)}
          yMax={Math.max(service * 8, 0.1)}
          ariaLabel={say('Response time curve; with {0} servers utilization is {1} and response time {2} ms', running, pct(q.value.rho), num(q.value.responseTime * 1000, 0))}
        />
        <div className="stack">
          <Slider label={say('Traffic λ')} value={lambda} min={1} max={400} onChange={setLambda} display={(v) => say('{0} req/s', v)} />
          <Slider label={say('Service time S')} value={service} min={0.005} max={0.2} step={0.005} onChange={setService} display={(v) => say('{0} ms', (v * 1000).toFixed(0))} />
          <Slider label={say('Servers running')} value={running} min={1} max={Math.max(20, servers.value + 5)} onChange={setRunning} />
          <Slider label={say('Target utilization')} value={target} min={0.4} max={0.9} step={0.05} onChange={setTarget} display={(v) => pct(v)} />
          <div className="row" style={{ gap: 24 }}>
            <div>
              <div className="muted small">{say('Servers needed at {0}', pct(target))}</div>
              <div className="num" style={{ fontSize: '1.4rem', fontWeight: 700 }}>{servers.value}</div>
            </div>
            <div>
              <div className="muted small">{say('Response time now')}</div>
              <div className="num" style={{ fontSize: '1.4rem', fontWeight: 700 }}>
                {q.value.stable ? say('{0} ms', num(q.value.responseTime * 1000, 0)) : say('Overloaded')}
              </div>
            </div>
          </div>
          {running < servers.value && <StatusBadge tone="warn">{say('Add {0} server(s) to reach the target', servers.value - running)}</StatusBadge>}
        </div>
      </div>
    </ChartCard>
  );
}

export function NpvWidget({
  initialCost: c0Init = 400000,
  annualBenefit: benInit = 200000,
  annualOperating: opInit = 30000,
  years: yearsInit = 5,
  rate: rateInit = 0.1,
  onSave,
}: {
  /** Inside a project: keep these assumptions. */
  onSave?: (e: ProjectInput['economics']) => void;
  initialCost?: number;
  annualBenefit?: number;
  annualOperating?: number;
  years?: number;
  rate?: number;
}) {
  const [c0, setC0] = useState(Math.round(c0Init));
  const [benefit, setBenefit] = useState(benInit);
  const [operating, setOperating] = useState(opInit);
  const [years, setYears] = useState(yearsInit);
  const [rate, setRate] = useState(rateInit);
  const net = Array(years).fill(benefit - operating) as number[];
  const n = npv(c0, net, rate);
  const r = roi(Array(years).fill(benefit), [c0, ...Array(years).fill(operating)]);
  const pb = payback([-c0, ...net]);
  return (
    <ChartCard
      title={say('NPV, ROI and payback')}
      subtitle={say('Development cost up front, then yearly net benefit.')}
      steps={[...n.steps, ...r.steps]}
      explain={{ topic: 'cashflow', context: { payback: pb.fractional ?? NaN, npv: n.value, rate: rate * 100 } }}
    >
      <div className="grid grid-2" style={{ alignItems: 'center' }}>
        <CashflowChart flows={[-c0, ...net]} cumulative={pb.cumulative} />
        <div className="grid grid-2">
          <NumberField label={say('Development cost C0')} suffix="$" value={c0} step={10000} onChange={setC0} />
          <NumberField label={say('Yearly benefit')} suffix="$" value={benefit} step={10000} onChange={setBenefit} />
          <NumberField label={say('Yearly operating cost')} suffix="$" value={operating} step={5000} onChange={setOperating} />
          <Slider label={say('Years')} value={years} min={1} max={10} onChange={setYears} />
          <Slider label={say('Discount rate')} value={rate} min={0} max={0.25} step={0.01} onChange={setRate} display={(v) => pct(v)} />
        </div>
      </div>
      <div className="row" style={{ marginTop: 14, gap: 24 }}>
        <div>
          <div className="muted small">{say('NPV')}</div>
          <div className="num" style={{ fontSize: '1.4rem', fontWeight: 700 }}>{money(n.value)}</div>
        </div>
        <div>
          <div className="muted small">{say('ROI')}</div>
          <div className="num" style={{ fontSize: '1.4rem', fontWeight: 700 }}>{pct(r.value / 100)}</div>
        </div>
        <div>
          <div className="muted small">{say('Payback')}</div>
          <div className="num" style={{ fontSize: '1.4rem', fontWeight: 700 }}>{pb.fractional === null ? say('Never') : say('{0} years', num(pb.fractional, 1))}</div>
        </div>
        <StatusBadge tone={n.value >= 0 ? 'good' : 'bad'}>{n.value >= 0 ? say('Worth it (NPV ≥ 0)') : say('Loses value (NPV < 0)')}</StatusBadge>
        {onSave && (
          <button
            className="btn btn-primary"
            style={{ marginInlineStart: 'auto' }}
            disabled={benefit === benInit && operating === opInit && years === yearsInit && rate === rateInit}
            onClick={() => onSave({ annualBenefit: benefit, annualOperating: operating, years, discountRate: rate })}
          >{say('Save to the project')}</button>
        )}
      </div>
    </ChartCard>
  );
}

export function PertWidget({ initial }: { initial?: PertEstimate[] }) {
  const [tasks, setTasks] = useState<PertEstimate[]>(
    initial ?? [
      { optimistic: 2, mostLikely: 4, pessimistic: 12 },
      { optimistic: 3, mostLikely: 5, pessimistic: 8 },
      { optimistic: 1, mostLikely: 2, pessimistic: 4 },
    ],
  );
  const valid = tasks.every((t) => t.optimistic <= t.mostLikely && t.mostLikely <= t.pessimistic);
  const expected = valid ? pathProbability(tasks, 0).value.expected : 0;
  const [deadline, setDeadline] = useState(Math.ceil(expected) || 12);
  const prob = valid ? pathProbability(tasks, deadline) : null;
  const update = (i: number, k: keyof PertEstimate, v: number) => setTasks((ts) => ts.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  return (
    <ChartCard
      title={say('PERT: chance of meeting a deadline')}
      subtitle={say('Tasks on one path. te = (O + 4M + P) / 6.')}
      steps={prob ? [...tasks.flatMap((t) => pert(t).steps.slice(0, 1)), ...prob.steps] : []}
    >
      <div className="grid grid-2">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{say('Task')}</th>
                <th className="num">O</th>
                <th className="num">M</th>
                <th className="num">P</th>
                <th className="num">{say('te')}</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t, i) => (
                <tr key={i}>
                  <td>{say('Task {0}', i + 1)}</td>
                  {(['optimistic', 'mostLikely', 'pessimistic'] as const).map((k) => (
                    <td key={k} className="num">
                      <input aria-label={say('Task {0} {1}', i + 1, k === 'optimistic' ? say('optimistic') : k === 'mostLikely' ? say('most likely') : say('pessimistic'))} className="input num" style={{ width: 70 }} type="number" min={0} value={t[k]} onChange={(e) => update(i, k, Number(e.target.value))} />
                    </td>
                  ))}
                  <td className="num">{valid ? num(pert(t).value.te, 2) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn btn-sm" onClick={() => setTasks((ts) => [...ts, { optimistic: 1, mostLikely: 2, pessimistic: 4 }])}>{say('Add task')}</button>
            {tasks.length > 1 && (
              <button className="btn btn-sm btn-ghost" onClick={() => setTasks((ts) => ts.slice(0, -1))}>{say('Remove last')}</button>
            )}
          </div>
          {!valid && <p className="notice" style={{ marginTop: 8 }}>{say('Each task needs O ≤ M ≤ P.')}</p>}
        </div>
        <div className="stack">
          <Gauge value={prob?.value.probability ?? 0} label={say('P(finish ≤ {0})', deadline)} />
          <Slider label={say('Deadline')} value={deadline} min={1} max={Math.max(30, Math.ceil(expected * 2))} onChange={setDeadline} />
          <p className="small muted num">{say('Expected path length {0}, σ {1}.', num(expected, 2), prob ? num(prob.value.sigma, 2) : '—')}</p>
        </div>
      </div>
    </ChartCard>
  );
}

/** Monthly bill of a feature that calls a language model. Prices are inputs because they change often. */
export function LlmCostWidget() {
  const [requestsPerDay, setRequests] = useState(1000);
  const [inputTokens, setInput] = useState(1500);
  const [outputTokens, setOutput] = useState(400);
  const [inputPrice, setInputPrice] = useState(4);
  const [outputPrice, setOutputPrice] = useState(20);
  const r = llmMonthlyCost({ requestsPerDay, inputTokens, outputTokens, inputPrice, outputPrice });
  const positive = (set: (v: number) => void) => (v: number) => set(Math.max(0, v));
  return (
    <ChartCard title={say('What an AI feature costs to run')} subtitle={say('Requests, tokens and the price per million tokens. Take the prices from your provider.')} steps={r.steps}>
      <div className="grid grid-2" style={{ gap: 28 }}>
        <div className="stack">
          <Slider label={say('Requests per day')} value={requestsPerDay} min={0} max={50000} step={100} onChange={setRequests} display={(v) => num(v, 0)} />
          <Slider label={say('Input tokens per request')} value={inputTokens} min={0} max={50000} step={100} onChange={setInput} display={(v) => num(v, 0)} />
          <Slider label={say('Output tokens per request')} value={outputTokens} min={0} max={10000} step={50} onChange={setOutput} display={(v) => num(v, 0)} />
          <div className="grid grid-2">
            <NumberField label={say('Input price')} suffix={say('$ per million')} value={inputPrice} min={0} step={0.1} onChange={positive(setInputPrice)} />
            <NumberField label={say('Output price')} suffix={say('$ per million')} value={outputPrice} min={0} step={0.5} onChange={positive(setOutputPrice)} />
          </div>
        </div>
        <div className="kpi" style={{ alignSelf: 'center' }}>
          <div className="label">{say('Cost per 30-day month')}</div>
          <div className="value num" style={{ fontSize: '2.6rem' }}>{money(r.value.perMonth)}</div>
          <div className="sub num">{say('{0} per request', ltr(`$${r.value.perRequest.toFixed(4)}`))}</div>
        </div>
      </div>
    </ChartCard>
  );
}
