import express from 'express';
import { githubRouter } from './routes/github.ts';
import { aiRouter } from './routes/ai.ts';

// Load .env if present (Node ≥ 20.12). Missing file is fine: everything is optional.
try {
  process.loadEnvFile('.env');
} catch {
  /* no .env */
}

const app = express();
app.disable('x-powered-by');

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});
app.use('/api/github', githubRouter());
app.use('/api/ai', aiRouter());

const port = Number(process.env.API_PORT ?? 8787);
app.listen(port, () => {
  const token = process.env.GITHUB_TOKEN?.trim() ? 'set (private repos available)' : 'not set (public repos only)';
  console.log(`API server on http://localhost:${port} · GitHub token ${token}`);
});
