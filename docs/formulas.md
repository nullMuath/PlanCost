# Formulas and constants

Every number in the app comes from the pure functions in `src/engine/`. This page lists each formula, its constants and where it comes from. Functions shown in the UI return `{ value, steps }` so the "Show the formula" panel can print the same formula with the user's numbers substituted.

Sources:

- **[B81]** Boehm, B. W. (1981). *Software Engineering Economics*. Prentice Hall.
- **[B00]** Boehm, B. W. et al. (2000). *Software Cost Estimation with COCOMO II*. Prentice Hall.
- **[IFPUG]** Albrecht, A. J. (1979) and the IFPUG *Function Point Counting Practices Manual*.
- **[P]** Pressman, R. S. *Software Engineering: A Practitioner's Approach* (metrics, estimation, scheduling, risk, quality chapters).
- **[SRE]** Beyer, B. et al. (2016). *Site Reliability Engineering*. O'Reilly (SLOs, error budgets).
- **[COCOMO81]** The COCOMO81 dataset: 63 projects from [B81], as published in the PROMISE Software Engineering Repository (Sayyad Shirabad and Menzies, 2005).
- **[L61]** Little, J. D. C. (1961). "A Proof for the Queuing Formula: L = λW". *Operations Research* 9(3).
- **[MMM]** Brooks, F. P. (1975). *The Mythical Man-Month*. Addison-Wesley.

Defaults (`src/config/app.ts`): labour rate **8,000** per person-month, **160** hours per person-month, Delphi spread threshold **25%**, **2,000** simulation runs.

---

## Estimation

### LOC-based — `estimation/loc.ts` [P]

| Quantity | Formula |
|---|---|
| Effort (PM) | LOC / productivity (LOC/PM) |
| Cost per LOC | rate / productivity |
| Cost | Effort × rate |

### FP-based — `estimation/functionPoints.ts` [P][IFPUG]

Effort = FP / productivity (FP/PM). Cost per FP = rate / productivity.

### Function points — `estimation/functionPoints.ts` [IFPUG]

| Type | Simple | Average | Complex |
|---|---|---|---|
| External inputs (EI) | 3 | 4 | 6 |
| External outputs (EO) | 4 | 5 | 7 |
| External inquiries (EQ) | 3 | 4 | 6 |
| Internal logical files (ILF) | 7 | 10 | 15 |
| External interface files (EIF) | 5 | 7 | 10 |

- CountTotal = Σ count × weight
- 14 general system characteristics Fi, each 0–5 (ΣFi 0..70)
- CAF = 0.65 + 0.01 × ΣFi (range 0.65–1.35)
- FP = CountTotal × CAF

Backfiring (LOC = FP × LOC-per-FP), editable table [P]:

| Language | LOC/FP | Language | LOC/FP |
|---|---|---|---|
| Assembly | 320 | Visual Basic | 32 |
| C | 128 | OO languages | 30 |
| COBOL/Fortran | 105 | Smalltalk | 22 |
| Pascal | 90 | Code generators | 15 |
| Ada | 70 | SQL | 12 |
| C++ | 64 | Spreadsheets | 6 |
| Java | 46 | Graphical | 4 |

### COCOMO I Basic — `estimation/cocomo1.ts` [B81]

E = a × KLOC^b, Tdev = c × E^d, Staff = E / Tdev

| Mode | a | b | c | d |
|---|---|---|---|---|
| Organic | 2.4 | 1.05 | 2.5 | 0.38 |
| Semi-detached | 3.0 | 1.12 | 2.5 | 0.35 |
| Embedded | 3.6 | 1.20 | 2.5 | 0.32 |

### COCOMO I Intermediate — `estimation/cocomo1.ts` [B81]

E = a_i × KLOC^b × EAF, with a_i = 3.2 (organic), 3.0 (semi-detached), 2.8 (embedded); b, c, d as in Basic. EAF = product of the 15 cost-driver multipliers (Nominal = 1.00):

