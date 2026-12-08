# EstiMate

A web app for estimating and tracking software projects.

It estimates cost, schedule and team size from a project's requirements, using several models side by side. Then it tracks real progress against that estimate, either by hand or from a GitHub repository. Every result is shown visually, together with the formula behind it.

## Features

- **Estimation:** lines of code, function points, COCOMO I (Basic and Intermediate), COCOMO II, Delphi, and a Monte Carlo simulation for a P50/P80 confidence range.
- **Planning:** phases, critical path (Gantt), PERT probability of meeting a deadline, team size, schedule compression.
- **Tracking:** a project timeline with earned value (SPI, CPI, forecast finish and cost).
  - Progress can be entered by hand.
  - Or it can come from a GitHub repository: burn-up with P50/P85 finish dates, code growth vs plan, weekly activity, and estimate vs reality.
- **Engineering and economics tools:** availability, capacity and response time, NPV / ROI / payback, decision trees, total cost of ownership, risk exposure.
- **AI assistance (mocked):** suggests sizing inputs from requirements text and explains charts. All calculations are done by the engine, not the AI.

## Screenshots

**Projects:** every estimate at a glance, with status, budget and progress.

![Projects](docs/screenshots/projects.png)

**Project overview:** the plan as a timeline, with "you are here", forecast finish and earned value. Here progress comes from a connected repository.

![Project overview](docs/screenshots/overview.png)

**Activity (GitHub tracking):** a burn-up with P50/P85 finish dates, code growth vs plan, and weekly activity.

![Activity](docs/screenshots/activity.png)

| Estimate models | Schedule and team | Tools |
|---|---|---|
| ![Estimate](docs/screenshots/estimate.png) | ![Schedule](docs/screenshots/schedule.png) | ![Tools](docs/screenshots/tools.png) |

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

### GitHub tracking (optional)

- **Offline demo:** open a project → **Connect GitHub** → GitHub → tick **Use the demo repository**.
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
  ai/           AI interface and mock provider
  data/         sample projects, storage, demo data
  components/   UI components and SVG charts
  pages/        app pages
server/         Express API (GitHub proxy)
tests/          unit tests
docs/           formulas and sample requirements
```

## Docs

- [Formulas and sources](docs/formulas.md)
- [Server](server/README.md)
- [Contributing](CONTRIBUTING.md)

## Tech

Vite, React, TypeScript, Express, Vitest. The charts are hand-built in SVG.
