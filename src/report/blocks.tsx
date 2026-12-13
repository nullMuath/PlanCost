import type { ReactNode } from 'react';
import { COCOMO_MODE_LABELS, COST_DRIVERS, RATING_LABELS, fanRange, hashSeed, pathProbability, type ProjectEstimate } from '../engine';
import { APP_NAME } from '../config/app';
import type { StoredProject } from '../data/store';
import type { GithubView } from '../github/tracking';
import { statusUpdate } from '../ai/localAssistant';
import { Bars } from '../components/charts/Bars';
import { CashflowChart } from '../components/charts/CashflowChart';
import { ForecastArt } from '../components/charts/ForecastArt';
import { ForecastFan } from '../components/charts/ForecastFan';
import { Gantt } from '../components/charts/Gantt';
import { Gauge } from '../components/charts/Gauge';
import { RangeBars } from '../components/charts/RangeBars';
import { RiskMap } from '../components/charts/RiskMap';
import { Timeline } from '../components/charts/Timeline';
import { Mark, Wordmark } from '../components/Logo';
import { money, num, pct, people } from '../components/format';
import { attention, verdict } from '../components/verdict';
import { HEALTH_RULES, SECTIONS, businessReturn, deadlinesToCompare, health, isStarted, longDate, milestones, moment, paragraphs, waysOut, type ReportDetails, type SectionId } from './report';

export interface ReportData {
  project: StoredProject;
  estimate: ProjectEstimate;
  github: GithubView | null;
  details: ReportDetails;
  author: { name: string; role: string };
  date: Date;
  sections: SectionId[];
}

/** One piece that is never cut by a page break. */
export interface Block {
  key: string;
  section: SectionId;
  gap: number;
  node: ReactNode;
}

const GAP = 22;
const ROWS_PER_PIECE = 10;
/** Longer requirements stay in the app, so the appendix never buries the report. */
const APPENDIX_CHARS = 12_000;

/** The sections that get a heading and a number, in order. */
export const numbered = (sections: SectionId[]) => SECTIONS.filter((s) => s.id !== 'cover' && s.id !== 'contents' && sections.includes(s.id));

