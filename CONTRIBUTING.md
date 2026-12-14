# Contributing

Thanks for helping.

## Setup

```bash
npm install
npm run dev      # start the app
npm test         # run the engine tests
npm run build    # type-check and build
```

Node 20 or newer.

## Rules

1. **The engine is pure.** Code in `src/engine/` has no React, no AI, no network and no storage. Same input, same output.
2. **The AI never does maths.** AI code (`src/ai/`) only proposes inputs and explains results. Every number shown comes from the engine.
3. **Show the formula.** Engine functions used in the UI return `{ value, steps }` (see `src/engine/formulaTrace.ts`).
4. **Test every formula.** Add or update tests in `tests/engine/`. If you change a formula or constant, update `docs/formulas.md` with its source.
5. **One name constant.** The product name lives only in `src/config/app.ts` (`APP_NAME`). Do not hard-code it in the UI.
6. **Accessibility.** Real buttons and labels, keyboard support, contrast ≥ 4.5:1. Colour is never the only signal: pair red/green with a text label.
7. **Two languages.** Wrap every text people see in `say()` from `src/i18n/` and add its Arabic to the dictionary there. Use `start` and `end` in styles, not `left` and `right`. A test lists anything missing.
8. **No secrets.** Never commit `.env` or keys. Use `.env.example` for placeholders.

## Commits

One plain line saying what changed, such as `added a risk map`. Keep each commit to one change.

## Pull requests

- Describe what changed and why.
- `npm test` and `npm run build` must pass.
- Include a screenshot for UI changes.
