import { arNum } from './dates.js';

/** «قبل ٣ ساعات» ونحوها من وقت ISO */
export function ago(iso) {
  if (!iso) return null;
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 2) return 'الآن';
  if (mins < 60) return `قبل ${arNum(mins)} دقيقة`;
  const h = Math.round(mins / 60);
  if (h < 24) return `قبل ${arNum(h)} ساعة`;
  const d = Math.round(h / 24);
  return d === 1 ? 'أمس' : `قبل ${arNum(d)} أيام`;
}
