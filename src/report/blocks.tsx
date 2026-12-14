import type { ReactNode } from 'react';
import { COCOMO_MODE_LABELS, COST_DRIVERS, RATING_LABELS, fanRange, hashSeed, pathProbability, type ProjectEstimate } from '../engine';
import { APP_NAME } from '../config/app';
import { noteText } from '../data/applyChanges';
import { GUEST } from '../data/profiles';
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
import { say, textDir, tr } from '../i18n';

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
      say('Summary'),
      null,
      <>
        <p className={`r-verdict ${v.tone}`}>{v.headline}</p>
        <div className="r-prose">
          {paragraphs(text).map((x, i) => (
            <p key={i} dir={textDir(x)}>{x}</p>
          ))}
          {details.summary && details.model && <p className="r-note">{say('Summary drafted with {0}.', details.model)}</p>}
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
        <Stat strong label={spending ? say('Expected final cost') : say('Most likely cost')} value={money(spending ? eva.eac : e.simulation.p50, true)} note={spending ? say('At today\'s spending rate. Plan: {0}', money(e.budget, true)) : say('80% sure to stay under {0}', money(e.simulation.p80, true))} />
        <Stat strong label={started ? say('Forecast finish') : say('Time needed')} value={started ? when(t.forecastFinish) : say('{0} months', num(e.duration))} note={say('Deadline: {0}', when(p.deadline))} />
        <Stat strong label={say('Team')} value={people(e.team)} note={say('{0} person-months of work', num(e.final.value.effort))} />
      </div>,
    );
    const todo = attention(p, e);
    if (todo.length)
      add(
        'summary',
        'attention',
        <>
          <h3>{say('Needs attention')}</h3>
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
        <h3>{say('What could be done')}</h3>
        <ul>
          {options.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
        <p className="r-note">{started && e.timeline.status.kind === 'behind' ? say('This gives the plan at least an even chance, if the work catches up from being behind today.') : say('This gives the plan at least an even chance of meeting its deadline.')}</p>
      </div>,
    );

  if (has('progress')) {
    if (!started) open('progress', say('Progress'), say('Work has not started, so there is no progress to compare with the plan yet.'));
    else {
      const bars = [
        { label: say('Time used'), value: t.elapsed / e.duration, note: say('{0} of {1} months', num(t.elapsed), num(e.duration)), color: 'var(--chart-grey)' },
        { label: say('Work done'), value: eva.percentComplete, note: say('{0} worth of the plan', money(eva.ev, true)), color: 'var(--chart-1)' },
        { label: say('Money spent'), value: eva.ac / e.budget, note: say('{0} of {1}', money(eva.ac, true), money(e.budget, true)), color: 'var(--forecast)' },
      ];
      const most = Math.max(1, ...bars.map((b) => b.value));
      open(
        'progress',
        say('Progress'),
        say('A project is ahead of its plan when the work done is ahead of the time used and the money spent.'),
        <div className="r-bars">
          {bars.map((b) => (
            <div key={b.label}>
              <b>{b.label}</b>
              <div>
                <i style={{ width: `${(b.value / most) * 100}%`, background: b.color }} />
                {most > 1 && <u style={{ insetInlineStart: `${100 / most}%` }} />}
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
        <Figure title={say('Plan against reality: {0}.', tr(t.status.label).toLowerCase())}>
          <Timeline model={t} />
        </Figure>,
      );
      add(
        'progress',
        'value',
        <div className="r-stats four">
          <Stat label={say('Pace (SPI)')} value={num(eva.spi, 2)} note={eva.spi >= 1 ? say('At or ahead of plan') : say('Behind plan')} />
          <Stat label={say('Value for money (CPI)')} value={spending ? num(eva.cpi, 2) : say('None yet')} note={spending ? (eva.cpi >= 1 ? say('Under budget') : say('Over budget')) : say('No spending recorded')} />
          <Stat label={say('Value of work done')} value={money(eva.ev, true)} note={say('{0} spent to get it', money(eva.ac, true))} />
          <Stat label={say('Cost at completion')} value={money(spending ? eva.eac : e.budget, true)} note={say('Plan: {0}', money(e.budget, true))} />
        </div>,
      );
      if (github)
        add(
          'progress',
          'source',
          <p className="r-note">{[say('Progress is read from the GitHub repository {0}, last synced {1}. Spending is an approximation from weekly activity.', github.cache.snapshot.repo.fullName, longDate(new Date(github.cache.syncedAt))), github.cache.mode === 'offline' && say('This is demo data.')].filter(Boolean).join(' ')}
          </p>,
          12,
        );
      else if (p.checkins?.length)
        add(
          'progress',
          'log',
          <>
            <h3>{say('Latest updates')}</h3>
            <table>
              <thead>
                <tr>
                  <th>{say('Date')}</th>
                  <th>{say('By')}</th>
                  <th className="num">{say('Month')}</th>
                  <th className="num">{say('Done')}</th>
                  <th className="num">{say('Spent')}</th>
                  <th>{say('Note')}</th>
                </tr>
              </thead>
              <tbody>
                {p.checkins.slice(0, 8).map((c) => (
                  <tr key={c.id}>
                    <td>{longDate(new Date(c.at))}</td>
                    <td>{c.by === GUEST.name ? tr(c.by) : c.by}</td>
                    <td className="num">{num(c.elapsed)}</td>
                    <td className="num">{pct(c.percentComplete)}</td>
                    <td className="num">{money(c.actualCost, true)}</td>
                    <td>{noteText(c.note)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>,
        );
    }
  }

  if (has('schedule')) {
    const dated = moment(0, details.start) !== moment(0, '');
    open(
      'schedule',
      say('Schedule'),
      say('The plan takes {0} months with about {1}. The deadline is {2}.', num(e.duration), people(e.team), dated ? when(p.deadline) : say('month {0}', num(p.deadline))),
      <table>
        <thead>
          <tr>
            <th>{say('Phase')}</th>
            <th>{say('Starts')}</th>
            <th>{say('Ends')}</th>
            <th className="num">{say('Effort')}</th>
            <th className="num">{say('Planned cost')}</th>
            <th style={{ width: 160, paddingInlineStart: 22 }}>{say('Done')}</th>
          </tr>
        </thead>
        <tbody>
          {milestones(e).map((m) => (
            <tr key={m.id}>
              <td>
                <b>{tr(m.label)}</b>
              </td>
              <td>{when(m.start)}</td>
              <td>{when(m.end)}</td>
              <td className="num">{say('{0} PM', num(m.effort))}</td>
              <td className="num">{money(m.effort * p.rate, true)}</td>
              <td style={{ paddingInlineStart: 22 }}>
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
    add('schedule', 'note', <p className="r-note">{[say('PM means person-month: one person working for one month. Done assumes phases follow one another.'), !dated && say('Months count from the start of the project.')].filter(Boolean).join(' ')}</p>, 10);
    add(
      'schedule',
      'gantt',
      <Figure title={say('Tasks.')} note={say('Purple tasks decide the finish date: a delay in one delays the project. Grey tasks have some slack. Months from the start.')}>
        <Gantt tasks={e.cpm.tasks} deadline={p.deadline} />
      </Figure>,
    );
    const critical = e.pertTasks.filter((x) => e.cpm.criticalPath.includes(x.id));
    add(
      'schedule',
      'chance',
      <div className="r-split">
        <Figure title={say('Chance the plan meets the deadline.')} width={230}>
          <Gauge value={e.deadlineProbability.value.probability} label={say('By month {0}', num(p.deadline))} />
        </Figure>
        <div>
          <h3>{say('If the deadline moved')}</h3>
          <table>
            <thead>
              <tr>
                <th>{say('Deadline')}</th>
                <th className="num">{say('Chance')}</th>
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
          <p className="r-note">{say('Based on the original plan, before any progress is counted.')}</p>
        </div>
      </div>,
    );
  }

  if (has('budget')) {
    const r = fanRange(e.simulation);
    open(
      'budget',
      say('Budget'),
      [say('A single number would hide the uncertainty, so the plan was simulated 2,000 times. Half of the outcomes cost less than {0}, and 80% cost less than {1}.', money(r.mid), money(r.high)), spending && eva.eac > r.high && say('Spending so far points higher, to {0}.', money(eva.eac))].filter(Boolean).join(' '),
      <Figure title={started ? say('What the plan expected.') : say('Where the cost may land.')} note={say('Dots are dense where a cost is likely.')}>
        <ForecastFan simulation={e.simulation} duration={e.duration} deadline={p.deadline} spent={started ? { elapsed: t.elapsed, cost: eva.ac } : undefined} height={250} />
      </Figure>,
    );
    add(
      'budget',
      'range',
      <div className="r-stats four">
        <Stat label={say('Optimistic (P10)')} value={money(r.low, true)} />
        <Stat label={say('Most likely (P50)')} value={money(r.mid, true)} />
        <Stat strong label={say('Safe budget (P80)')} value={money(r.high, true)} />
        <Stat label={say('Pessimistic (P90)')} value={money(r.top, true)} />
      </div>,
    );
    add(
      'budget',
      'drivers',
      <Figure title={say('What moves the cost most.')} note={say('Each bar shows the cost if only that factor were at its best or its worst.')} width={560}>
        <RangeBars data={e.costDrivers.map((d) => ({ label: d.name, low: d.low, high: d.high, current: d.current }))} format={(x) => money(x, true)} />
      </Figure>,
    );
  }

  if (has('risks')) {
    const { rows, total } = e.riskRegister;
    if (!rows.length) open('risks', say('Risks'), say('No risks are recorded, so the cost range is too optimistic. Record the main risks before relying on it.'));
    else {
      open(
        'risks',
        say('Risks'),
        rows.length === 1 ? say('One risk is recorded. It is worth {0}, which is a sensible reserve to keep aside.', money(total)) : say('{0} risks are recorded. Together they are worth {1}, which is a sensible reserve to keep aside.', rows.length, money(total)),
        <Figure title={say('Likelihood and cost.')} note={say('Numbers match the table. Bigger halos mean more money at risk.')}>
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
                <th style={{ width: 34 }}>{say('No.')}</th>
                <th>{say('Risk')}</th>
                <th className="num">{say('Likely')}</th>
                <th className="num">{say('Cost if it happens')}</th>
                <th className="num">{say('Worth')}</th>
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
    if (!r) open('return', say('Business case'), say('No yearly benefit has been entered, so the return cannot be judged.'));
    else {
      const { cost: c0, npv: value, payback: back, roi: gain } = r;
      open(
        'return',
        say('Business case'),
        value >= 0 ? say('The project is expected to bring in {0} a year and cost {1} a year to run. Over {2} years it is worth doing in today\'s money.', money(annualBenefit), money(annualOperating), years) : say('The project is expected to bring in {0} a year and cost {1} a year to run. Over {2} years it loses money in today\'s money.', money(annualBenefit), money(annualOperating), years),
        <div className="r-stats">
          <Stat strong label={say('Value in today\'s money (NPV)')} value={money(value, true)} note={say('At a {0} discount rate', pct(discountRate))} />
          <Stat strong label={say('Return on cost (ROI)')} value={pct(gain / 100)} note={say('Over {0} years', years)} />
          <Stat strong label={say('Pays for itself in')} value={back.fractional === null ? say('Never') : say('{0} years', num(back.fractional))} note={say('After delivery')} />
        </div>,
      );
      add(
        'return',
        'flow',
        <Figure title={say('Money in and out.')} note={say('Bars are each year. The line adds them up. Year 0 is the most likely cost in the plan, {0}.', money(c0, true))} width={560}>
          <CashflowChart flows={r.flows} cumulative={back.cumulative} />
        </Figure>,
      );
    }
  }

  if (has('method')) {
    open(
      'method',
      say('How it was estimated'),
      say('The system measures {0} function points, a size counted from what people can do with it. That is about {1} lines of {2}. Five methods turned the size into effort, and their average was used.', num(e.fp.value.fp, 0), num(e.loc.value, 0), tr(p.language)),
      <Figure title={say('Effort by method.')} width={560}>
        <Bars data={e.methods.map((m) => ({ label: m.method, value: m.effort, muted: !m.include, note: m.note }))} format={(x) => say('{0} PM', num(x))} reference={e.final.value.effort} referenceLabel={say('Average')} />
      </Figure>,
    );
    const ratings = Object.entries(p.drivers).map(([id, r]) => `${tr(COST_DRIVERS.find((d) => d.id === id)?.name ?? id)}: ${tr(RATING_LABELS[r]).toLowerCase()}`);
    add(
      'method',
      'assumptions',
      <>
        <h3>{say('Assumptions')}</h3>
        <dl className="r-facts">
          <dt>{say('Project type')}</dt>
          <dd>{tr(COCOMO_MODE_LABELS[p.mode])}</dd>
          <dt>{say('Labour rate')}</dt>
          <dd>{say('{0} per person-month', money(p.rate))}</dd>
          <dt>{say('Size counts')}</dt>
          <dd>
            {say('{0} inputs, {1} outputs, {2} searches, {3} groups of data, {4} outside systems', p.counts.EI, p.counts.EO, p.counts.EQ, p.counts.ILF, p.counts.EIF)}</dd>
          {ratings.length > 0 && (
            <>
              <dt>{say('Ratings')}</dt>
              <dd>{ratings.join('. ')}.</dd>
            </>
          )}
          <dt>{say('Phases')}</dt>
          <dd>{say('40% analysis and design, 20% coding, 40% testing and deployment')}</dd>
          <dt>{say('Health ratings')}</dt>
          <dd>{tr(HEALTH_RULES)}</dd>
        </dl>
      </>,
    );
    add('method', 'limits', <p className="r-note">{say('These figures are a forecast, not a quote. They use typical productivity values until the team\'s own past projects are entered.')}</p>, 12);
  }

  if (has('requirements')) {
    const text = (p.requirements || p.description).trim();
    const shown = text.slice(0, APPENDIX_CHARS);
    const [first, ...rest] = paragraphs(shown);
    open('requirements', say('Requirements'), null, <p className="r-line" dir={textDir(first ?? '')}>{first ?? say('No requirements are saved with this project.')}</p>);
    rest.forEach((line, i) => add('requirements', `l${i}`, <p className="r-line" dir={textDir(line)}>{line}</p>, 7));
    if (text.length > shown.length) add('requirements', 'more', <p className="r-note">{say('The text is longer than this report shows. The full version is saved with the project in {0}.', APP_NAME)}</p>);
  }

  if (has('signoff'))
    open(
      'signoff',
      say('Sign-off'),
      say('Signing confirms that this report, dated {0}, was reviewed.', longDate(date)),
      <div className="r-sign">
        {[say('Prepared by'), say('Approved by')].map((who) => (
          <div key={who}>
            <b>{who}</b>
            {[say('Name'), say('Signature'), say('Date')].map((x) => (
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
    <nav className="r-contents" aria-label={say('Contents of the report')}>
      <h2>{say('Contents')}</h2>
      <ol>
        {numbered(sections).map((s, i) => (
          <li key={s.id}>
            <span className="num">{i + 1}</span>
            <span>{tr(s.label)}</span>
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
        <span>{tr(p.status)}</span>
      </div>
      <div className="r-cover-title">
        <p>{say('Project report')}</p>
        <h1 style={{ fontSize: p.name.length > 34 ? 40 : p.name.length > 20 ? 52 : 66 }}>{p.name}</h1>
      </div>
      <ForecastArt estimate={e} seed={hashSeed(p.id)} />
      <div className="r-cover-foot">
        <p className="r-cover-verdict">{verdict(p, e).headline}</p>
        <dl>
          <div>
            <dt>{say('Prepared by')}</dt>
            <dd>{author.name}</dd>
            {author.role && <dd className="quiet">{author.role}</dd>}
          </div>
          {details.preparedFor && (
            <div>
              <dt>{say('Prepared for')}</dt>
              <dd>{details.preparedFor}</dd>
            </div>
          )}
          <div>
            <dt>{say('Date')}</dt>
            <dd>{longDate(date)}</dd>
          </div>
          <div>
            <dt>{say('Stage')}</dt>
            <dd>{isStarted(e) ? say('Month {0} of {1}', num(e.timeline.elapsed), num(e.duration)) : say('Before the start')}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
