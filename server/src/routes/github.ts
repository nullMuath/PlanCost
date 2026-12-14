import { Router, type Request, type Response } from 'express';
import { GITHUB_API, PASS_HEADERS, isAllowedPath, rewriteLink, upstreamHeaders } from './githubProxy.ts';
import { rateLimit, safeGithubQuery, sameOriginOnly } from '../security.ts';

/**
 * Read-only proxy for GitHub's REST API.
 * GITHUB_TOKEN (optional) is read from the environment and only ever sent to
 * api.github.com. It is never returned to the browser and never logged.
 */
export function githubRouter(): Router {
  const router = Router();
  const token = () => process.env.GITHUB_TOKEN?.trim() || undefined;
  router.use(sameOriginOnly);
  router.use(rateLimit({ max: 60, windowMs: 60_000 }));

  router.get('/status', (_req: Request, res: Response) => {
    res.json({ ok: true, tokenAvailable: Boolean(token()) });
  });

  router.get('/*path', async (req: Request, res: Response) => {
    const raw = (req.params as { path?: string | string[] }).path;
    const path = Array.isArray(raw) ? raw.join('/') : (raw ?? '');
    if (!isAllowedPath(path)) {
      res.status(400).json({ message: 'Only read-only repository endpoints are available.' });
      return;
    }
    const query = safeGithubQuery(req.originalUrl);
    try {
      const upstream = await fetch(`${GITHUB_API}/${path}${query}`, {
        headers: upstreamHeaders(token(), req.header('if-none-match') ?? undefined),
        signal: AbortSignal.timeout(15_000),
      });
      for (const h of PASS_HEADERS) {
        const v = h === 'link' ? rewriteLink(upstream.headers.get(h)) : upstream.headers.get(h);
        if (v) res.setHeader(h, v);
      }
      res.status(upstream.status);
      if (upstream.status === 304 || upstream.status === 204) {
        res.end();
        return;
      }
      res.send(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      // Log the path only: never headers, never the token.
      console.error(`[github] upstream request failed for ${path}`);
      res.status(502).json({ message: 'Could not reach GitHub from the server.' });
    }
  });

  return router;
}
