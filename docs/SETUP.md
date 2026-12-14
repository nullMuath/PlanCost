# Setup

The app works without any of this. Each part is optional.

Copy `.env.example` to `.env`, fill in what you need, then restart.

## AI

1. Set `GEMINI_API_KEY`. `GEMINI_MODEL` chooses the model.
2. Restart the server. Its log says whether the AI is on.
3. Run `npm run ai:check` to test it with real requests. They count towards the key's limits.

To use Claude instead, leave the Gemini key empty and set `AI_API_KEY`, or `AI_USE_LOGIN=1` for the machine's Anthropic sign-in (`ant auth login`).

The key is used only by the server. When the AI is on, requirements and project figures are sent to its provider. Check the provider's data terms, which can differ between free and paid keys. A profile can switch the AI off.

## Accounts and sync

1. Create a Supabase project and run `supabase/schema.sql` in its SQL editor.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then restart.

## GitHub tracking

Open a project, then **More actions** → **Connect GitHub** → **GitHub**.

- **Offline demo:** tick **Use the demo repository**.
- **Public repository:** enter `owner/name` or a GitHub URL. No token is needed. Without one, GitHub allows 60 requests per hour.
- **Private repository:** set `GITHUB_TOKEN` to a fine-grained, read-only token and restart the server. It is never sent to the browser.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Web app on port 5173 and API server on port 8787 |
| `npm test` | Unit tests |
| `npm run typecheck` | Type check |
| `npm run build` | Type check and production build |
