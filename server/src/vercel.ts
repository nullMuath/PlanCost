import { createApp } from './app.ts';

/**
 * Entry point of the Vercel Serverless Function for every /api/* route
 * (/api/health, /api/ai/*, /api/github/*).
 *
 * Vercel runs functions as plain Node modules, which cannot load the
 * extensionless imports the shared engine code uses. So this file is bundled
 * into api/[...path].js by `npm run build:api` and that bundle is deployed.
 */
export default createApp();
