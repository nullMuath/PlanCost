# API server

A small Express + TypeScript server. `npm run dev` starts it together with the web app. To run it alone, use `npm run dev:server` (with reload) or `npm run start:server`.

- Port: `API_PORT` (default 8787). Vite forwards `/api` to it.
- Address: `API_HOST` (default `127.0.0.1`, so other devices cannot reach it).
- Settings come from `.env` if present (see `.env.example`). Everything is optional.

## Routes

| Route | What it does |
|---|---|
| `GET /api/health` | `{ ok: true }` |
| `GET /api/github/status` | `{ ok, tokenAvailable }`. Says whether private repos can be read. It never returns the token. |
| `GET /api/github/repos/:owner/:name/...` | Read-only proxy to `api.github.com`. It adds `GITHUB_TOKEN` when set and passes `ETag`, `Link` and rate-limit headers back. `Link` URLs are rewritten to `/api/github`. |
| `GET /api/github/rate_limit` | Proxied as above |
| `GET /api/ai/status` | `{ ok, available, name, company }`. Says which AI is configured, never its key. |
| `POST /api/ai/draft` | `{ idea }` → `{ value, trace }` with draft requirements, assumptions and open questions |
| `POST /api/ai/sizing` | `{ requirements }` → `{ value, trace }` with suggested inputs |
| `POST /api/ai/risks` | `{ project, text? }` → `{ value, trace }` with suggested risks |
| `POST /api/ai/summary` | `{ project }` → `{ value, trace }` with a report summary, and any figures in it that are not in the project |
| `POST /api/ai/chat` | `{ project, turns, ... }` → one JSON event per line: `text`, `whatif`, `open`, `trace` or `error` |

Only `GET` requests to `repos/...` and `rate_limit` are forwarded. Paths containing `..` or `//` are rejected.

The AI routes return 503 until `GEMINI_API_KEY`, `AI_API_KEY` or `AI_USE_LOGIN=1` is set. Gemini is used when its key is set, otherwise Claude.

In chat the model has four tools. The calculation engine runs on the server for the first three.

| Tool | What it does |
|---|---|
| `run_what_if` | Tests a change. If it misses the deadline, the engine also returns the nearest plans that would work. |
| `suggest_changes` | Offers a plan the person can apply. Nothing is saved until they do. |
| `make_changes` | Changes the project because the person said so. The app saves it and offers an undo. |
| `open_tab` | Opens a section of the project, or its report |

 `trace` reports the model, tokens and engine calls. Model output is checked before it is returned: values are limited to valid ranges, and quotes that are not in the text are dropped.

## Token safety

`GITHUB_TOKEN` is read from the environment and used only in the upstream request header. It is never sent to the browser, included in a response, or written to a log. The startup message says only whether a token is set. Use a fine-grained, read-only token. `GEMINI_API_KEY` and `AI_API_KEY` are handled the same way.

## Structure

```
server/src/
  index.ts              app setup, .env loading, port
  vercel.ts             entry of the Vercel function, bundled into api/[...path].js
  routes/github.ts      GitHub proxy router
  routes/githubProxy.ts pure helpers (path allow-list, header handling), unit-tested
  routes/ai.ts          AI routes: draft, sizing, risks, summary and chat
  ai/                   prompts and tools, Gemini and Claude connections, error messages
```

## Deploying on Vercel

Vercel runs the API as plain Node modules, which cannot load the extensionless imports of the shared code in `src/`. So `npm run build:api` bundles `server/src/vercel.ts` into one file, `api/[...path].js`, and that file is committed and deployed. Run `npm run build:api` after changing the server or code it uses; a test fails when the bundle is out of date.