| Driver | VL | L | N | H | VH | XH |
|---|---|---|---|---|---|---|
| RELY Required reliability | 0.75 | 0.88 | 1.00 | 1.15 | 1.40 | |
| DATA Database size | | 0.94 | 1.00 | 1.08 | 1.16 | |
| CPLX Product complexity | 0.70 | 0.85 | 1.00 | 1.15 | 1.30 | 1.65 |
| TIME Execution time constraint | | | 1.00 | 1.11 | 1.30 | 1.66 |
| STOR Main storage constraint | | | 1.00 | 1.06 | 1.21 | 1.56 |
| VIRT Virtual machine volatility | | 0.87 | 1.00 | 1.15 | 1.30 | |
| TURN Computer turnaround time | | 0.87 | 1.00 | 1.07 | 1.15 | |
| ACAP Analyst capability | 1.46 | 1.19 | 1.00 | 0.86 | 0.71 | |
| AEXP Applications experience | 1.29 | 1.13 | 1.00 | 0.91 | 0.82 | |
| PCAP Programmer capability | 1.42 | 1.17 | 1.00 | 0.86 | 0.70 | |
| VEXP Virtual machine experience | 1.21 | 1.10 | 1.00 | 0.90 | | |
| LEXP Language experience | 1.14 | 1.07 | 1.00 | 0.95 | | |
| MODP Modern programming practices | 1.24 | 1.10 | 1.00 | 0.91 | 0.82 | |
| TOOL Use of software tools | 1.24 | 1.10 | 1.00 | 0.91 | 0.83 | |
| SCED Required development schedule | 1.23 | 1.08 | 1.00 | 1.04 | 1.10 | |

### COCOMO II Application Composition — `estimation/cocomo2.ts` [B00]

Object point weights: screens 1 / 2 / 3, reports 2 / 5 / 8 (simple / medium / difficult), 3GL components 10.

Complexity from views (screens) or sections (reports) × data sources (< 4, < 8, 8+):

| Screens: views | < 4 | < 8 | 8+ |
|---|---|---|---|
| < 3 | simple | simple | medium |
| 3–7 | simple | medium | difficult |
| 8+ | medium | difficult | difficult |

| Reports: sections | < 4 | < 8 | 8+ |
|---|---|---|---|
| 0–1 | simple | simple | medium |
| 2–3 | simple | medium | difficult |
| 4+ | medium | difficult | difficult |

- NOP = OP × (100 − %reuse) / 100
- PROD (NOP/PM): very low 4, low 7, nominal 13, high 25, very high 50
- Effort = NOP / PROD (no schedule equation at this stage)

In a project, object points are mapped from FP counts as a rough early-stage view: EI → medium screens, EQ → simple screens, EO → medium reports, one 3GL component per three ILFs.

### COCOMO II Post-Architecture (`estimation/cocomo2.ts`) [B00]

COCOMO II.2000 constants: A = 2.94, B = 0.91, C = 3.67, D = 0.28.

- E = B + 0.01 × ΣSF (five scale factors)
- PM = A × KSLOC^E × Π EM (17 effort multipliers)
- F = D + 0.2 × (E − B)
- TDEV = C × PM_NS^F × SCED% / 100, where PM_NS is the effort without the SCED multiplier
- Staff = PM / TDEV

Scale factor weights (VL / L / N / H / VH / XH):

| Factor | VL | L | N | H | VH | XH |
|---|---|---|---|---|---|---|
| PREC Precedentedness | 6.20 | 4.96 | 3.72 | 2.48 | 1.24 | 0.00 |
| FLEX Development flexibility | 5.07 | 4.05 | 3.04 | 2.03 | 1.01 | 0.00 |
| RESL Architecture / risk resolution | 7.07 | 5.65 | 4.24 | 2.83 | 1.41 | 0.00 |
| TEAM Team cohesion | 5.48 | 4.38 | 3.29 | 2.19 | 1.10 | 0.00 |
| PMAT Process maturity | 7.80 | 6.24 | 4.68 | 3.12 | 1.56 | 0.00 |

Effort multipliers:

