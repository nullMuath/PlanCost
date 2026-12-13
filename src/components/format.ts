/** Display formatting helpers (UI only). */
export function money(n: number, compact = false): string {
  if (!Number.isFinite(n)) return '—';
  if (compact) {
    const a = Math.abs(n);
    const sign = n < 0 ? '−' : '';
    if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
    if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}k`;
    return `${sign}$${a.toFixed(0)}`;
  }
  return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export function num(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '—';
  const s = n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return s.replace(/^-/, '−');
}

export function pct(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return '—';
  return `${num(n * 100, digits)}%`;
}

/** Team size in words: never below one person, and singular when it should be. */
export function people(n: number): string {
  const v = Math.max(1, n);
  return v < 1.05 ? '1 person' : `${num(v)} people`;
}
