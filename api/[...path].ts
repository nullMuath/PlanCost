import { createApp } from '../server/src/app.ts';

/**
 * Vercel Serverless Function entry point for all /api/* routes
 * (/api/health, /api/ai/*, /api/github/*).
 */
const app = createApp();
export default app;
