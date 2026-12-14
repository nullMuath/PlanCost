# PlanCost

A web app for estimating and tracking software projects.

It estimates cost, schedule and team size from a project's requirements, using several models side by side. Then it tracks real progress against that estimate, either by hand or from a GitHub repository. Every result is shown visually, together with the formula behind it.

## Features

- **Estimation:** lines of code, function points, COCOMO I (Basic and Intermediate), COCOMO II, Delphi, and a Monte Carlo simulation for a P50/P80 confidence range.
- **Planning:** phases, critical path (Gantt), PERT probability of meeting a deadline, team size, schedule compression.
- **Tracking:** a project timeline with earned value (SPI, CPI, forecast finish and cost).
  - Progress can be entered by hand.
  - Or it can come from a GitHub repository: burn-up with P50/P85 finish dates, code growth vs plan, weekly activity, and estimate vs reality.
- **Engineering and economics tools:** availability, capacity and response time, NPV / ROI / payback, decision trees, total cost of ownership, risk exposure.
- **AI** (Gemini or Claude). The calculation engine does all the maths, and each answer shows how it was made.
  - Turns a one-line idea into draft requirements, or reads a document you already have (PDF, Word or text).
  - Suggests the size, with quotes as evidence, and proposes risks.
  - Works as an assistant on the open project. Ask "what if we shorten the deadline?" and it tests the idea, advises, offers a plan that works, and changes the project when you agree. Every change can be undone.
  - Without a key, built-in keyword rules are used instead and labelled as such.
- **Reports:** a formal PDF for one project with health, progress, schedule, budget, risks and business case. You choose the sections. The AI can write the summary, and figures it did not get from the project are pointed out.
- **Profiles:** name, role and defaults for new estimates, kept in the browser. Progress updates are signed.
- **Accounts (optional):** sign in with email to sync your profile, projects and history between devices. Without Supabase set up, everything stays in the browser.
- **Arabic and English:** one button switches the whole app, right to left included: pages, charts, formulas, reports, and what the AI writes and asks.
- **Everyday use:** search with Ctrl K, edit, duplicate, import, download, undo, and light and dark themes.

## Screenshots

**Projects:** describe a system and see its forecast, then every estimate at a glance.

![Projects](docs/screenshots/projects.png)

**Overview:** the project on one page. A plain verdict with the changes that would fix it, what to do next, health of time, cost, risk and estimate, the plan against reality, the cost range, what is being built, the biggest risks and the return.

![Project overview](docs/screenshots/overview.png)

**Progress:** the plan compared with real progress, by hand or from GitHub.

![Progress](docs/screenshots/progress.png)

| Estimate | Deadline and team | Tools |
|---|---|---|
| ![Estimate](docs/screenshots/estimate.png) | ![Deadline and team](docs/screenshots/schedule.png) | ![Tools](docs/screenshots/tools.png) |

**Reports:** choose what to include and save it as a PDF.

![Report builder](docs/screenshots/report.png)

## Getting started

Requires Node 20.12 or newer.

```bash
npm install
npm run dev        # web app on http://localhost:5173 and API server on port 8787
npm test           # unit tests
npm run typecheck
npm run build
```

The app works without any setup, network or GitHub connection.

### AI (optional)

1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`. `GEMINI_MODEL` chooses the model.
2. Restart the server. Its log says whether the AI is on.
3. Run `npm run ai:check` to test it with real requests. They count towards the key's limits.

To use Claude instead, leave the Gemini key empty and set `AI_API_KEY`, or `AI_USE_LOGIN=1` for the machine's Anthropic sign-in (`ant auth login`).

The key is used only by the server. When the AI is on, requirements and project figures are sent to its provider. Check the provider's data terms, which can differ between free and paid keys. A profile can switch the AI off.

### Accounts and sync (optional)

1. Create a Supabase project and run `supabase/schema.sql` in its SQL editor.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`, then restart.

### GitHub tracking (optional)

- **Offline demo:** open a project → **More actions** → **Connect GitHub** → GitHub → tick **Use the demo repository**.
- **Public repository:** enter `owner/name` or a GitHub URL in the same dialog. No token is needed. Without one, GitHub allows 60 requests per hour.
- **Private repository:**
  1. Copy `.env.example` to `.env`.
  2. Set `GITHUB_TOKEN` to a fine-grained, read-only token.
  3. Restart the server.

  The token is used only by the server and is never sent to the browser.

## Project structure

```
src/
  config/       app name and defaults
  engine/       pure calculation engine (estimation, planning, tracking, reliability, capacity, economics, risk, quality)
  github/       GitHub client, sync and tracking store
  ai/           AI client, what-if changes, checks on model output, built-in rules
  report/       what a report contains, its pages and print styles
  i18n/         the language switch and the Arabic dictionary
  data/         sample projects, storage, document reading, profiles, drafts, demo data
  components/   UI components and SVG charts
  pages/        app pages
server/         Express API (GitHub proxy, AI)
scripts/        live AI check
tests/          unit tests
docs/           formulas and sample requirements
```

## Docs

- [Formulas and sources](docs/formulas.md)
- [Server](server/README.md)
- [Contributing](CONTRIBUTING.md)

## Tech

Vite, React, TypeScript, Express, Vitest. Gemini over HTTPS, Claude through the Anthropic SDK. The charts are hand-built in SVG.
