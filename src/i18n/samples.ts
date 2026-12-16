/** The sample projects in Arabic. Words people changed themselves are not in the table, so they stay as written. */
import { APP_NAME } from '../config/app';
import type { ProjectInput } from '../engine';
import { getLang } from './index';

const PAIRS: [en: string, ar: string][] = [
  [`${APP_NAME} (this repository)`, `${APP_NAME} (هذا المستودع)`],
  ['This app, estimated with itself and tracked from its own GitHub repository.', 'هذا التطبيق نفسه، مُقدَّر بأدواته ومتابَع من مستودعه على GitHub.'],
  ['GitHub rate limits slow down syncing', 'حدود طلبات GitHub تبطئ المزامنة'],
  ['Real AI provider costs more than planned', 'تكلفة مزود الذكاء الاصطناعي أعلى من المخطط'],
  ['Create and edit estimates, connect a repository, sync', 'إنشاء التقديرات وتعديلها، ربط مستودع، المزامنة'],
  ['Charts, timeline, formula panels, explanations', 'الرسوم البيانية، الخط الزمني، لوحات المعادلات، الشروحات'],
  ['Projects list, validation cases, tools', 'قائمة المشاريع، حالات التحقق، الأدوات'],
  ['Projects, tracking settings, synced repository data', 'المشاريع، إعدادات المتابعة، بيانات المستودع المتزامنة'],
  ['GitHub API, AI provider', 'واجهة GitHub، مزود الذكاء الاصطناعي'],

  ['Event Ticketing Portal', 'بوابة تذاكر الفعاليات'],
  ['Visitors browse events, book seats and pay for tickets online.', 'يتصفح الزوار الفعاليات ويحجزون المقاعد ويدفعون ثمن التذاكر عبر الإنترنت.'],
  ['Requirements change during the peak booking season', 'تغيّر المتطلبات خلال موسم ذروة الحجز'],
  ['Legacy venue system integration is harder than expected', 'الربط مع نظام القاعات القديم أصعب من المتوقع'],
  ['Key developer leaves', 'مغادرة مطوّر أساسي'],
  ['Book, change and cancel tickets; pay; update profile', 'حجز التذاكر وتغييرها وإلغاؤها؛ الدفع؛ تحديث الملف الشخصي'],
  ['E-ticket PDF, payment receipt, confirmation emails', 'تذكرة إلكترونية PDF، إيصال الدفع، رسائل التأكيد'],
  ['Search events, view seat map, view my bookings', 'البحث عن الفعاليات، عرض خريطة المقاعد، عرض حجوزاتي'],
  ['Customers, events, venues, seats, bookings, payments', 'العملاء، الفعاليات، القاعات، المقاعد، الحجوزات، المدفوعات'],
  ['Legacy venue system, payment gateway, identity provider', 'نظام القاعات القديم، بوابة الدفع، مزود الهوية'],

  ['Clinic Appointment App', 'تطبيق مواعيد العيادة'],
  ['Patients book, change and cancel appointments; staff manage schedules.', 'يحجز المرضى المواعيد ويغيّرونها ويلغونها، ويدير الموظفون الجداول.'],
  ['Patient data privacy review delays launch', 'مراجعة خصوصية بيانات المرضى تؤخر الإطلاق'],
  ['SMS reminder provider changes pricing', 'مزود رسائل التذكير يغيّر أسعاره'],
  ['Book, change and cancel appointments; staff edit schedules', 'حجز المواعيد وتغييرها وإلغاؤها؛ تعديل الموظفين للجداول'],
  ['SMS and email reminders, daily schedule sheet', 'تذكيرات بالرسائل النصية والبريد، كشف المواعيد اليومي'],
  ['Find a free slot, view my appointments', 'البحث عن موعد متاح، عرض مواعيدي'],
  ['Patients, doctors, schedules, appointments', 'المرضى، الأطباء، الجداول، المواعيد'],
  ['SMS provider, clinic HR system', 'مزود الرسائل النصية، نظام الموارد البشرية للعيادة'],

  ['Library Management System', 'نظام إدارة المكتبة'],
  ['Members search, reserve and borrow books; librarians manage the catalogue, loans and fines.', 'يبحث الأعضاء عن الكتب ويحجزونها ويستعيرونها، ويدير أمناء المكتبة الفهرس والإعارات والغرامات.'],
  ['Payment gateway integration takes longer than planned', 'الربط مع بوابة الدفع يستغرق وقتًا أطول من المخطط'],
  ['Publisher catalogue API changes its format', 'واجهة فهرس الناشر تغيّر صيغتها'],
  ['Library staff ask for new reports after testing', 'موظفو المكتبة يطلبون تقارير جديدة بعد الاختبار'],
  ['Add, edit and delete books; register and update profile; check out and check in; reserve and cancel; pay a fine; import publisher data', 'إضافة الكتب وتعديلها وحذفها؛ التسجيل وتحديث الملف الشخصي؛ الإعارة والإرجاع؛ الحجز والإلغاء؛ دفع الغرامة؛ استيراد بيانات الناشر'],
  ['Book-available and overdue emails, fine calculation, monthly report, statistics export', 'رسائل توفر الكتاب والتأخير، حساب الغرامة، التقرير الشهري، تصدير الإحصاءات'],
  ['Search the catalogue, view availability, view current loans, view loan history', 'البحث في الفهرس، عرض التوفر، عرض الإعارات الحالية، عرض سجل الإعارات'],
  ['Books, members, loans, reservations, fines, audit log', 'الكتب، الأعضاء، الإعارات، الحجوزات، الغرامات، سجل التدقيق'],
  ['Payment gateway, publisher catalogue API', 'بوابة الدفع، واجهة فهرس الناشر'],

  ['E-commerce Marketplace', 'سوق إلكتروني'],
  ['Many sellers list products; buyers search, order and pay through a gateway.', 'يعرض بائعون كثيرون منتجاتهم، ويبحث المشترون ويطلبون ويدفعون عبر بوابة دفع.'],
  ['Payment gateway certification takes longer', 'اعتماد بوابة الدفع يستغرق وقتًا أطول'],
  ['Peak-season load needs extra infrastructure work', 'ضغط موسم الذروة يتطلب عملًا إضافيًا على البنية التحتية'],
  ['Seller onboarding rules change', 'تغيّر قواعد انضمام البائعين'],
  ['List products, place orders, write reviews, manage stock', 'عرض المنتجات، تقديم الطلبات، كتابة المراجعات، إدارة المخزون'],
  ['Invoices, seller payouts report, order emails', 'الفواتير، تقرير مستحقات البائعين، رسائل الطلبات'],
  ['Product search and filters, order tracking', 'البحث عن المنتجات وتصفيتها، تتبع الطلبات'],
  ['Products, sellers, buyers, orders, reviews, carts', 'المنتجات، البائعون، المشترون، الطلبات، المراجعات، السلال'],
  ['Payment gateway, shipping carriers, tax service', 'بوابة الدفع، شركات الشحن، خدمة الضرائب'],

  ['Drone Flight Controller', 'وحدة تحكم بطائرة مسيّرة'],
  ['Real-time control software for a delivery drone, with sensor fusion and fail-safes.', 'برنامج تحكم لحظي لطائرة توصيل مسيّرة، مع دمج بيانات المستشعرات وآليات أمان.'],
  ['Aviation safety certification finds issues', 'اعتماد سلامة الطيران يكشف مشكلات'],
  ['Sensor hardware revision', 'مراجعة عتاد المستشعرات'],
  ['Real-time deadlines missed on target CPU', 'عدم تحقيق أزمنة الاستجابة اللحظية على المعالج المستهدف'],
  ['Pilot commands, mission upload, configuration changes', 'أوامر الطيار، رفع المهمة، تغييرات الإعدادات'],
  ['Telemetry stream, flight logs, alarms', 'بث القياسات، سجلات الطيران، الإنذارات'],
  ['Status queries, health checks', 'استعلامات الحالة، فحوص السلامة'],
  ['Mission plan, sensor calibration, flight log, geofence map', 'خطة المهمة، معايرة المستشعرات، سجل الطيران، خريطة السياج الجغرافي'],
  ['GPS, IMU and barometer feeds, ground-station protocol', 'بيانات GPS ووحدة القياس بالقصور والبارومتر، بروتوكول المحطة الأرضية'],
];

const toArabic = new Map(PAIRS);
const toEnglish = new Map(PAIRS.map(([en, ar]) => [ar, en]));

/** A sample project, or somebody's saved copy of one, in the current language. */
export function inLanguage<P extends ProjectInput>(p: P): P {
  const table = getLang() === 'ar' ? toArabic : toEnglish;
  const word = (s: string) => table.get(s) ?? s;
  const texts = [p.name, p.description, ...p.risks.map((r) => r.name), ...Object.values(p.evidence ?? {})];
  if (!texts.some((s) => typeof s === 'string' && table.has(s))) return p;
  return {
    ...p,
    name: word(p.name),
    description: word(p.description),
    risks: p.risks.map((r) => ({ ...r, name: word(r.name) })),
    evidence: p.evidence && (Object.fromEntries(Object.entries(p.evidence).map(([k, v]) => [k, typeof v === 'string' ? word(v) : v])) as P['evidence']),
  };
}
