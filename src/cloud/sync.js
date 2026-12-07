// منطق المزامنة وملخص الرفيق (دوال نقية قابلة للاختبار).
import { addDays, weekDays } from '../lib/dates.js';
import { dayScore } from '../lib/scoring.js';

export const SCORE_DAYS = 84; // نرفع آخر ١٢ أسبوعًا
export const STREAK_THRESHOLD = 0.5;

/** صفوف نسب الأيام التي فيها مهام مفعّلة فقط: [{day, done, total}] */
export function buildDailyRows(tasks, log, today, n = SCORE_DAYS) {
  const rows = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const s = dayScore(tasks, log, day);
    if (s.max > 0) rows.push({ day, done: s.done, total: s.max });
  }
  return rows;
}

const pctOf = (r) => (r && r.total > 0 ? Math.min(1, r.done / r.total) : null);

/**
 * ملخص يعرضه التطبيق عن أي شخص (أنا أو رفيقي) من صفوف نسبه فقط.
 * rows: [{day, done, total, updatedAt?}]
 */
export function summarizeCompanion(rows, today, threshold = STREAK_THRESHOLD) {
  const by = {};
  let lastUpdate = null;
  for (const r of rows || []) {
    by[r.day] = r;
    if (r.updatedAt && (!lastUpdate || r.updatedAt > lastUpdate)) lastUpdate = r.updatedAt;
  }
  const sumPct = (days) => {
    let d = 0;
    let t = 0;
    for (const k of days) {
      const r = by[k];
      if (r && r.total > 0) {
        d += Math.min(r.done, r.total);
        t += r.total;
      }
    }
    return t ? d / t : null;
  };

  const week = weekDays(today);
  const perDay = week.map((key) => ({ key, pct: pctOf(by[key]), future: key > today }));

  // السلسلة: أيام متتالية بلغت الحد، واليوم الجاري لا يقطعها إن لم يبلغه بعد
  let key = today;
  const first = pctOf(by[key]);
  if (!(first != null && first >= threshold)) key = addDays(key, -1);
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const p = pctOf(by[key]);
    if (p == null || p < threshold) break;
    streak += 1;
    key = addDays(key, -1);
  }

  const weeks = [];
  let cursor = week[0];
  for (let i = 0; i < 6; i++) {
    weeks.unshift({ start: cursor, pct: sumPct(weekDays(cursor)) });
    cursor = addDays(cursor, -7);
  }

  let best = null;
  for (const w of weeks) {
    for (const k of weekDays(w.start)) {
      const p = pctOf(by[k]);
      if (p != null && k <= today && (!best || p > best.pct)) best = { key: k, pct: p };
    }
  }

  return {
    todayPct: pctOf(by[today]),
    weekPct: sumPct(week.filter((k) => k <= today)),
    perDay,
    streak,
    bestDay: best,
    weeks,
    lastUpdate,
    hasData: Object.keys(by).length > 0,
  };
}

export const hasProgress = (log) =>
  Object.values(log || {}).some((day) => day && Object.values(day).some(Boolean));

/**
 * ماذا نفعل بعد تسجيل الدخول؟
 *  upload  : لا نسخة سحابية، ارفع ما على الجهاز
 *  restore : نسخة سحابية والجهاز جديد أو بلا تقدّم، استرجعها
 *  ask     : عند الطرفين بيانات، يختار المستخدم
 *  none    : لا شيء عند الطرفين
 */
export function planSignIn({ onboarded, log }, cloudBackup) {
  const localHas = !!onboarded;
  if (!cloudBackup) return localHas ? 'upload' : 'none';
  if (!localHas || !hasProgress(log)) return 'restore';
  return 'ask';
}

/** بصمة نصية سريعة لمعرفة هل تغيّرت البيانات منذ آخر رفع */
export function hashString(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
}
