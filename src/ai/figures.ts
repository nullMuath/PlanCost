/** Finds figures in AI text that do not appear in the facts it was given. */

import { plainArabic } from './arabic';

const FIGURE = /\$?(\d[\d,]*(?:\.\d+)?)\s?(k|m|thousand|million|الف|الاف|مليون|ملايين)?(?![A-Za-z\d_])/gi;

interface Figure {
  text: string;
  value: number;
  /** How far the true number may be from the written one, judging by the digits shown. */
  slack: number;
}

function figures(text: string): Figure[] {
  return [...plainArabic(text).matchAll(FIGURE)].map((m) => {
    const digits = m[1].replace(/,/g, '');
    const unit = /^(k|thousand|الف|الاف)$/i.test(m[2] ?? '') ? 1e3 : /^(m|million|مليون|ملايين)$/i.test(m[2] ?? '') ? 1e6 : 1;
    const decimals = digits.split('.')[1]?.length ?? 0;
    // "$229,000" is a rounded figure: its trailing zeros carry no precision.
    const zeros = decimals || Number(digits) < 1000 ? 0 : Math.min(3, /0*$/.exec(digits)![0].length);
    return { text: m[0].trim(), value: Number(digits) * unit, slack: (10 ** (zeros - decimals) * unit) / 2 + 1e-6 };
  });
}

/** Figures in `text` that match nothing in `facts`, allowing for rounding. */
export function unsupportedFigures(text: string, facts: string): string[] {
  const known = figures(facts).map((f) => f.value);
  return [...new Set(figures(text).filter((f) => !known.some((k) => Math.abs(k - f.value) <= f.slack)).map((f) => f.text))];
}
