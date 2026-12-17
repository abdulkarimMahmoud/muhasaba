import { WEEK_ORDER, DAY_NAMES, arNum } from './dates.js';

export function daysLabel(task) {
  if (task.hijriDays) return `${task.hijriDays.map(arNum).join(' و')} من كل شهر هجري`;
  const days = task.days;
  if (days.length === 7) return 'كل يوم';
  if (days.length === 1) return `${DAY_NAMES[days[0]]} فقط`;
  if (days.length === 6 && !days.includes(5)) return 'كل يوم عدا الجمعة';
  return days
    .slice()
    .sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b))
    .map((d) => DAY_NAMES[d])
    .join(' و');
}

export function pointsLabel(w) {
  if (w === 1) return 'نقطة واحدة';
  if (w === 2) return 'نقطتان';
  return `${arNum(w)} نقاط`;
}

export const pctText = (p) => (p == null ? '—' : `${arNum(Math.round(p * 100))}٪`);

export function streakWord(n) {
  return `${arNum(n)} ${n === 1 ? 'يوم' : n >= 3 && n <= 10 ? 'أيام' : 'يومًا'}`;
}
