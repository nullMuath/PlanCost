import express, { type NextFunction, type Request, type Response } from 'express';
import { githubRouter } from './routes/github.ts';
import { aiRouter } from './routes/ai.ts';

/** Create the PlanCost Express app (shared by local dev server and Vercel Serverless). */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Never allow proxies/CDNs to cache API responses across users.
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/github', githubRouter());
  app.use('/api/ai', aiRouter());

  // Catch-all error handler so no stack traces or internal details ever leak.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    if (err instanceof SyntaxError) {
      res.status(400).json({ message: 'The request could not be read.' });
      return;
    }
    console.error('[server]', err instanceof Error ? err.message : 'unexpected error');
    res.status(500).json({ message: 'Internal server error.' });
  });

  return app;
}
