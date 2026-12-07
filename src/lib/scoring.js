// منطق الاحتساب (دوال نقية بلا اعتماد على الواجهة، وقابلة للاختبار).
//
// المهمة: { id, section, title, weight, days[], periods: [[from, to|null], ...] }
//   periods = فترات التفعيل. المهمة فعّالة في اليوم d إذا from <= d < to (to=null تعني مفتوحة).
//   بهذا لا يتغيّر ما مضى من الأسابيع إذا فعّل المستخدم مهمة جديدة أو أوقفها لاحقًا.
// السجل: { 'YYYY-MM-DD': { [taskId]: true } }

import { compareKeys, dow, weekDays, addDays } from './dates.js';
import { hijriDay } from './hijri.js';

export function isActiveOn(task, key) {
  if (!task.days.includes(dow(key))) return false;
  if (task.hijriDays && !task.hijriDays.includes(hijriDay(key))) return false; // مثل الأيام البيض ١٣-١٥
  const periods = task.periods || [];
  return periods.some(([from, to]) => compareKeys(key, from) >= 0 && (to == null || compareKeys(key, to) < 0));
}

export function isEnabledNow(task) {
  return (task.periods || []).some(([, to]) => to == null);
}

export function tasksOn(tasks, key) {
  return tasks.filter((t) => isActiveOn(t, key));
}

export function isDone(log, key, taskId) {
  return !!(log[key] && log[key][taskId]);
}

export function dayScore(tasks, log, key) {
  let done = 0;
  let max = 0;
  let count = 0;
  let doneCount = 0;
  for (const t of tasksOn(tasks, key)) {
    max += t.weight;
    count += 1;
    if (isDone(log, key, t.id)) {
      done += t.weight;
      doneCount += 1;
    }
  }
  return { done, max, count, doneCount, pct: max ? done / max : 0 };
}

export function weekScore(tasks, log, anyKeyInWeek) {
  const days = weekDays(anyKeyInWeek).map((key) => ({ key, ...dayScore(tasks, log, key) }));
  const done = days.reduce((a, d) => a + d.done, 0);
  const max = days.reduce((a, d) => a + d.max, 0);
  return { days, done, max, pct: max ? done / max : 0 };
}

/** تقدّم كل قسم في يوم معيّن */
export function sectionProgress(tasks, log, key, sectionId) {
  const list = tasksOn(tasks, key).filter((t) => t.section === sectionId);
  const done = list.filter((t) => isDone(log, key, t.id)).length;
  return { done, total: list.length };
}

/**
 * أيام متتالية بلغت نسبتها الحدّ المطلوب (افتراضيًا ٥٠٪)، تنتهي بالأمس أو اليوم.
 * اليوم الجاري لا يقطع السلسلة إن لم يبلغ الحدّ بعد.
 */
export function streak(tasks, log, today, threshold = 0.5, maxBack = 400) {
  let n = 0;
  let key = today;
  const first = dayScore(tasks, log, key);
  if (!(first.max > 0 && first.pct >= threshold)) key = addDays(key, -1);
  for (let i = 0; i < maxBack; i++) {
    const s = dayScore(tasks, log, key);
    if (s.max === 0) {
      // يوم بلا مهام مفعّلة: ينتهي العدّ (قبل تاريخ البدء)
      break;
    }
    if (s.pct >= threshold) n += 1;
    else break;
    key = addDays(key, -1);
  }
  return n;
}

/** نسب آخر n أسابيع (الأقدم أولًا) */
export function recentWeeks(tasks, log, today, n = 6) {
  const out = [];
  let cursor = weekDays(today)[0];
  for (let i = 0; i < n; i++) {
    const w = weekScore(tasks, log, cursor);
    out.unshift({ start: cursor, ...w });
    cursor = addDays(cursor, -7);
  }
  return out;
}
