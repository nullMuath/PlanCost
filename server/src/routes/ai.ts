import { Router } from 'express';

/**
 * AI proxy — planned. It will keep AI_API_KEY on the server
 * and validate model output against src/ai/types.ts before returning it.
 */
export function aiRouter(): Router {
  const router = Router();
  router.all('/*path', (_req, res) => {
    res.status(501).json({ message: 'The AI proxy is not available yet.' });
  });
  return router;
}
