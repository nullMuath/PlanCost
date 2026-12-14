/** Helpers that let the built-in keyword rules read Arabic as well as English. */

const LETTER = '\\u0621-\\u064A';

/** One spelling for letters people write in several ways, no vowel marks, and digits 0-9. */
export function plainArabic(text: string): string {
  return text
    .replace(/[ً-ْٰـ‎‏⁦-⁩]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٪/g, '%')
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

const NUMBERS: [RegExp, number][] = (
  [
    ['احد عشر|احدي عشره', 11],
    ['اثن[اي] عشر|اثنت[اي] عشره', 12],
    ['ثلاثه?', 3],
    ['اربعه?', 4],
    ['خمسه?', 5],
    ['سته?', 6],
    ['سبعه?', 7],
    ['ثماني?ه?', 8],
    ['تسعه?', 9],
    ['عشره?', 10],
  ] as [string, number][]
).map(([words, n]) => [new RegExp(`(?<![${LETTER}])(?:${words})(?![${LETTER}])`, 'g'), n]);

/** Numbers written as words become digits: "ثمانية أشهر" is "8 اشهر" and "شهرين" is "2 شهر". */
export function withDigits(text: string): string {
  let s = plainArabic(text);
  for (const [re, n] of NUMBERS) s = s.replace(re, String(n));
  return s
    .replace(new RegExp(`(?<![${LETTER}])(ب|ل|في )?(شهر|شخص)(?:ين|ان)(?![${LETTER}])`, 'g'), '$12 $2')
    .replace(new RegExp(`(?<![${LETTER}])(شهر|شخص)(?:ا)? واحد`, 'g'), '1 $1');
}

/** The number of months a text names, in either language, with the words it was found in. */
export function monthsIn(text: string): { months: number; found: string } | null {
  const m = /(\d+(?:\.\d+)?)\s*(?:more |extra )?months?/i.exec(text) ?? new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:شهر|اشهر|شهور)`).exec(withDigits(text));
  return m && { months: Number(m[1]), found: m[0] };
}

export interface Words {
  test(text: string): boolean;
}

/**
 * English keywords plus Arabic ones. Arabic words are given in plain spelling, as alternatives of a pattern.
 * "and", "the", "to" and similar are written onto the front of a word, so they are allowed there.
 */
export function words(english: RegExp, arabic: string): Words {
  const ar = new RegExp(`(?<![${LETTER}])[وف]?(?:[بك]?ال|لل|[بلك])?(?:${arabic})`);
  return { test: (text) => english.test(text) || ar.test(plainArabic(text)) };
}

/** The same test on text that is already plain. */
export const has = (plain: string, arabic: string) => new RegExp(`(?<![${LETTER}])[وف]?(?:[بك]?ال|لل|[بلك])?(?:${arabic})`).test(plain);
