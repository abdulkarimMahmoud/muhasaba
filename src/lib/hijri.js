// التقويم الهجري: أم القرى عبر Intl إن توفّر في الجهاز، وإلا الحساب الجدولي (المدني).
// الفرق بين التقاويم قد يبلغ يومًا، لذلك للمستخدم تعديل ±٢ يوم من الإعدادات (hijriOffset).
// لا يستورد هذا الملف شيئًا (حتى لا تتشابك الاعتماديات مع dates.js).

export const HIJRI_MONTHS = [
  'محرم',
  'صفر',
  'ربيع الأول',
  'ربيع الآخر',
  'جمادى الأولى',
  'جمادى الآخرة',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة',
];

let offset = 0;
const cache = new Map();

export function setHijriOffset(n) {
  const v = Math.max(-2, Math.min(2, Number(n) || 0));
  if (v !== offset) {
    offset = v;
    cache.clear();
  }
}

export function getHijriOffset() {
  return offset;
}

let umalqura; // undefined = لم يُفحص بعد، null = غير متوفر
function formatter() {
  if (umalqura === undefined) {
    try {
      const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      });
      umalqura = f.resolvedOptions().calendar === 'islamic-umalqura' ? f : null;
    } catch {
      umalqura = null;
    }
  }
  return umalqura;
}

/** الحساب الجدولي (المدني) من التاريخ الميلادي */
export function civilHijri(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  const jdn =
    d +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045;
  let l = jdn - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { year, month, day };
}

/** {year, month(1-12), day} هجري للمفتاح «YYYY-MM-DD» مع تطبيق التعديل */
export function hijriParts(key) {
  const hit = cache.get(key);
  if (hit) return hit;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + offset, 12, 0, 0);
  let res = null;
  const f = formatter();
  if (f) {
    try {
      const nums = f.format(dt).match(/\d+/g);
      if (nums && nums.length >= 3) {
        const cand = { month: +nums[0], day: +nums[1], year: +nums[2] };
        if (cand.month >= 1 && cand.month <= 12 && cand.day >= 1 && cand.day <= 30) res = cand;
      }
    } catch {
      res = null;
    }
  }
  if (!res) res = civilHijri(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  cache.set(key, res);
  return res;
}

export function hijriDay(key) {
  return hijriParts(key).day;
}