| Driver | VL | L | N | H | VH | XH |
|---|---|---|---|---|---|---|
| RELY Required reliability | 0.82 | 0.92 | 1.00 | 1.10 | 1.26 | |
| DATA Database size | | 0.90 | 1.00 | 1.14 | 1.28 | |
| CPLX Product complexity | 0.73 | 0.87 | 1.00 | 1.17 | 1.34 | 1.74 |
| RUSE Developed for reusability | | 0.95 | 1.00 | 1.07 | 1.15 | 1.24 |
| DOCU Documentation match to life-cycle needs | 0.81 | 0.91 | 1.00 | 1.11 | 1.23 | |
| TIME Execution time constraint | | | 1.00 | 1.11 | 1.29 | 1.63 |
| STOR Main storage constraint | | | 1.00 | 1.05 | 1.17 | 1.46 |
| PVOL Platform volatility | | 0.87 | 1.00 | 1.15 | 1.30 | |
| ACAP Analyst capability | 1.42 | 1.19 | 1.00 | 0.85 | 0.71 | |
| PCAP Programmer capability | 1.34 | 1.15 | 1.00 | 0.88 | 0.76 | |
| PCON Personnel continuity | 1.29 | 1.12 | 1.00 | 0.90 | 0.81 | |
| APEX Applications experience | 1.22 | 1.10 | 1.00 | 0.88 | 0.81 | |
| PLEX Platform experience | 1.19 | 1.09 | 1.00 | 0.91 | 0.85 | |
| LTEX Language and tool experience | 1.20 | 1.09 | 1.00 | 0.91 | 0.84 | |
| TOOL Use of software tools | 1.17 | 1.09 | 1.00 | 0.90 | 0.78 | |
| SITE Multisite development | 1.22 | 1.09 | 1.00 | 0.93 | 0.86 | 0.80 |
| SCED Required development schedule | 1.43 | 1.14 | 1.00 | 1.00 | 1.00 | |

SCED% is 75 / 85 / 100 / 130 / 160 for VL / L / N / H / VH.

In a project the model uses the same KLOC as COCOMO I, so the two can be compared directly:

- Effort multipliers are carried over from the COCOMO I ratings (AEXP → APEX, VEXP → PLEX, LEXP → LTEX, VIRT → PVOL, same id otherwise; a rating COCOMO II does not define moves to the nearest one). TURN has no counterpart and MODP is covered by PMAT, so both are dropped.
- Scale factors default from the COCOMO I mode: organic PREC H, FLEX H; semi-detached all Nominal; embedded PREC L, FLEX VL. RESL, TEAM and PMAT stay Nominal unless set.

### Machine learning estimate (`ml/effortModel.ts`, trained by `ml/train.py`) [COCOMO81]

