import { useDeferredValue, useMemo, useState } from 'react';
import { mockSuggestSizing } from '../ai/mockProvider';
import { APP_NAME } from '../config/app';
import { computeProject } from '../engine';
import { useAuth } from '../data/auth';
import { applySuggestion, draftToProject, emptyDraft, saveDraft } from '../data/draft';
import { useProfiles } from '../data/profiles';
import { navigate } from '../router';
import { Avatar } from '../components/Avatar';
import { ForecastFan } from '../components/charts/ForecastFan';
import { money, num, people } from '../components/format';
import { Icon } from '../components/icons';
import { Mark, Wordmark } from '../components/Logo';
import './landing.css';

const PRESETS = [
  {
    id: 'fitness',
    label: 'Fitness App',
    text: `Members register and book fitness classes online.
They pay by card and can cancel a booking.
Trainers view their schedule on a phone.
The system emails reminders and a monthly attendance report.
We need it in 5 months.`,
  },
  {
    id: 'commerce',
    label: 'Marketplace',
    text: `Sellers list products with inventory tracking and order fulfillment.
Buyers search, filter, checkout with Stripe, and track shipments.
Admins moderate disputes, payouts, and monthly revenue analytics.
We need it in 9 months.`,
  },
  {
    id: 'embedded',
    label: 'Flight Controller',
    text: `Real-time embedded telemetry sensor fusion and PID flight stabilization.
Telemetry logs stream to a ground station with automated safety fail-safes.
Firmware diagnostics and calibration checks run before launch.
Target delivery is 14 months.`,
  },
] as const;

