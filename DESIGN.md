# PlanCost - Visual Identity & Design System

> **Brand Essence:** *Every number shows its maths. Zero guesswork.*
> **Aesthetic Direction:** **Plumbline** - Architectural drafting precision meets modern software economics.

---

## 1. Brand Story & Positioning

**PlanCost** is a living software estimation, economics, and project-planning workbench. Unlike black-box estimators that invent a single confident number, PlanCost pairs AI-assisted requirement reading with a pure, tested calculation engine (LOC, Function Points, COCOMO I/II, Delphi, PERT, Earned Value, Monte Carlo).

Our visual identity reflects **architectural drafting instruments**:
- **True vertical clarity** - crisp grids, calibrated ticks, and unmistakable visual hierarchy.
- **Honest uncertainty** - probability ranges (P10–P90) rendered as refined cobalt-to-brass drafting clouds rather than opaque guesses.
- **Paper-grade reports** - every screen and exported A4 PDF shares the exact same typographic and color discipline.

---

## 2. Logo System

The **PlanCost Mark** combines three precision symbols into one geometric emblem:
1. **The Datum Bar** (horizontal cobalt line at top) - the baseline plan.
2. **The Plumb-Bob** (suspended warm brass line + cobalt-and-brass triangular weight) - true vertical accuracy and verified maths.
3. **The Calibrated Crosshair** (subtle base ticks & rising forecast arc) - live progress measured against the baseline.

- **Wordmark:** `PlanCost` set in `Archivo Variable` (`font-weight: 760`, subtle variable-width expansion across characters for kinetic presence).
- **Motion:** On interactive surfaces (sidebar, landing page), the suspended plumb-bob carries a gentle, dignified architectural sway (`3.6s ease-in-out`) that pauses cleanly under `prefers-reduced-motion`. On printed PDF covers, it renders completely still.
- **Single Source of Truth:** Product name lives exclusively in `src/config/app.ts` (`APP_NAME = 'PlanCost'`).

---

## 3. Color System (Plumbline Tokens)

Light mode (**Studio Bone**) is the default editorial surface; Dark mode (**Graphite Studio**) adapts seamlessly with high WCAG AA contrast.

| Role | Token | Light Mode (Default) | Dark Mode | Meaning |
|---|---|---|---|---|
| **Canvas** | `--bg` | `#F6F4EE` (Studio Bone) | `#121418` (Deep Graphite) | Architectural drafting paper / slate |
| **Surface** | `--surface` | `#FFFFFF` | `#1A1D24` | Elevated cards, sheets, dialogs |
| **Surface Alt** | `--surface-2` | `#ECE8DF` | `#232731` | Formula panels, inset trays |
| **Border** | `--border` | `#DED9CE` | `#2E3340` | Crisp 1px drafting hairlines |
| **Primary Ink** | `--text` | `#14161A` | `#F6F4EE` | Primary headings & data |
| **Secondary Ink** | `--text-2` | `#525660` | `#A9B0BE` | Captions, axis ticks, labels |
| **Primary Accent** | `--accent` | `#2563EB` (Blueprint Cobalt) | `#60A5FA` | Calculated engine values & primary CTAs |
| **Accent Strong** | `--accent-strong` | `#1D4ED8` | `#93C5FD` | Hover & active emphasis |
| **AI & Uncertainty** | `--maybe` / `--ai` | `#C58F36` (Warm Brass) | `#E0AA4F` | AI suggestions, assumptions, forecast spread |
| **On Track / Good** | `--good` | `#15803D` | `#4ADE80` | Healthy SPI/CPI, feasible deadlines |
| **Warning** | `--warn` | `#B45309` | `#FBBF24` | Compressed schedules, medium risks |
| **Danger / Deadline** | `--bad` | `#DC2626` (Signal Vermilion) | `#F87171` | Overruns, impossible deadlines, destructive actions |
| **Navigation Rail** | `--rail` | `#14161A` (Deep Graphite) | `#0D0F13` | Anchored dark architectural rail |

### Forecast Fan Gradient (Certainty → Uncertainty)
1. `--fan-1`: `#2563EB` / `#60A5FA` (Blueprint Cobalt - known today)
2. `--fan-2`: `#3B82F6` / `#38BDF8` (Drafting Cerulean - near-term)
3. `--fan-3`: `#C58F36` / `#E0AA4F` (Warm Brass - mid-horizon spread)
4. `--fan-4`: `#DC2626` / `#F87171` (Signal Vermilion - tail risk / P90)

---

## 4. Typography (Offline-First)

All fonts are bundled locally via `@fontsource-variable` so PlanCost works 100% offline with zero external CDN requests:
- **Display & UI:** `Archivo Variable` - geometric grotesque with optical width variation (`font-stretch: 106%–118%` on display headlines and KPI figures).
- **Technical & Formulas:** `JetBrains Mono Variable` - used for equations, substituted formula steps, LOC/FP tables, and code/metrics.
- **Numeric Discipline:** All budgets, durations, percentages, and SPI/CPI values use `font-variant-numeric: tabular-nums` (`.num`).

---

## 5. Motion Choreography

Motion in PlanCost feels like **calibrated drafting tools settling into place**-crisp, intentional, never bouncy or noisy:
- **Easing:** `--ease: cubic-bezier(0.22, 1, 0.36, 1)` (swift architectural deceleration).
- **Signature Animations:**
  - **Blueprint Line Draw:** SVG curves and grid rules draw themselves cleanly via `stroke-dashoffset`.
  - **Monte Carlo Settle:** Forecast dots scatter from initial noise and settle into their true simulated coordinates.
  - **Staggered Reveal:** Landing sections and project cards enter with crisp 60–80ms staggered vertical glides.
  - **View Transitions:** Native `document.startViewTransition` smoothly morphs tabs, project titles, and report page views.
- **Accessibility Guarantee:** Every keyframe, parallax offset, and view transition turns off or simplifies automatically under `@media (prefers-reduced-motion: reduce)`.

---

## 6. Dedicated Landing Page (`#/`)

Opening PlanCost at `#/` presents a full-screen, animation-rich **Landing Page** outside the workspace rail:
1. **Architectural Hero:** Subtle animated blueprint drafting grid, kinetic headline, live interactive **"Type an idea → watch the Monte Carlo fan react"** drafting desk right in the hero, and a primary CTA into `#/projects` or `#/new`.
2. **How PlanCost Works (3-Step Pipeline):** Animated drafting flow showing *Describe or Upload → AI Extracts Evidence → Pure Engine Calculates*.
3. **Interactive Capability Showcase:** Multi-model triangulation (5 estimation methods), Plan vs. Reality Earned Value, AI What-If Advisor, and Audit-Ready A4 PDF Reports.
4. **Formula Transparency Strip:** Live proof that every chart shows its exact equation and passes 17 reference validation cases.

---

## 7. Report & Print Identity (`src/report/`)

- **Cover Page:** Deep Graphite (`#14161A`) with faint architectural drafting grid, the PlanCost emblem, and generative Monte Carlo dot-cloud art (`ForecastArt`) in Blueprint Cobalt → Cerulean → Warm Brass → Vermilion.
- **Interior Pages:** Crisp paper white with Graphite typography, Blueprint Cobalt section numbers & accent figures, and Warm Brass highlights-ensuring every exported PDF matches the PlanCost brand seamlessly.
