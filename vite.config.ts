/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { APP_NAME } from './src/config/app.ts';

/**
 * The repository this app lives in, for the self-tracking sample project:
 * VITE_SELF_REPO from .env, otherwise the git "origin" remote if it is on github.com.
 * Empty when neither is available, and then the sample project is not shown.
 */
function selfRepo(mode: string): string {
  const fromEnv = loadEnv(mode, process.cwd(), 'VITE_').VITE_SELF_REPO?.trim();
  if (fromEnv) return fromEnv;
  try {
    const url = execSync('git remote get-url origin', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    const m = url.match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?$/);
    return m ? `${m[1]}/${m[2]}` : '';
  } catch {
    return '';
  }
}

export default defineConfig(({ mode }) => {
  // Vite exposes VITE_* variables from process.env to the app as import.meta.env.
  process.env.VITE_SELF_REPO = selfRepo(mode);
  return {
    plugins: [
      react(),
      {
        name: 'app-name-in-html',
        transformIndexHtml: (html) => html.replace(/%APP_NAME%/g, APP_NAME),
      },
    ],
    build: {
      // Browsers that know light-dark(). The fallback for older ones reads the colour scheme only
      // once, at the page root, which breaks parts with their own scheme, such as report sheets.
      cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
    },
    server: {
      // API server (npm run dev starts both). If it is not running, the app
      // falls back to calling GitHub directly. The exact address matters: "localhost"
      // can reach another copy of the server on the same port.
      proxy: { '/api': { target: `http://127.0.0.1:${process.env.API_PORT ?? 8787}`, changeOrigin: true } },
    },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
    },
  };
});
