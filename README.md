<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo.svg" width="460" alt="PlanCost">
</picture>

**Know what your software project will cost before you build it.**

![React](https://img.shields.io/badge/React-19-61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6) ![Node](https://img.shields.io/badge/Node-20.12%2B-339933) ![Tests](https://img.shields.io/badge/Tests-Vitest-success) ![Languages](https://img.shields.io/badge/Languages-English%20%7C%20Arabic-C58F36)

<img src="docs/screenshots/projects.png" width="750" alt="PlanCost dashboard: describe a system and see its cost, duration and team">

[Features](#features) • [Screenshots](#screenshots) • [Installation](#installation) • [Usage](#usage) • [Documentation](#documentation)

</div>

Describe what you want to build and PlanCost estimates the cost, time and team. Then it tracks the real progress against that plan.

## Features

| Feature | Description |
|---|---|
| **Estimates** | Compares five classic methods and gives a likely cost and a safe budget |
| **COCOMO I vs COCOMO II** | Basic, Intermediate and Post-Architecture side by side on the same size, with duration and team |
| **Machine Learning** | An effort model trained on 63 real projects (COCOMO81), the most similar past projects, and its measured accuracy |
| **Planning** | Phases, team size and the chance of meeting the deadline |
| **Tracking** | Plan against reality, by hand or from a GitHub repository |
| **AI Assistant** | Drafts requirements, suggests sizes and risks, and answers "what if" questions |
| **Reports** | A clean PDF with the sections you choose |
| **Visible Formulas** | Results come with the formula behind them |
| **Arabic and English** | One button switches the whole app |
| **Works Offline** | No account or AI key needed |

## Screenshots

<div align="center">

**Overview**: is the project on time and on budget, and what to do next.
<img src="docs/screenshots/overview.png" width="750" alt="Project overview">

<br><br>

| Progress | New Estimate |
|:---:|:---:|
| <img src="docs/screenshots/progress.png" width="400" alt="Progress"> | <img src="docs/screenshots/estimate.png" width="400" alt="New estimate"> |
| The plan compared with real progress | Suggested sizes you can check and change |

| Reports | Arabic |
|:---:|:---:|
| <img src="docs/screenshots/report.png" width="400" alt="Report builder"> | <img src="docs/screenshots/arabic.png" width="400" alt="Dashboard in Arabic"> |
| Choose the sections and save as PDF | The whole app, right to left |

</div>

## Installation

Requires **Node 20.12 or newer**.

```bash
git clone https://github.com/nullMuath/PlanCost.git
cd PlanCost
npm install
npm run dev
```

Then open http://localhost:5173.

To turn on the AI, copy `.env.example` to `.env`, add your `GEMINI_API_KEY` and restart. Accounts and private GitHub repositories are covered in [Setup](docs/SETUP.md).

## Usage

1. Click **New estimate** and describe your project, or upload a document.
2. Check the suggested size, deadline and risks.
3. Open the project to see its cost, plan and formulas.
4. Update the progress as you work, or connect a GitHub repository.

## Documentation

- [Setup](docs/SETUP.md): AI, accounts and GitHub tracking
- [Formulas](docs/formulas.md): every formula and its source
- [Server](server/README.md): the API
- [Contributing](CONTRIBUTING.md): rules for changing the code
- [Machine learning](ml/README.md): the data, training and evaluation of the effort model

## Team

CPIT-456 group project, Faculty of Computing and Information Technology, King Abdulaziz University.

| Member | GitHub |
|---|---|
| Hassan Ahmed Asiri | [HsnAQA](https://github.com/HsnAQA) |
| Muath Abbas Eissa | [nullMuath](https://github.com/nullMuath) |
| Osama Mazhud Al-Ghamdi | |

---

## License

All rights reserved © 2026 Hassan Ahmed Asiri, Muath Abbas Eissa and Osama Mazhud Al-Ghamdi (the PlanCost team).