Training data: 63 projects, each with KLOC, the mode, the 15 COCOMO I ratings (turned into Boehm's multipliers) and the actual effort (PM). Details in [ml/README.md](../ml/README.md).

- Features x = [ln KLOC, ln EM_RELY, ..., ln EM_SCED, SD, E, SD × ln KLOC, E × ln KLOC]; target y = ln PM. SD and E are 1 for a semi-detached or embedded project, else 0 (organic is the reference).
- Ridge regression: β = (X₁ᵀX₁ + λP)⁻¹ X₁ᵀy, where X₁ adds a column of ones and P is the identity with 0 for the intercept (the intercept is not penalised). λ is picked from {0, 0.1, 0.3, 1, 3, 10, 30} by leave-one-out error.
- Prediction: ln PM = β0 + Σ β_j × x_j, the same as PM = a_mode × KLOC^b_mode × Π EM_i^β_i with a_mode = e^(β0 + β_mode) and b_mode = β_KLOC + β_mode×KLOC. A weight β_i = 1 means the driver acts exactly as in COCOMO.
- Analogy (k = 3): the 16 base features (size and drivers) are standardised with the training mean and standard deviation; the 3 projects with the smallest Euclidean distance are chosen; PM = mean(PM / KLOC of the 3) × KLOC.
- Accuracy (nested leave-one-out): MRE = |actual − predicted| / actual; MMRE = mean MRE; MdMRE = median MRE; PRED(25) = share of projects with MRE ≤ 0.25. The same measures are reported for Intermediate COCOMO with Boehm's constants as a baseline.
- External test: the final model predicts the 93 NASA93 projects (ml/data/nasa93.arff), which neither it nor Boehm's constants saw; the same measures are reported.

In a project the model uses the same KLOC and COCOMO I ratings. Duration and team for the ML effort use the COCOMO I schedule equation of the project's mode.

### Delphi — `estimation/delphi.ts` [P]

- Spread per task = (max − min) / max; the task is accepted if spread ≤ 25% (configurable).
- Panel effort = Σ task means (hours) / 160.
- Between rounds each expert moves halfway toward the group mean (`convergeRound`, deterministic) to model feedback.

### Reconcile — `estimation/reconcile.ts`

Final effort = mean of LOC, FP, COCOMO I Basic, COCOMO I Intermediate and Delphi. COCOMO II Application Composition (early-stage model) and COCOMO II Post-Architecture (shown for the COCOMO I vs II comparison) are shown but excluded. Agreement = min / max of the included methods.

From the final effort: duration T = c × E^d (COCOMO I constants for the mode), team = E / T, labour budget (BAC) = E × rate.

### Monte Carlo — `estimation/simulation.ts`

Seeded PRNG (mulberry32), 2,000 runs. Per run:

- size factor ~ triangular(0.85, 1.0, 1.35), applied as factor^b
- rating noise ~ uniform(0.90, 1.12)
- effort = E × factor^b × noise; cost = effort × rate
- each risk occurs with its probability and adds its cost

Output: sorted cost curve, P50, P80 (also P10, P90, mean).

### Forecast fan — `estimation/forecastFan.ts`

Reads P10, P50, P80 and P90 from the simulated cost curve, with linear interpolation between its points. The chart draws straight lines from month 0 to those costs at the nominal duration.

## Planning

### PERT — `planning/pert.ts` [P]

te = (O + 4M + P) / 6, σ = (P − O) / 6. Path variance = Σ σ² of the critical-path tasks. P(finish ≤ D) = Φ(z), z = (D − Σte) / √Σσ². Φ uses the Abramowitz–Stegun erf approximation (error < 1.5 × 10⁻⁷).

### Critical path (CPM) — `planning/criticalPath.ts` [P]

Forward pass: ES = max(EF of predecessors), EF = ES + duration. Backward pass: LF = min(LS of successors), LS = LF − duration. Slack = LS − ES; critical tasks have slack 0. Cycles and unknown dependencies are rejected.

### Team — `planning/team.ts` [MMM]

Communication channels = n(n − 1) / 2. Average team = E / T.

### Phases (40-20-40 rule) — `planning/phases.ts` [P]

Requirements 10%, design 30%, coding 20%, testing 30%, deployment 10% of duration and effort (configurable; must sum to 100%).

### Schedule compression — `planning/scheduleCompression.ts` [P]

Software equation: effort scales with (T_nominal / t)^4.

- t ≥ T_nominal: "On track" (effort stays at nominal; the app does not reward stretching)
- 0.75 × T_nominal ≤ t < T_nominal: "Compressed" (+% effort shown)
- t < 0.75 × T_nominal: "Impossible"

## Tracking (earned value) — `tracking/earnedValue.ts`, `tracking/timeline.ts` [P]

- BAC = estimated labour budget
- PV = BAC × min(1, elapsed / T_plan) (linear plan)
- EV = BAC × %complete, AC = actual cost
- SV = EV − PV, SPI = EV / PV, CV = EV − AC, CPI = EV / AC, CSI = CPI × SPI
- EAC = BAC / CPI; forecast finish = T_plan / SPI
- % scheduled = PV / BAC, % complete = EV / BAC
- Months behind/ahead = elapsed − %complete × T_plan (within ±0.1 month = "On schedule")

## Tracking from GitHub — `tracking/github.ts`

These are approximations: GitHub records code and issues, not hours or progress. Each one feeds the earned-value formulas above in place of a slider.

- **Elapsed months** = days since start / 30.44. The start date defaults to the repo's creation date and can be changed.
- **Actual LOC** = max(0, Σ weekly additions − Σ weekly deletions) × share of bytes in counted languages (code frequency statistics). Fallback: Σ bytes of counted languages / 40. Both still count generated or vendored files. Languages can be excluded (JSON, Markdown, HTML and CSS by default).
- **% complete** — one of:
  - *Issues*: Σ points of closed issues / Σ points of all issues. Pull requests are not counted. Points come from labels: `size: XS/S/M/L/XL` = 1/2/3/5/8, or `sp: n` / `points: n`. Unlabelled issues get the average labelled weight, or 1 if none are labelled.
  - *Milestones*: closed / total issues across milestones, so each milestone is weighted by its number of issues.
  - *Size*: min(95%, actual LOC / estimated LOC). The cap is there because size alone cannot show a project is finished.
  - *Automatic*: Issues if the repo has 10 or more issues, otherwise Size. A method without data falls back to the next one, and the formula panel says why. A project marked finished counts as 100%.
- **Actual cost (AC)** ≈ Σ over weeks (active contributors × hours per week) / 160 × labour rate. The default is 20 h per contributor per week. A contributor is active in a week if they authored a commit in it.
- **Throughput forecast** (Monte Carlo, 2,000 runs, fixed seed): each simulated week draws a past week's closed-issue count at random until the remaining issues reach 0. P50 and P85 of the number of weeks give the finish dates.
- **Planned code growth**: the estimated LOC spread over the phases as 0% (requirements), 10% (design), 60% (coding), 25% (testing) and 5% (deployment), linear within each phase.
- **Reality check**: actual productivity = actual LOC / actual person-months, compared with the productivity the estimate assumed. Below 80% means the estimate may be optimistic. If size / estimated size is more than 1.5 × % complete (with % complete > 20%), the system may be bigger than estimated. SPI and CPI come from earned value.

## Reliability — `reliability/availability.ts`, `reliability/slo.ts` [SRE]

- Availability = MTBF / (MTBF + MTTR)
- Serial: A = Π Ai. Parallel (redundant): A = 1 − Π (1 − Ai)
- Allowed downtime = (1 − SLO) × window. Error budget = 1 − SLO
- Burn rate = observed error rate / (1 − SLO)

## Capacity — `capacity/queueing.ts` [L61]

- Utilization law: U = X × S
- Little's Law: L = λ × R
- M/M/1: ρ = λS (per server; ρ = λS / c for c servers), R = S / (1 − ρ). For c > 1 this is the simple even-split approximation, not the full M/M/c formula.
- Servers needed for a target utilization: c = ceil(λS / ρ_target)

## Economics — `economics/*.ts` [B81]

- NPV = −C0 + Σ CF_t / (1 + r)^t
- ROI = (Σ benefits − Σ costs) / Σ costs × 100%
- Payback = first period where the cumulative cash flow ≥ 0 (the chart also interpolates within the year)
- Decision tree: expected cost = Σ (path probability × path cost)
- Build vs buy: cumulative total cost of ownership = upfront + annual × year, over N years

### Running cost of an AI feature — `economics/llmCost.ts`

- Cost per request = (input tokens × input price + output tokens × output price) / 1,000,000, with prices per million tokens
- Cost per month = cost per request × requests per day × 30

## Risk and quality — `risk/exposure.ts`, `quality/dre.ts` [P]

- Risk exposure RE = P × C
- Risk leverage = (RE_before − RE_after) / cost of reduction
- DRE = E / (E + D), where E = errors found before delivery, D = defects found after. Inverse: D = E × (1 − DRE) / DRE

## Validation

`src/engine/validation.ts` holds 17 reference cases with known answers. They run as unit tests (`tests/engine/validation.test.ts`) and are listed on the Validation page with Expected / Got / Match (1% tolerance).
