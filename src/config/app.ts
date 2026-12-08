/**
 * Single source of truth for the product name: change it here and the
 * whole UI follows.
 */
export const APP_NAME = 'EstiMate';

/** Default labour rate in currency units per person-month. */
export const DEFAULT_LABOUR_RATE = 8000;

/** Working hours in one person-month. */
export const HOURS_PER_PERSON_MONTH = 160;

/** Delphi: maximum accepted spread (max − min) / max before another round is needed. */
export const DELPHI_SPREAD_THRESHOLD = 0.25;

/** Monte Carlo default number of runs. */
export const SIMULATION_RUNS = 2000;

/**
 * This app's own repository (owner/name), set at build time from VITE_SELF_REPO
 * or the git remote. Drives the sample project that tracks itself; empty = no such sample.
 */
// import.meta.env is undefined when vite.config.ts itself imports this file in Node.
export const SELF_REPO: string = (import.meta.env?.VITE_SELF_REPO ?? '').trim();
