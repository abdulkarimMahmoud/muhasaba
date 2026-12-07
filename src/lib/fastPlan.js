// خطة تذكير الصيام (دالة نقية قابلة للاختبار): أي مساءات نُرسل فيها تذكيرًا وبأي نص.
import { isActiveOn } from './scoring.js';
import { addDays, fromKey, dow, DAY_NAMES, arNum } from './dates.js';
import { hijriDay } from './hijri.js';

export const FAST_DAYS_AHEAD = 45;

export function fastCopy(matching, fastDay) {
  const dayName = DAY_NAMES[dow(fastDay)];
  const parts = matching.map((t) =>
    t.hijriDays
      ? `من الأيام البيض (${arNum(hijriDay(fastDay))} من الشهر الهجري)`
      : 'سنّة صيام الاثنين والخميس'
  );
  return {
    title: 'تذكير الصيام',
    body: `غدًا ${dayName}: ${parts.join(' و')}. انوِ الصيام من الليل.`,
  };
}

/**
 * @returns {{id:string, fastDay:string, when:Date, title:string, body:string}[]}
 */
export function planFastReminders(tasks, fast, today, now = new Date()) {
  const fastTasks = tasks.filter((t) => t.fasting && (t.periods || []).some(([, to]) => to == null));
  if (!fast || !fast.on || fastTasks.length === 0) return [];
  const out = [];
  for (let i = 0; i < FAST_DAYS_AHEAD; i++) {
    const evening = addDays(today, i); // مساء هذا اليوم نذكّر بصيام الغد
    const fastDay = addDays(evening, 1);
    const matching = fastTasks.filter((t) => isActiveOn(t, fastDay));
    if (!matching.length) continue;
    const when = fromKey(evening);
    when.setHours(fast.h, fast.m, 0, 0);
    if (when <= now) continue;
    out.push({ id: `fast-${fastDay}`, fastDay, when, ...fastCopy(matching, fastDay) });
  }
  return out;
}