const Stat = ({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) => (
  <div className={`r-stat ${strong ? 'strong' : ''}`}>
    <span>{label}</span>
    <b className="num">{value}</b>
    {note && <small>{note}</small>}
  </div>
);

const Figure = ({ title, note, children, width }: { title: string; note?: ReactNode; children: ReactNode; width?: number }) => (
  <figure className="r-figure">
    <figcaption>
      <b>{title}</b>
      {note && <span> {note}</span>}
    </figcaption>
    <div style={{ maxWidth: width }}>{children}</div>
  </figure>
);

const chunks = <T,>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** The report as a list of pieces. Pages are filled with them in order. */
export function reportBlocks({ project: p, estimate: e, github, details, date, sections }: ReportData): Block[] {
  const out: Block[] = [];
  const t = e.timeline;
  const { eva } = t;
  const started = isStarted(e);
  const spending = started && eva.ac > 0 && Number.isFinite(eva.eac);
  const when = (m: number) => moment(m, details.start);
  const has = (id: SectionId) => sections.includes(id);
  const order = numbered(sections);
  const add = (section: SectionId, key: string, node: ReactNode, gap = GAP) => out.push({ section, key: `${section}-${key}`, gap, node });
  /** The first piece of a section carries its heading, so a heading never ends a page. */
  const open = (id: SectionId, title: string, lead: ReactNode, node?: ReactNode) =>
    add(
      id,
      'start',
      <>
        <h2>
          <span>{order.findIndex((s) => s.id === id) + 1}</span> {title}
        </h2>
        {lead && <p className="r-lead">{lead}</p>}
        {node}
      </>,
      38,
    );

  if (has('summary')) {
    const v = verdict(p, e);
    const text = details.summary.trim() || statusUpdate(p).split('\n\n').slice(1).join('\n');
    open(
      'summary',
      'Summary',
      null,
      <>
        <p className={`r-verdict ${v.tone}`}>{v.headline}</p>
        <div className="r-prose">
          {paragraphs(text).map((x, i) => (
            <p key={i}>{x}</p>
          ))}
          {details.summary && details.model && <p className="r-note">Summary drafted with {details.model}.</p>}
        </div>
      </>,
    );
    add(
      'summary',
      'health',
      <div className="r-health">
        {health(p, e).map((h) => (
          <div key={h.area} className={h.tone}>
            <span>{h.area}</span>
            <b>
              <i className={`status-dot ${h.tone}`} aria-hidden="true" /> {h.word}
            </b>
            <small>{h.detail}</small>
          </div>
        ))}
      </div>,
    );
    add(
      'summary',
      'figures',
      <div className="r-stats">
        <Stat strong label={spending ? 'Expected final cost' : 'Most likely cost'} value={money(spending ? eva.eac : e.simulation.p50, true)} note={spending ? `At today's spending rate. Plan: ${money(e.budget, true)}` : `80% sure to stay under ${money(e.simulation.p80, true)}`} />
        <Stat strong label={started ? 'Forecast finish' : 'Time needed'} value={started ? when(t.forecastFinish) : `${num(e.duration)} months`} note={`Deadline: ${when(p.deadline)}`} />
        <Stat strong label="Team" value={people(e.team)} note={`${num(e.final.value.effort)} person-months of work`} />
      </div>,
    );
    const todo = attention(p, e);
    if (todo.length)
      add(
        'summary',
        'attention',
        <>
          <h3>Needs attention</h3>
          <ul className="r-attention">
            {todo.map((a) => (
              <li key={a.text}>
                <i className={`status-dot ${a.tone}`} aria-hidden="true" /> {a.text}
              </li>
            ))}
          </ul>
        </>,
      );
  }

  const options = waysOut(p, e);
  if (has('summary') && options.length)
    add(
      'summary',
      'options',
      <div className="r-options">
        <h3>What could be done</h3>
        <ul>
          {options.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
        <p className="r-note">This gives the plan at least an even chance{started && e.timeline.status.kind === 'behind' ? ', if the work catches up from being behind today.' : ' of meeting its deadline.'}</p>
      </div>,
    );

  if (has('progress')) {
    if (!started) open('progress', 'Progress', 'Work has not started, so there is no progress to compare with the plan yet.');
    else {
      const bars = [
        { label: 'Time used', value: t.elapsed / e.duration, note: `${num(t.elapsed)} of ${num(e.duration)} months`, color: 'var(--chart-grey)' },
        { label: 'Work done', value: eva.percentComplete, note: `${money(eva.ev, true)} worth of the plan`, color: 'var(--chart-1)' },
        { label: 'Money spent', value: eva.ac / e.budget, note: `${money(eva.ac, true)} of ${money(e.budget, true)}`, color: 'var(--forecast)' },
      ];
      const most = Math.max(1, ...bars.map((b) => b.value));
      open(
        'progress',
        'Progress',
        'A project is ahead of its plan when the work done is ahead of the time used and the money spent.',
        <div className="r-bars">
          {bars.map((b) => (
            <div key={b.label}>
              <b>{b.label}</b>
              <div>
                <i style={{ width: `${(b.value / most) * 100}%`, background: b.color }} />
                {most > 1 && <u style={{ left: `${100 / most}%` }} />}
              </div>
              <strong className="num">{pct(b.value)}</strong>
              <small>{b.note}</small>
            </div>
          ))}
        </div>,
      );
      add(
        'progress',
        'timeline',
        <Figure title={`Plan against reality: ${t.status.label.toLowerCase()}.`}>
          <Timeline model={t} />
        </Figure>,
      );
      add(
        'progress',
        'value',
        <div className="r-stats four">
          <Stat label="Pace (SPI)" value={num(eva.spi, 2)} note={eva.spi >= 1 ? 'At or ahead of plan' : 'Behind plan'} />
          <Stat label="Value for money (CPI)" value={spending ? num(eva.cpi, 2) : 'None yet'} note={spending ? (eva.cpi >= 1 ? 'Under budget' : 'Over budget') : 'No spending recorded'} />
          <Stat label="Value of work done" value={money(eva.ev, true)} note={`${money(eva.ac, true)} spent to get it`} />
          <Stat label="Cost at completion" value={money(spending ? eva.eac : e.budget, true)} note={`Plan: ${money(e.budget, true)}`} />
        </div>,
      );
      if (github)
        add(
          'progress',
          'source',
          <p className="r-note">
            Progress is read from the GitHub repository {github.cache.snapshot.repo.fullName}, last synced {longDate(new Date(github.cache.syncedAt))}. Spending is an approximation from weekly activity.
            {github.cache.mode === 'offline' && ' This is demo data.'}
          </p>,
          12,
        );
      else if (p.checkins?.length)
        add(
          'progress',
          'log',
          <>
            <h3>Latest updates</h3>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>By</th>
                  <th className="num">Month</th>
                  <th className="num">Done</th>
                  <th className="num">Spent</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {p.checkins.slice(0, 8).map((c) => (
                  <tr key={c.id}>
                    <td>{longDate(new Date(c.at))}</td>
                    <td>{c.by}</td>
                    <td className="num">{num(c.elapsed)}</td>
                    <td className="num">{pct(c.percentComplete)}</td>
                    <td className="num">{money(c.actualCost, true)}</td>
                    <td>{c.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>,
        );
    }
  }

  if (has('schedule')) {
    const dated = !when(0).startsWith('Month');
    open(
      'schedule',
      'Schedule',
      `The plan takes ${num(e.duration)} months with about ${people(e.team)}. The deadline is ${dated ? when(p.deadline) : `month ${num(p.deadline)}`}.`,
      <table>
        <thead>
          <tr>
            <th>Phase</th>
            <th>Starts</th>
            <th>Ends</th>
            <th className="num">Effort</th>
            <th className="num">Planned cost</th>
            <th style={{ width: 160, paddingLeft: 22 }}>Done</th>
          </tr>
        </thead>
        <tbody>
          {milestones(e).map((m) => (
            <tr key={m.id}>
              <td>
                <b>{m.label}</b>
              </td>
              <td>{when(m.start)}</td>
              <td>{when(m.end)}</td>
              <td className="num">{num(m.effort)} PM</td>
              <td className="num">{money(m.effort * p.rate, true)}</td>
              <td style={{ paddingLeft: 22 }}>
                <span className="r-done">
                  <span>
                    <i style={{ width: `${m.done * 100}%` }} />
                  </span>
                  <span className="num">{pct(m.done)}</span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>,
    );
    add('schedule', 'note', <p className="r-note">PM means person-month: one person working for one month. Done assumes phases follow one another.{!dated && ' Months count from the start of the project.'}</p>, 10);
    add(
      'schedule',
      'gantt',
      <Figure title="Tasks." note="Purple tasks decide the finish date: a delay in one delays the project. Grey tasks have some slack. Months from the start.">
        <Gantt tasks={e.cpm.tasks} deadline={p.deadline} />
      </Figure>,
    );
    const critical = e.pertTasks.filter((x) => e.cpm.criticalPath.includes(x.id));
    add(
      'schedule',
      'chance',
      <div className="r-split">
        <Figure title="Chance the plan meets the deadline." width={230}>
          <Gauge value={e.deadlineProbability.value.probability} label={`By month ${num(p.deadline)}`} />
        </Figure>
        <div>
          <h3>If the deadline moved</h3>
          <table>
            <thead>
              <tr>
                <th>Deadline</th>
                <th className="num">Chance</th>
              </tr>
            </thead>
            <tbody>
              {deadlinesToCompare(p).map((d) => (
                <tr key={d}>
                  <td>{when(d)}</td>
                  <td className="num">
                    <b>{pct(pathProbability(critical, d).value.probability)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="r-note">Based on the original plan, before any progress is counted.</p>
        </div>
      </div>,
    );
  }

  if (has('budget')) {
    const r = fanRange(e.simulation);
    open(
      'budget',
      'Budget',
      `A single number would hide the uncertainty, so the plan was simulated 2,000 times. Half of the outcomes cost less than ${money(r.mid)}, and 80% cost less than ${money(r.high)}.${spending && eva.eac > r.high ? ` Spending so far points higher, to ${money(eva.eac)}.` : ''}`,
      <Figure title={started ? 'What the plan expected.' : 'Where the cost may land.'} note="Dots are dense where a cost is likely.">
        <ForecastFan simulation={e.simulation} duration={e.duration} deadline={p.deadline} spent={started ? { elapsed: t.elapsed, cost: eva.ac } : undefined} height={250} />
      </Figure>,
    );
    add(
      'budget',
      'range',
      <div className="r-stats four">
        <Stat label="Optimistic (P10)" value={money(r.low, true)} />
        <Stat label="Most likely (P50)" value={money(r.mid, true)} />
        <Stat strong label="Safe budget (P80)" value={money(r.high, true)} />
        <Stat label="Pessimistic (P90)" value={money(r.top, true)} />
      </div>,
    );
    add(
      'budget',
      'drivers',
      <Figure title="What moves the cost most." note="Each bar shows the cost if only that factor were at its best or its worst." width={560}>
        <RangeBars data={e.costDrivers.map((d) => ({ label: d.name, low: d.low, high: d.high, current: d.current }))} format={(x) => money(x, true)} />
      </Figure>,
    );
  }

  if (has('risks')) {
    const { rows, total } = e.riskRegister;
    if (!rows.length) open('risks', 'Risks', 'No risks are recorded, so the cost range is too optimistic. Record the main risks before relying on it.');
    else {
      open(
        'risks',
        'Risks',
        `${rows.length === 1 ? 'One risk is' : `${rows.length} risks are`} recorded. ${rows.length === 1 ? 'It is' : 'Together they are'} worth ${money(total)}, which is a sensible reserve to keep aside.`,
        <Figure title="Likelihood and cost." note="Numbers match the table. Bigger halos mean more money at risk.">
          <RiskMap rows={rows} budget={e.budget} />
        </Figure>,
      );
      chunks(rows, ROWS_PER_PIECE).forEach((part, i) =>
        add(
          'risks',
          `rows${i}`,
          <table>
            <thead>
              <tr>
                <th style={{ width: 34 }}>No.</th>
                <th>Risk</th>
                <th className="num">Likely</th>
                <th className="num">Cost if it happens</th>
                <th className="num">Worth</th>
              </tr>
            </thead>
            <tbody>
              {part.map((x, j) => (
                <tr key={x.id}>
                  <td>{i * ROWS_PER_PIECE + j + 1}</td>
                  <td>{x.name}</td>
                  <td className="num">{pct(x.probability)}</td>
                  <td className="num">{money(x.cost)}</td>
                  <td className="num">
                    <b>{money(x.exposure)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>,
        ),
      );
    }
  }

  if (has('return')) {
    const { annualBenefit, annualOperating, years, discountRate } = p.economics;
    const r = businessReturn(p, e);
    if (!r) open('return', 'Business case', 'No yearly benefit has been entered, so the return cannot be judged.');
    else {
      const { cost: c0, npv: value, payback: back, roi: gain } = r;
      open(
        'return',
        'Business case',
        `The project is expected to bring in ${money(annualBenefit)} a year and cost ${money(annualOperating)} a year to run. Over ${years} years it ${value >= 0 ? 'is worth doing' : 'loses money'} in today's money.`,
        <div className="r-stats">
          <Stat strong label="Value in today's money (NPV)" value={money(value, true)} note={`At a ${pct(discountRate)} discount rate`} />
          <Stat strong label="Return on cost (ROI)" value={`${num(gain, 0)}%`} note={`Over ${years} years`} />
          <Stat strong label="Pays for itself in" value={back.fractional === null ? 'Never' : `${num(back.fractional)} years`} note="After delivery" />
        </div>,
      );
      add(
        'return',
        'flow',
        <Figure title="Money in and out." note={`Bars are each year. The line adds them up. Year 0 is the most likely cost in the plan, ${money(c0, true)}.`} width={560}>
          <CashflowChart flows={r.flows} cumulative={back.cumulative} />
        </Figure>,
      );
    }
  }

  if (has('method')) {
    open(
      'method',
      'How it was estimated',
      `The system measures ${num(e.fp.value.fp, 0)} function points, a size counted from what people can do with it. That is about ${num(e.loc.value, 0)} lines of ${p.language}. Five methods turned the size into effort, and their average was used.`,
      <Figure title="Effort by method." width={560}>
        <Bars data={e.methods.map((m) => ({ label: m.method, value: m.effort, muted: !m.include, note: m.note }))} format={(x) => `${num(x)} PM`} reference={e.final.value.effort} referenceLabel="Average" />
      </Figure>,
    );
    const ratings = Object.entries(p.drivers).map(([id, r]) => `${COST_DRIVERS.find((d) => d.id === id)?.name ?? id}: ${RATING_LABELS[r].toLowerCase()}`);
    add(
      'method',
      'assumptions',
      <>
        <h3>Assumptions</h3>
        <dl className="r-facts">
          <dt>Project type</dt>
          <dd>{COCOMO_MODE_LABELS[p.mode]}</dd>
          <dt>Labour rate</dt>
          <dd>{money(p.rate)} per person-month</dd>
          <dt>Size counts</dt>
          <dd>
            {p.counts.EI} inputs, {p.counts.EO} outputs, {p.counts.EQ} searches, {p.counts.ILF} groups of data, {p.counts.EIF} outside systems
          </dd>
          {ratings.length > 0 && (
            <>
              <dt>Ratings</dt>
              <dd>{ratings.join('. ')}.</dd>
            </>
          )}
          <dt>Phases</dt>
          <dd>40% analysis and design, 20% coding, 40% testing and deployment</dd>
          <dt>Health ratings</dt>
          <dd>{HEALTH_RULES}</dd>
        </dl>
      </>,
    );
    add('method', 'limits', <p className="r-note">These figures are a forecast, not a quote. They use typical productivity values until the team's own past projects are entered.</p>, 12);
  }

  if (has('requirements')) {
    const text = (p.requirements || p.description).trim();
    const shown = text.slice(0, APPENDIX_CHARS);
    const [first, ...rest] = paragraphs(shown);
    open('requirements', 'Requirements', null, <p className="r-line">{first ?? 'No requirements are saved with this project.'}</p>);
    rest.forEach((line, i) => add('requirements', `l${i}`, <p className="r-line">{line}</p>, 7));
    if (text.length > shown.length) add('requirements', 'more', <p className="r-note">The text is longer than this report shows. The full version is saved with the project in {APP_NAME}.</p>);
  }

  if (has('signoff'))
    open(
      'signoff',
      'Sign-off',
      `Signing confirms that this report, dated ${longDate(date)}, was reviewed.`,
      <div className="r-sign">
        {['Prepared by', 'Approved by'].map((who) => (
          <div key={who}>
            <b>{who}</b>
            {['Name', 'Signature', 'Date'].map((x) => (
              <p key={x}>
                {x} <span />
              </p>
            ))}
          </div>
        ))}
      </div>,
    );

  return out;
}

export function Contents({ sections, pageOf }: { sections: SectionId[]; pageOf: (id: SectionId) => number | undefined }) {
  return (
    <nav className="r-contents" aria-label="Contents of the report">
      <h2>Contents</h2>
      <ol>
        {numbered(sections).map((s, i) => (
          <li key={s.id}>
            <span className="num">{i + 1}</span>
            <span>{s.label}</span>
            <i aria-hidden="true" />
            <span className="num">{pageOf(s.id) ?? ''}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Cover({ project: p, estimate: e, details, author, date }: ReportData) {
  return (
    <div className="r-cover">
      <div className="r-cover-top">
        <span className="brand">
          <Mark />
          <Wordmark />
        </span>
        <span>{p.status}</span>
      </div>
      <div className="r-cover-title">
        <p>Project report</p>
        <h1 style={{ fontSize: p.name.length > 34 ? 40 : p.name.length > 20 ? 52 : 66 }}>{p.name}</h1>
      </div>
      <ForecastArt estimate={e} seed={hashSeed(p.id)} />
      <div className="r-cover-foot">
        <p className="r-cover-verdict">{verdict(p, e).headline}</p>
        <dl>
          <div>
            <dt>Prepared by</dt>
            <dd>{author.name}</dd>
            {author.role && <dd className="quiet">{author.role}</dd>}
          </div>
          {details.preparedFor && (
            <div>
              <dt>Prepared for</dt>
              <dd>{details.preparedFor}</dd>
            </div>
          )}
          <div>
            <dt>Date</dt>
            <dd>{longDate(date)}</dd>
          </div>
          <div>
            <dt>Stage</dt>
            <dd>{isStarted(e) ? `Month ${num(e.timeline.elapsed)} of ${num(e.duration)}` : 'Before the start'}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
