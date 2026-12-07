// تواريخ محلية بلا مناطق زمنية: المفتاح «YYYY-MM-DD» بتوقيت جهاز المستخدم.
// الأسبوع يبدأ يوم السبت وينتهي الجمعة (كما في ورقة المحاسبة).

import { hijriParts, HIJRI_MONTHS } from './hijri.js';

export const DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const DAY_SHORT = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
// ترتيب أيام الأسبوع في الجدول: السبت ... الجمعة (بترقيم JS)
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];

const pad = (n) => String(n).padStart(2, '0');

export function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0); // الظهيرة تتفادى مشاكل التوقيت الصيفي
}

export function todayKey(now = new Date()) {
  return toKey(now);
}

export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export function dow(key) {
  return fromKey(key).getDay();
}

/** بداية الأسبوع (السبت) لأي تاريخ */
export function weekStart(key) {
  const offset = (dow(key) + 1) % 7; // السبت=0، الأحد=1 ... الجمعة=6
  return addDays(key, -offset);
}

/** مفاتيح الأيام السبعة للأسبوع الذي يحوي key، من السبت إلى الجمعة */
export function weekDays(key) {
  const start = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function compareKeys(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

const GREG_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

/** تاريخ ميلادي بالعربية، مثال: ٣ ديسمبر ٢٠٢٦ */
export function formatGregorian(key) {
  const d = fromKey(key);
  return `${arNum(d.getDate())} ${GREG_MONTHS[d.getMonth()]} ${arNum(d.getFullYear())}`;
}

/** تاريخ هجري مع تعديل المستخدم، مثال: ٢٣ جمادى الآخرة ١٤٤٨ هـ */
export function formatHijri(key) {
  const h = hijriParts(key);
  return `${arNum(h.day)} ${HIJRI_MONTHS[h.month - 1]} ${arNum(h.year)} هـ`;
}

export function formatShort(key) {
  const d = fromKey(key);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export function arNum(n) {
  return String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
}
