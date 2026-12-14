/**
 * Two languages, English and Arabic. The English text is the key, so the code stays readable:
 * say('Saved {0} of {1}', done, all). Without an Arabic entry the English shows; a test makes sure none is missing.
 * On the server the language is never changed, so shared code always answers in English there.
 */
import { createElement, Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { AR } from './ar';
import { countNoun } from './nouns';

export type Lang = 'en' | 'ar';
const KEY = 'app.lang';

const isLang = (v: unknown): v is Lang => v === 'en' || v === 'ar';

/** The choice made here before, otherwise the browser's language. index.html does the same before the first paint. */
function initial(): Lang {
  if (typeof document === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage unavailable */
  }
  return typeof navigator !== 'undefined' && /^ar\b/i.test(navigator.language) ? 'ar' : 'en';
}

let lang: Lang = initial();
const listeners = new Set<() => void>();

export const getLang = (): Lang => lang;

export function applyLang() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export function setLang(next: Lang) {
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* kept until the page closes */
  }
  applyLang();
  listeners.forEach((l) => l());
}

/** Runs after every change of language. */
export const onLangChange = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
/** Read by the app's root, so a change redraws every page without losing what was typed. */
export const useLang = (): Lang => useSyncExternalStore(onLangChange, getLang, getLang);

/** For dates. Digits stay 0-9 in both languages, to match the formulas and charts. */
export const locale = () => (lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-US');

// Invisible marks that keep a number, an amount or a name in one piece inside right-to-left text.
const OPEN = '⁨';
const LTR = '⁦';
const CLOSE = '⁩';
export const stripMarks = (s: string) => s.replace(/[⁦-⁩]/g, '');
/** A number or amount that must read left to right in Arabic too, such as −$12.5k. */
export const ltr = (s: string) => (lang === 'ar' ? `${LTR}${s}${CLOSE}` : s);

/** Points the way the text runs. */
export const arrow = () => (lang === 'ar' ? '←' : '→');
/** "a, b, c" with the comma of the language. */
export const list = (items: string[]) => items.join(lang === 'ar' ? '، ' : ', ');
/** Marks text in a fixed list as translatable. It stays English until tr() shows it, so it can be stored and compared. */
export const mark = (en: string): string => en;

const SLOT = /\{(\d+)(?::(\w+))?\}/g;

const fill = (template: string, args: unknown[]) =>
  template.replace(SLOT, (_, i: string, noun?: string) => {
    const given = args[Number(i)];
    const v = given === false || given == null ? '' : String(given);
    if (lang !== 'ar') return v;
    return noun ? countNoun(v, noun) : `${OPEN}${v}${CLOSE}`;
  });

/** Text in the current language, with {0}, {1}… filled in. */
export function say(en: string, ...args: unknown[]): string {
  return fill((lang === 'ar' && AR[en]) || en, args);
}

/** The same, for text with elements inside it, such as a link or a number in bold. */
export function sayx(en: string, ...args: ReactNode[]): ReactNode {
  const template = (lang === 'ar' && AR[en]) || en;
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of template.matchAll(SLOT)) {
    out.push(template.slice(at, m.index));
    const v = args[Number(m[1])];
    out.push(typeof v === 'string' || typeof v === 'number' ? fill(m[0], args) : v);
    at = m.index + m[0].length;
  }
  out.push(template.slice(at));
  return createElement(Fragment, null, ...out);
}

/** Entries with slots, as patterns. The ones with the most fixed text are tried first. */
let patterns: { re: RegExp; order: number[]; en: string }[] | null = null;
const SENTENCE_END = /(?<=[a-z)]\.) (?=[A-Z])/;
const fixed = (k: string) => k.replace(SLOT, '').replace(/[^A-Za-z]/g, '').length;
function compile() {
  return Object.keys(AR)
    .filter((k) => /\{\d+\}/.test(k) && fixed(k) >= 4)
    .sort((a, b) => fixed(b) - fixed(a))
    .map((en) => {
      const order: number[] = [];
      const re = en
        .split(/(\{\d+\})/)
        .map((p) => {
          const slot = /^\{(\d+)\}$/.exec(p);
          if (!slot) return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          order.push(Number(slot[1]));
          return '(.+?)';
        })
        .join('');
      return { re: new RegExp(`^${re}$`), order, en };
    });
}

/**
 * Translate finished English text that was made elsewhere: labels from the engine,
 * messages from the server, entries saved earlier. Unknown text, such as a name, is returned as it is.
 */
export function tr(text: string): string {
  if (lang !== 'ar' || !text) return text;
  if (Object.hasOwn(AR, text)) return fill(AR[text], []);
  patterns ??= compile();
  for (const { re, order, en } of patterns) {
    const m = re.exec(text);
    if (!m || m.slice(1).some((v) => SENTENCE_END.test(v))) continue;
    const args: string[] = [];
    order.forEach((slot, i) => (args[slot] = tr(m[i + 1])));
    return say(en, ...args);
  }
  // Several sentences in a row: each on its own.
  const sentences = text.split(SENTENCE_END);
  return sentences.length > 1 ? sentences.map(tr).join(' ') : text;
}

/**
 * The direction of text people or the AI wrote, by the language most of its words are in. The browser's
 * own "auto" looks at the first letter, so "FR-01: …" in Arabic would read from the left.
 */
export function textDir(text: string): 'rtl' | 'ltr' | undefined {
  const arabic = (text.match(/[\u0621-\u064A]{2,}/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]{2,}/g) ?? []).length;
  return arabic + latin === 0 ? undefined : arabic >= latin ? 'rtl' : 'ltr';
}
