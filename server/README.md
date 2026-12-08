# API server

A small Express + TypeScript server. `npm run dev` starts it together with the web app. To run it alone, use `npm run dev:server` (with reload) or `npm run start:server`.

- Port: `API_PORT` (default 8787). Vite forwards `/api` to it.
- Settings come from `.env` if present (see `.env.example`). Everything is optional.

## Routes

| Route | What it does |
|---|---|
| `GET /api/health` | `{ ok: true }` |
| `GET /api/github/status` | `{ ok, tokenAvailable }`. Says whether private repos can be read. It never returns the token. |
| `GET /api/github/repos/:owner/:name/...` | Read-only proxy to `api.github.com`. It adds `GITHUB_TOKEN` when set and passes `ETag`, `Link` and rate-limit headers back. `Link` URLs are rewritten to `/api/github`. |
| `GET /api/github/rate_limit` | Proxied as above |
| `/api/ai/*` | Reserved for the real AI provider (returns 501 for now) |

Only `GET` requests to `repos/...` and `rate_limit` are forwarded. Paths containing `..` or `//` are rejected.

## Token safety

`GITHUB_TOKEN` is read from the environment and used only in the upstream request header. It is never sent to the browser, included in a response, or written to a log. The startup message says only whether a token is set. Use a fine-grained, read-only token.

## Structure

```
server/src/
  index.ts              app setup, .env loading, port
  routes/github.ts      GitHub proxy router
  routes/githubProxy.ts pure helpers (path allow-list, header handling), unit-tested
  routes/ai.ts          AI route placeholder
```
