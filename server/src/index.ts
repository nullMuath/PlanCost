import { createApp } from './app.ts';
import { aiName } from './routes/ai.ts';

// Load .env if present (Node ≥ 20.12). Missing file is fine: everything is optional.
try {
  process.loadEnvFile('.env');
} catch {
  /* no .env */
}

const app = createApp();
const port = Number(process.env.API_PORT ?? 8787);
// This machine only by default: the server can spend an AI key and read private repositories.
const host = process.env.API_HOST?.trim() || '127.0.0.1';
app.listen(port, host, () => {
  const token = process.env.GITHUB_TOKEN?.trim() ? 'set (private repos available)' : 'not set (public repos only)';
  console.log(`API server on http://localhost:${port} · GitHub token ${token} · AI ${aiName() ? `on (${aiName()})` : 'off (built-in assistant only)'}`);
});