/** Dedicated architectural landing page for PlanCost. */
export function Landing() {
  const { active } = useProfiles();
  const auth = useAuth();
  const [presetId, setPresetId] = useState<string>(PRESETS[0].id);
  const [text, setText] = useState<string>(PRESETS[0].text);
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
          <nav className="landing-links" aria-label="Landing sections">
            <a href="#/projects">Projects</a>
            <a href="#/reports">PDF Reports</a>
            <a href="#/tools">Calculators</a>
            <a href="#/validation">Validation</a>
          </nav>
          <div className="landing-nav-actions">
            <a className="btn btn-sm" href="#/projects">
              Open Workspace
            </a>
            <a className="btn btn-primary btn-sm btn-sheen" href="#/new">
              New Estimate
            </a>
            {auth.user ? (
              <a className="profile-trigger" href="#/profile" style={{ textDecoration: 'none' }}>
                <Avatar profile={active} size="sm" />
                <span className="profile-trigger-name">{active.name}</span>
              </a>
            ) : (
              <a className="btn btn-ghost btn-sm" href="#/login">
                Sign In
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="landing-inner">
        {/* Hero with Live Interactive Drafting Desk */}
        <section className="lp-hero" aria-labelledby="lp-hero-heading">
          <div className="lp-hero-copy">
            <div className="lp-eyebrow">
              <i aria-hidden="true" />
              5 Models · 2,000 Monte Carlo Runs · Verified Maths
            </div>
            <h1 id="lp-hero-heading" className="lp-title">
              Software cost &amp; schedule, <span>drafted to the decimal.</span>
            </h1>
            <p className="lp-sub">
              Nobody knows what software will cost before it is built. {APP_NAME} reads your requirements, triangulates five classic estimation models, simulates 2,000 outcomes, and tracks real progress against the plan—showing every formula along the way.
            </p>
            <div className="lp-cta-row">
              <a className="btn btn-primary btn-sheen" href="#/projects">
                Open Workspace →
              </a>
              <a className="btn" href="#/new">
                <Icon name="plus" /> Start New Estimate
              </a>
              <a className="btn btn-ghost" href="#/reports">
                <Icon name="report" /> Preview A4 Report
              </a>
            </div>
            <div className="lp-metrics">
              <div>
                <strong className="num">5 Models</strong>
                <span>LOC, FP, COCOMO I/II, Delphi</span>
              </div>
              <div>
                <strong className="num">17 / 17</strong>
                <span>Reference cases verified</span>
              </div>
              <div>
                <strong className="num">100%</strong>
                <span>Formula trace on every chart</span>
              </div>
            </div>
          </div>

          <div className="lp-desk" aria-label="Interactive live forecast preview">
            <div className="lp-desk-head">
              <span className="lp-desk-title">Live Drafting Desk</span>
              <div className="lp-presets" role="group" aria-label="Sample systems">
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
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="lp-quick-spec">Describe a system—watch the forecast fan react live</label>
              <textarea
                id="lp-quick-spec"
                className="input"
                value={text}
                onChange={(e) => {
                  setPresetId('custom');
                  setText(e.target.value);
                }}
                placeholder="Write a few sentences about what you are building and your target deadline..."
              />
            </div>

            {preview ? (
              <>
                <div className="lp-desk-readout">
                  <div>
                    <span className="small muted">Most likely (P50) </span>
                    <b className="num">{money(preview.e.simulation.p50, true)}</b>
                  </div>
                  <div className="small muted num">
                    {num(preview.e.duration)} mo · {people(preview.e.team)} · 80% sure under {money(preview.e.simulation.p80, true)}
                  </div>
                </div>
                <div className="lp-desk-chart">
                  <ForecastFan simulation={preview.e.simulation} duration={preview.e.duration} deadline={preview.p.deadline} height={210} />
                </div>
              </>
            ) : (
              <p className="muted small">Write at least a sentence to calculate a live forecast.</p>
            )}

            <div className="lp-desk-foot">
              <span className="small muted">Runs offline in your browser · AI optional</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={text.trim().length < 10}
                onClick={() => {
                  saveDraft({ ...emptyDraft(active), requirements: text });
                  navigate('/new');
                }}
              >
                Build full estimate →
              </button>
            </div>
          </div>
        </section>

        {/* 3-Step Pipeline */}
        <section className="lp-section" aria-labelledby="lp-how-heading">
          <div className="lp-section-head">
            <span className="lp-kicker">Workflow</span>
            <h2 id="lp-how-heading">AI reads the words. A tested engine does the maths.</h2>
            <p>Language models are great at reading specifications and unreliable at arithmetic—so {APP_NAME} keeps them strictly separated.</p>
          </div>
          <div className="lp-pipeline">
            <article className="lp-step">
              <span className="lp-step-num">01 / SPECIFY</span>
              <h3>From one sentence or PDF to structured counts</h3>
              <p>Type a rough idea or drop a requirements PDF/DOCX. AI suggests Function Points, cost drivers, and risks—attaching direct quotes from your text as evidence.</p>
            </article>
            <article className="lp-step">
              <span className="lp-step-num">02 / TRIANGULATE</span>
              <h3>Five models reconciled into a confidence range</h3>
              <p>Instead of one fragile guess, LOC, Function Points, COCOMO I Basic &amp; Intermediate, and Delphi run side by side with a 2,000-run Monte Carlo simulation.</p>
            </article>
            <article className="lp-step">
              <span className="lp-step-num">03 / TRACK &amp; REPORT</span>
              <h3>Plan vs. reality, ready for the boardroom</h3>
              <p>Update progress manually or sync a GitHub repository to compute Earned Value (SPI/CPI), test what-if deadlines with AI, and export a formatted A4 PDF report.</p>
            </article>
          </div>
        </section>

        {/* Capabilities Bento */}
        <section className="lp-section" aria-labelledby="lp-cap-heading">
          <div className="lp-section-head">
            <span className="lp-kicker">Capabilities</span>
            <h2 id="lp-cap-heading">Built for engineers who defend their numbers.</h2>
            <p>Every screen separates executive clarity from deep mathematical proof, with formulas always one click away.</p>
          </div>
          <div className="lp-bento">
            <article className="lp-feature">
              <div className="lp-feature-top">
                <div className="lp-feature-icon">
                  <Icon name="projects" />
                </div>
                <span className="lp-feature-tag">Estimation &amp; Planning</span>
              </div>
              <h3>Critical Path, PERT &amp; Schedule Compression</h3>
              <p>Visualize phase splits, slack, and Brooks&apos; communication overhead. Test aggressive deadlines against the Software Equation&apos;s impossible zone before committing.</p>
              <div className="lp-feature-bar">
                <span>CPM Gantt</span> · <span>PERT P(finish ≤ D)</span> · <span>Brooks n(n−1)/2</span>
              </div>
            </article>

            <article className="lp-feature">
              <div className="lp-feature-top">
                <div className="lp-feature-icon brass">
                  <Icon name="assistant" />
                </div>
                <span className="lp-feature-tag">AI What-If Advisor</span>
              </div>
              <h3>An assistant that pushes back with real maths</h3>
              <p>Ask &ldquo;What if we cut the deadline to 3 months?&rdquo; The assistant calls the calculation engine, warns when the plan breaks, and proposes a feasible adjustment you can apply or undo.</p>
              <div className="lp-feature-bar">
                <span>Gemini / Claude</span> · <span>Engine tool calls</span> · <span>1-click Undo</span>
              </div>
            </article>

            <article className="lp-feature">
              <div className="lp-feature-top">
                <div className="lp-feature-icon">
                  <Icon name="report" />
                </div>
                <span className="lp-feature-tag">Executive Reports</span>
              </div>
              <h3>Live A4 PDF Report Builder</h3>
              <p>Toggle sections with Short, Manager, or Everything presets. Every project gets generative Monte Carlo cover art and an AI summary that flags any unsupported figures.</p>
              <div className="lp-feature-bar">
                <span>Live A4 Pagination</span> · <span>Generative Cover</span> · <span>Print-Ready PDF</span>
              </div>
            </article>

            <article className="lp-feature">
              <div className="lp-feature-top">
                <div className="lp-feature-icon brass">
                  <Icon name="tools" />
                </div>
                <span className="lp-feature-tag">Engineering Economics</span>
              </div>
              <h3>NPV, ROI, Reliability &amp; Capacity Tools</h3>
              <p>Justify build-vs-buy decisions with decision trees and TCO curves, model M/M/1 queueing latency, check SLO error budgets, and estimate AI token operating costs.</p>
              <div className="lp-feature-bar">
                <span>NPV / Payback</span> · <span>M/M/1 Queueing</span> · <span>Series/Parallel SLO</span>
              </div>
            </article>
          </div>
        </section>

        {/* Proof & Transparency Band */}
        <section className="lp-proof" aria-labelledby="lp-proof-heading">
          <div>
            <span className="lp-kicker" style={{ color: '#e0aa4f' }}>
              Auditable by Design
            </span>
            <h2 id="lp-proof-heading" style={{ marginTop: 8 }}>
              Every figure shows its exact substitution.
            </h2>
            <p>
              Click <strong>Show the formula</strong> on any chart in {APP_NAME} to inspect the published equation with your project&apos;s numbers substituted in step by step—backed by 17 live reference validation tests.
            </p>
            <div className="lp-proof-actions">
              <a className="btn btn-primary btn-sheen" href="#/projects">
                Enter {APP_NAME} Workspace →
              </a>
              <a className="btn btn-ghost-dark" href="#/validation">
                <Icon name="check" /> Inspect 17 Validation Cases
              </a>
            </div>
          </div>

          <div className="lp-formula-card" aria-label="Sample formula trace">
            <div className="lp-formula-row">
              <span>COCOMO I Effort</span>
              <b>E = a · KLOC^b · EAF</b>
            </div>
            <div className="lp-formula-row">
              <span>Earned Value Forecast</span>
              <b>EAC = BAC / CPI</b>
            </div>
            <div className="lp-formula-row">
              <span>Schedule Compression</span>
              <b className="brass">E&apos; = E · (T₀ / t)⁴</b>
            </div>
            <div className="lp-formula-row">
              <span>Reference Suite</span>
              <b className="good">17 / 17 Passed · Offline</b>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="row" style={{ gap: 10 }}>
            <Mark />
            <strong>{APP_NAME}</strong>
            <span>— Software engineering &amp; economics workbench.</span>
          </div>
          <div className="lp-footer-links">
            <a href="#/projects">Projects</a>
            <a href="#/new">New Estimate</a>
            <a href="#/reports">Reports</a>
            <a href="#/tools">Tools</a>
            <a href="#/validation">Validation</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
