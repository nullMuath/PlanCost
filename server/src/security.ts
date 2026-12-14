import type { NextFunction, Request, Response } from 'express';

const isTest = () => process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);

/** Extract the caller IP (works locally and behind Vercel's proxy). */
function clientIp(req: Request): string {
  const fwd = req.header('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

/**
 * In-memory sliding-window rate limiter per IP.
 * Protects paid AI keys and GitHub API quotas against bot/script flooding.
 */
export function rateLimit({ max, windowMs }: { max: number; windowMs: number }) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    if (isTest()) return next();
    const now = Date.now();
    const cutoff = now - windowMs;
    const ip = clientIp(req);
    const list = (hits.get(ip) ?? []).filter((t) => t > cutoff);
    if (list.length >= max) {
      const retryAfter = Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({ message: `Too many requests. Please wait ${retryAfter} seconds.` });
      return;
    }
    list.push(now);
    hits.set(ip, list);
    // Keep map bounded under high-cardinality traffic.
    if (hits.size > 5000) {
      for (const [k, v] of hits) {
        if (v.every((t) => t <= cutoff)) hits.delete(k);
      }
    }
    next();
  };
}

/**
 * Reject cross-site browser requests from foreign origins so third-party websites
 * cannot piggyback on this server's AI or GitHub endpoints.
 */
export function sameOriginOnly(req: Request, res: Response, next: NextFunction) {
  if (isTest()) return next();
  const origin = req.header('origin');
  if (!origin) return next();
  const host = req.header('x-forwarded-host') || req.header('host');
  if (!host) return next();
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const serverHost = host.split(',')[0].trim().toLowerCase();
    if (originHost === serverHost) return next();
    // Allow local dev proxy (Vite on 5173 -> Express on 8787).
    if (/^(localhost|127\.0\.0\.1):\d+$/.test(originHost) && /^(localhost|127\.0\.0\.1):\d+$/.test(serverHost)) return next();
  } catch {
    /* malformed origin falls through to 403 */
  }
  res.status(403).json({ message: 'Cross-site requests are not allowed.' });
}

const ALLOWED_GH_PARAMS = new Set(['per_page', 'page', 'since', 'until', 'state', 'sha', 'path', 'sort', 'direction']);

/** Forward only whitelisted read-only query params to GitHub's API. */
export function safeGithubQuery(originalUrl: string): string {
  const idx = originalUrl.indexOf('?');
  if (idx < 0) return '';
  const incoming = new URLSearchParams(originalUrl.slice(idx + 1));
  const clean = new URLSearchParams();
  for (const [k, v] of incoming.entries()) {
    if (ALLOWED_GH_PARAMS.has(k) && v.length <= 200) clean.append(k, v);
  }
  const s = clean.toString();
  return s ? `?${s}` : '';
}
