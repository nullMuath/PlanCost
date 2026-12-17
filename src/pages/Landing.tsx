import { useDeferredValue, useMemo, useState } from 'react';
import { mockSuggestSizing } from '../ai/mockProvider';
import { APP_NAME } from '../config/app';
import { computeProject } from '../engine';
import { useAuth } from '../data/auth';
import { applySuggestion, draftToProject, emptyDraft, saveDraft } from '../data/draft';
import { profileName, useProfiles } from '../data/profiles';
import { navigate } from '../router';
import { Avatar } from '../components/Avatar';
import { ForecastFan } from '../components/charts/ForecastFan';
import { money, num, people } from '../components/format';
import { Icon } from '../components/icons';
import { LangSwitch } from '../components/LangSwitch';
import { Mark, Wordmark } from '../components/Logo';
import './landing.css';
import { mark, say, sayx, tr } from '../i18n';

const PRESETS = [
  {
    id: 'fitness',
    label: mark('Fitness App'),
    text: mark(`Members register and book fitness classes online.
They pay by card and can cancel a booking.
Trainers view their schedule on a phone.
The system emails reminders and a monthly attendance report.
We need it in 5 months.`),
  },
  {
    id: 'commerce',
    label: mark('Marketplace'),
    text: mark(`Sellers list products with inventory tracking and order fulfillment.
Buyers search, filter, checkout with Stripe, and track shipments.
Admins moderate disputes, payouts, and monthly revenue analytics.
We need it in 9 months.`),
  },
  {
    id: 'embedded',
    label: mark('Flight Controller'),
    text: mark(`Real-time embedded telemetry sensor fusion and PID flight stabilization.
Telemetry logs stream to a ground station with automated safety fail-safes.
Firmware diagnostics and calibration checks run before launch.
Target delivery is 14 months.`),
  },
];

