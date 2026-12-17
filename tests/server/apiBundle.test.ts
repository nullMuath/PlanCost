import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain JavaScript build script without type declarations
import { bundleApi, OUTFILE } from '../../scripts/build-api.mjs';

describe('Vercel API bundle (api/[...path].js)', () => {
  it('is up to date with the server code (run npm run build:api if this fails)', async () => {
    const fresh: string = await bundleApi();
    expect(readFileSync(OUTFILE, 'utf8')).toBe(fresh);
  });

  it('loads in plain Node and answers /api/health', async () => {
    const mod = await import(/* @vite-ignore */ pathToFileURL(OUTFILE).href);
    const app = mod.default as { listen: (port: number, cb: () => void) => import('node:http').Server };
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    try {
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    } finally {
      server.close();
    }
  });
});
