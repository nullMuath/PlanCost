/**
 * Helpers so engine functions can return both a value and the
 * step-by-step substitution shown by the "Show the formula" panel.
 */

export interface Step {
  /** Short label, e.g. "Effort". */
  label: string;
  /** Symbolic formula, e.g. "E = a × KLOC^b". */
  formula: string;
  /** The formula with the user's numbers substituted in. */
  substituted: string;
  /** Numeric result of this step. */
  result: number;
  /** Optional unit for display, e.g. "PM". */
  unit?: string;
}

export interface Traced<T = number> {
  value: T;
  steps: Step[];
}

/** Round for display only (never used inside calculations). */
export function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : n < 0 ? '−∞' : 'NaN';
  const r = Number(n.toFixed(digits));
  return r.toLocaleString('en-US', { maximumFractionDigits: digits });
}

export function step(
  label: string,
  formula: string,
  substituted: string,
  result: number,
  unit?: string,
): Step {
  return { label, formula, substituted, result, unit };
}

export function traced<T>(value: T, steps: Step[]): Traced<T> {
  return { value, steps };
}

/** Throw a clear error for invalid numeric inputs. */
export function requirePositive(name: string, v: number): void {
  if (!(Number.isFinite(v) && v > 0)) {
    throw new RangeError(`${name} must be a positive number (got ${v})`);
  }
}

export function requireNonNegative(name: string, v: number): void {
  if (!(Number.isFinite(v) && v >= 0)) {
    throw new RangeError(`${name} must be zero or positive (got ${v})`);
  }
}

export function requireProbability(name: string, v: number): void {
  if (!(Number.isFinite(v) && v >= 0 && v <= 1)) {
    throw new RangeError(`${name} must be between 0 and 1 (got ${v})`);
  }
}