/** Dedicated architectural landing page for PlanCost. */
export function Landing() {
  const { active } = useProfiles();
  const auth = useAuth();
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  // A preset is kept in English and shown in the current language. Typed text stays as it is.
  const [typed, setText] = useState(PRESETS[0].text);
  const text = tr(typed);
  const deferred = useDeferredValue(text);

  const preview = useMemo(() => {
    if (deferred.trim().length < 10) return null;
    const p = draftToProject(applySuggestion({ ...emptyDraft(active), requirements: deferred }, mockSuggestSizing(deferred), active));
    return p && { p, e: computeProject(p) };
  }, [deferred, active]);

  return (
    <div className="landing">
      <div className="landing-grid-bg" aria-hidden="true" />

      <header className="landing-nav">
        <div className="landing-nav-inner">
          <a className="landing-brand" href="#/">
            <Mark />
            <Wordmark />
          </a>
          <nav className="landing-links" aria-label={say('Landing sections')}>
            <a href="#/projects">{say('Projects')}</a>
            <a href="#/reports">{say('PDF Reports')}</a>
            <a href="#/tools">{say('Calculators')}</a>
            <a href="#/validation">{say('Validation')}</a>
          </nav>
          <div className="landing-nav-actions">
            <LangSwitch />
            <a className="btn btn-sm wide-only" href="#/projects">{say('Open Workspace')}</a>
            <a className="btn btn-primary btn-sm btn-sheen wide-only" href="#/new">{say('New Estimate')}</a>
            {auth.user ? (
              <a className="profile-trigger" href="#/profile" style={{ textDecoration: 'none' }}>
                <Avatar profile={active} size="sm" />
                <span className="profile-trigger-name">{profileName(active)}</span>
              </a>
            ) : (
              <a className="btn btn-ghost btn-sm" href="#/login">{say('Sign In')}</a>
            )}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="landing-inner">
        {/* Hero with Live Interactive Drafting Desk */}
        <section className="lp-hero" aria-labelledby="lp-hero-heading">
          <div className="lp-hero-copy">
            <div className="lp-eyebrow">
              {sayx('{0}5 Models · 2,000 Monte Carlo Runs · Verified Maths', <i aria-hidden="true" />)}</div>
            <h1 id="lp-hero-heading" className="lp-title">{sayx('Software cost & schedule, {0}', <span>{say('drafted to the decimal.')}</span>)}
            </h1>
            <p className="lp-sub">{say('Nobody knows what software will cost before it is built. {0} reads your requirements, triangulates five classic estimation models, simulates 2,000 outcomes, and tracks real progress against the plan, showing every formula along the way.', APP_NAME)}</p>
            <div className="lp-cta-row">
              <a className="btn btn-primary btn-sheen" href="#/projects">{say('Open Workspace →')}</a>
              <a className="btn" href="#/new">
                <Icon name="plus" />{' '}{say('Start New Estimate')}</a>
              <a className="btn btn-ghost" href="#/reports">
                <Icon name="report" />{' '}{say('Preview A4 Report')}</a>
            </div>
            <div className="lp-metrics">
              <div>
                <strong className="num">{say('5 Models')}</strong>
                <span>{say('LOC, FP, COCOMO I/II, Delphi')}</span>
              </div>
              <div>
                <strong className="num"><bdi dir="ltr">17 / 17</bdi></strong>
                <span>{say('Reference cases verified')}</span>
              </div>
              <div>
                <strong className="num">100%</strong>
                <span>{say('Formula trace on every chart')}</span>
              </div>
            </div>
          </div>

          <div className="lp-desk" aria-label={say('Interactive live forecast preview')}>
            <div className="lp-desk-head">
              <span className="lp-desk-title">{say('Live Drafting Desk')}</span>
              <div className="lp-presets" role="group" aria-label={say('Sample systems')}>
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="lp-preset"
                    aria-pressed={presetId === p.id}
                    onClick={() => {
                      setPresetId(p.id);
                      setText(p.text);
                    }}
                  >
                    {tr(p.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="lp-quick-spec">{say('Describe a system and watch the forecast fan react live')}</label>
              <textarea
                id="lp-quick-spec"
                dir="auto"
                className="input"
                value={text}
                onChange={(e) => {
                  setPresetId('custom');
                  setText(e.target.value);
                }}
                placeholder={say('Write a few sentences about what you are building and your target deadline...')}
              />
            </div>

            {preview ? (
              <>
                <div className="lp-desk-readout">
                  <div>
                    <span className="small muted">{say('Most likely (P50)')}{' '}</span>
                    <b className="num">{money(preview.e.simulation.p50, true)}</b>
                  </div>
                  <div className="small muted num">
                    {say('{0} mo · {1} · 80% sure under {2}', num(preview.e.duration), people(preview.e.team), money(preview.e.simulation.p80, true))}
                  </div>
                </div>
                <div className="lp-desk-chart">
                  <ForecastFan simulation={preview.e.simulation} duration={preview.e.duration} deadline={preview.p.deadline} height={210} />
                </div>
              </>
            ) : (
              <p className="muted small">{say('Write at least a sentence to calculate a live forecast.')}</p>
            )}

            <div className="lp-desk-foot">
              <span className="small muted">{say('Runs offline in your browser · AI optional')}</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={text.trim().length < 10}
                onClick={() => {
                  saveDraft({ ...emptyDraft(active), requirements: text });
                  navigate('/new');
                }}
              >{say('Build full estimate →')}</button>
            </div>
          </div>
        </section>

        {/* 3-Step Pipeline */}
        <section className="lp-section" aria-labelledby="lp-how-heading">
          <div className="lp-section-head">
            <span className="lp-kicker">{say('Workflow')}</span>
            <h2 id="lp-how-heading">{say('AI reads the words. A tested engine does the maths.')}</h2>
            <p>{say('Language models are great at reading specifications and unreliable at arithmetic, so {0} keeps them strictly separated.', APP_NAME)}</p>
          </div>
          <div className="lp-pipeline">
            <article className="lp-step">
              <span className="lp-step-num">{say('01 / SPECIFY')}</span>
              <h3>{say('From one sentence or PDF to structured counts')}</h3>
              <p>{say('Type a rough idea or drop a requirements PDF/DOCX. AI suggests Function Points, cost drivers, and risks, attaching direct quotes from your text as evidence.')}</p>
            </article>
            <article className="lp-step">
              <span className="lp-step-num">{say('02 / TRIANGULATE')}</span>
              <h3>{say('Five models reconciled into a confidence range')}</h3>
              <p>{say('Instead of one fragile guess, LOC, Function Points, COCOMO I Basic & Intermediate, and Delphi run side by side with a 2,000-run Monte Carlo simulation.')}</p>
            </article>
            <article className="lp-step">
              <span className="lp-step-num">{say('03 / TRACK & REPORT')}</span>
              <h3>{say('Plan vs. reality, ready for the boardroom')}</h3>
              <p>{say('Update progress manually or sync a GitHub repository to compute Earned Value (SPI/CPI), test what-if deadlines with AI, and export a formatted A4 PDF report.')}</p>
            </article>
          </div>
        </section>

        {/* Capabilities Bento */}
        <section className="lp-section" aria-labelledby="lp-cap-heading">
          <div className="lp-section-head">
            <span className="lp-kicker">{say('Capabilities')}</span>
            <h2 id="lp-cap-heading">{say('Built for engineers who defend their numbers.')}</h2>
            <p>{say('Every screen separates executive clarity from deep mathematical proof, with formulas always one click away.')}</p>
          </div>
          <div className="lp-bento">
            <article className="lp-feature">
              <div className="lp-feature-top">
                <div className="lp-feature-icon">
                  <Icon name="projects" />
                </div>
                <span className="lp-feature-tag">{say('Estimation & Planning')}</span>
              </div>
              <h3>{say('Critical Path, PERT & Schedule Compression')}</h3>
              <p>{say('Visualize phase splits, slack, and Brooks’ communication overhead. Test aggressive deadlines against the Software Equation’s impossible zone before committing.')}</p>
              <div className="lp-feature-bar">
                <span>{say('CPM Gantt')}</span> · <span>{say('PERT P(finish ≤ D)')}</span> · <span>{say('Brooks n(n−1)/2')}</span>
              </div>
            </article>

            <article className="lp-feature">
              <div className="lp-feature-top">
                <div className="lp-feature-icon brass">
                  <Icon name="assistant" />
                </div>
                <span className="lp-feature-tag">{say('AI What-If Advisor')}</span>
              </div>
              <h3>{say('An assistant that pushes back with real maths')}</h3>
              <p>{say('Ask “What if we cut the deadline to 3 months?” The assistant calls the calculation engine, warns when the plan breaks, and proposes a feasible adjustment you can apply or undo.')}</p>
              <div className="lp-feature-bar">
                <span>{say('Gemini / Claude')}</span> · <span>{say('Engine tool calls')}</span> · <span>{say('1-click Undo')}</span>
              </div>
            </article>

            <article className="lp-feature">
              <div className="lp-feature-top">
                <div className="lp-feature-icon">
                  <Icon name="report" />
                </div>
                <span className="lp-feature-tag">{say('Executive Reports')}</span>
              </div>
              <h3>{say('Live A4 PDF Report Builder')}</h3>
              <p>{say('Toggle sections with Short, Manager, or Everything presets. Every project gets generative Monte Carlo cover art and an AI summary that flags any unsupported figures.')}</p>
              <div className="lp-feature-bar">
                <span>{say('Live A4 Pagination')}</span> · <span>{say('Generative Cover')}</span> · <span>{say('Print-Ready PDF')}</span>
              </div>
            </article>

            <article className="lp-feature">
              <div className="lp-feature-top">
                <div className="lp-feature-icon brass">
                  <Icon name="tools" />
                </div>
                <span className="lp-feature-tag">{say('Engineering Economics')}</span>
              </div>
              <h3>{say('NPV, ROI, Reliability & Capacity Tools')}</h3>
              <p>{say('Justify build-vs-buy decisions with decision trees and TCO curves, model M/M/1 queueing latency, check SLO error budgets, and estimate AI token operating costs.')}</p>
              <div className="lp-feature-bar">
                <span>{say('NPV / Payback')}</span> · <span>{say('M/M/1 Queueing')}</span> · <span>{say('Series/Parallel SLO')}</span>
              </div>
            </article>
          </div>
        </section>

        {/* Proof & Transparency Band */}
        <section className="lp-proof" aria-labelledby="lp-proof-heading">
          <div>
            <span className="lp-kicker" style={{ color: '#e0aa4f' }}>{say('Auditable by Design')}</span>
            <h2 id="lp-proof-heading" style={{ marginTop: 8 }}>{say('Every figure shows its exact substitution.')}</h2>
            <p>{sayx('Click {0} on any chart in {1} to inspect the published equation with your project’s numbers substituted in step by step, backed by 17 live reference validation tests.', <strong>{say('Show the formula')}</strong>, APP_NAME)}</p>
            <div className="lp-proof-actions">
              <a className="btn btn-primary btn-sheen" href="#/projects">{say('Enter {0} Workspace →', APP_NAME)}</a>
              <a className="btn btn-ghost-dark" href="#/validation">
                <Icon name="check" />{' '}{say('Inspect 17 Validation Cases')}</a>
            </div>
          </div>

          <div className="lp-formula-card" aria-label={say('Sample formula trace')}>
            <div className="lp-formula-row">
              <span>{say('COCOMO I Effort')}</span>
              <b dir="ltr">E = a · KLOC^b · EAF</b>
            </div>
            <div className="lp-formula-row">
              <span>{say('Earned Value Forecast')}</span>
              <b dir="ltr">EAC = BAC / CPI</b>
            </div>
            <div className="lp-formula-row">
              <span>{say('Schedule Compression')}</span>
              <b className="brass" dir="ltr">E&apos; = E · (T₀ / t)⁴</b>
            </div>
            <div className="lp-formula-row">
              <span>{say('Reference Suite')}</span>
              <b className="good">{say('17 / 17 Passed · Offline')}</b>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="row" style={{ gap: 10 }}>
            <Mark />
            <strong>{APP_NAME}</strong>
            <span>{say('Software engineering & economics workbench.')}</span>
          </div>
          <div className="lp-footer-links">
            <a href="#/projects">{say('Projects')}</a>
            <a href="#/new">{say('New Estimate')}</a>
            <a href="#/reports">{say('Reports')}</a>
            <a href="#/tools">{say('Tools')}</a>
            <a href="#/validation">{say('Validation')}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
