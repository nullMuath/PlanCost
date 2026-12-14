import express from 'express';
import { githubRouter } from './routes/github.ts';
import { aiRouter } from './routes/ai.ts';

/** Create the PlanCost Express app (shared by local dev server and Vercel Serverless). */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'PlanCost' });
  });
  app.use('/api/github', githubRouter());
  app.use('/api/ai', aiRouter());

  return app;
}
