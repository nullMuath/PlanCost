/** Arabic nouns change with the number in front of them: شهر واحد، شهرين، 3 أشهر، 11 شهرًا، 100 شهر. */
interface Noun {
  one: string;
  two: string;
  /** 3 to 10. */
  few: string;
  /** 11 to 99. */
  many: string;
  /** Round hundreds, fractions and zero. */
  other: string;
}

const noun = (one: string, two: string, few: string, many: string, other: string): Noun => ({ one, two, few, many, other });

export const NOUNS: Record<string, Noun> = {
  month: noun('شهر واحد', 'شهرين', 'أشهر', 'شهرًا', 'شهر'),
  year: noun('سنة واحدة', 'سنتين', 'سنوات', 'سنة', 'سنة'),
  week: noun('أسبوع واحد', 'أسبوعين', 'أسابيع', 'أسبوعًا', 'أسبوع'),
  day: noun('يوم واحد', 'يومين', 'أيام', 'يومًا', 'يوم'),
  hour: noun('ساعة واحدة', 'ساعتين', 'ساعات', 'ساعة', 'ساعة'),
  minute: noun('دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة', 'دقيقة'),
  second: noun('ثانية واحدة', 'ثانيتين', 'ثوانٍ', 'ثانية', 'ثانية'),
  person: noun('شخص واحد', 'شخصين', 'أشخاص', 'شخصًا', 'شخص'),
  project: noun('مشروع واحد', 'مشروعين', 'مشاريع', 'مشروعًا', 'مشروع'),
  risk: noun('خطر واحد', 'خطرين', 'أخطار', 'خطرًا', 'خطر'),
  requirement: noun('متطلب واحد', 'متطلبين', 'متطلبات', 'متطلبًا', 'متطلب'),
  page: noun('صفحة واحدة', 'صفحتين', 'صفحات', 'صفحة', 'صفحة'),
  issue: noun('مهمة واحدة', 'مهمتين', 'مهام', 'مهمة', 'مهمة'),
  commit: noun('إيداع واحد', 'إيداعين', 'إيداعات', 'إيداعًا', 'إيداع'),
  change: noun('تغيير واحد', 'تغييرين', 'تغييرات', 'تغييرًا', 'تغيير'),
  server: noun('خادم واحد', 'خادمين', 'خوادم', 'خادمًا', 'خادم'),
  channel: noun('قناة واحدة', 'قناتين', 'قنوات', 'قناة', 'قناة'),
  entry: noun('سجل واحد', 'سجلين', 'سجلات', 'سجلًا', 'سجل'),
  round: noun('جولة واحدة', 'جولتين', 'جولات', 'جولة', 'جولة'),
  quote: noun('اقتباس واحد', 'اقتباسين', 'اقتباسات', 'اقتباسًا', 'اقتباس'),
  request: noun('طلب واحد', 'طلبين', 'طلبات', 'طلبًا', 'طلب'),
  point: noun('نقطة واحدة', 'نقطتين', 'نقاط', 'نقطة', 'نقطة'),
  case: noun('حالة واحدة', 'حالتين', 'حالات', 'حالة', 'حالة'),
  token: noun('رمز واحد', 'رمزين', 'رموز', 'رمزًا', 'رمز'),
};

/** "3" and month: "3 أشهر". The number may already be formatted ("1,200", "3.4"). */
export function countNoun(formatted: string, name: string): string {
  const n = NOUNS[name];
  const shown = formatted.replace(/[⁦-⁩]/g, '');
  const v = Number(shown.replace(/,/g, '').replace('−', '-'));
  if (!n) return shown;
  if (v === 1) return n.one;
  if (v === 2) return n.two;
  const last = Math.abs(v) % 100;
  const form = !Number.isInteger(v) ? n.other : last >= 3 && last <= 10 ? n.few : last >= 11 ? n.many : n.other;
  return `⁦${shown}⁩ ${form}`;
}
