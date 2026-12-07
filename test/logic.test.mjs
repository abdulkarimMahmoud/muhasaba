import test from 'node:test';
import assert from 'node:assert/strict';
import { weekStart, weekDays, addDays, dow, toKey, fromKey } from '../src/lib/dates.js';
import { isActiveOn, dayScore, weekScore, streak, recentWeeks } from '../src/lib/scoring.js';
import { DEFAULT_TASKS } from '../src/data/tasks.js';
import { DHIKR, QURAN } from '../src/data/adhkar.js';

// 2026-12-03 = خميس، 2026-12-05 = السبت، 2026-12-11 = الجمعة
test('weekStart: الأسبوع يبدأ السبت', () => {
  assert.equal(dow('2026-12-03'), 4); // الخميس
  assert.equal(weekStart('2026-12-03'), '2026-11-28'); // السبت السابق
  assert.equal(weekStart('2026-11-28'), '2026-11-28'); // السبت نفسه
  assert.equal(weekStart('2026-12-04'), '2026-11-28'); // الجمعة تنتمي لأسبوع السبت السابق
  assert.equal(weekStart('2026-12-05'), '2026-12-05'); // السبت الجديد
});

test('weekDays: سبعة أيام من السبت إلى الجمعة', () => {
  const d = weekDays('2026-12-03');
  assert.equal(d.length, 7);
  assert.equal(dow(d[0]), 6);
  assert.equal(dow(d[6]), 5);
});

test('addDays عبر نهاية الشهر والسنة', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(toKey(fromKey('2026-12-03')), '2026-12-03');
});

const mk = (id, weight, days, periods) => ({ id, section: 's', title: id, weight, days, periods });
const START = '2026-11-28';

test('قواعد الأيام: الجمعة فقط، الاثنين والخميس، ولا قبلية الظهر يوم الجمعة', () => {
  const tasks = DEFAULT_TASKS.map((t) => ({ ...t, periods: [[START, null]] }));
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
  const FRI = '2026-12-04';
  const MON = '2026-11-30';
  const THU = '2026-12-03';
  assert.equal(isActiveOn(byId.jumuah_kahf, FRI), true);
  assert.equal(isActiveOn(byId.jumuah_kahf, THU), false);
  assert.equal(isActiveOn(byId.quran_fast, MON), true);
  assert.equal(isActiveOn(byId.quran_fast, THU), true);
  assert.equal(isActiveOn(byId.quran_fast, FRI), false);
  assert.equal(isActiveOn(byId.dhuhr_before, FRI), false);
  assert.equal(isActiveOn(byId.dhuhr_before, THU), true);
});

test('الأوزان: مجموع الأسبوع الكامل لجدولك = ٤٩٨ والجمعة تضمّ أعمال الجمعة', () => {
  const tasks = DEFAULT_TASKS.map((t) => ({ ...t, periods: [[START, null]] }));
  const w = weekScore(tasks, {}, START);
  assert.equal(w.max, 498);
  const BASE = 67; // مجموع أوزان المهام اليومية (كل الأيام) في الجدول
  // الخميس: الأساس + قبلية الظهر (٢) + الصيام (٥)
  assert.equal(dayScore(tasks, {}, '2026-12-03').max, BASE + 2 + 5);
  // الجمعة: الأساس + أعمال الجمعة (٧)، بلا قبلية الظهر ولا صيام
  assert.equal(dayScore(tasks, {}, '2026-12-04').max, BASE + 7);
  // السبت: الأساس + قبلية الظهر فقط
  assert.equal(dayScore(tasks, {}, '2026-11-28').max, BASE + 2);
});

test('الفترات: تفعيل متأخر وإيقاف لا يغيّران الماضي', () => {
  const a = mk('a', 2, [0, 1, 2, 3, 4, 5, 6], [[START, '2026-12-02']]); // أُوقفت في ٢ ديسمبر
  const b = mk('b', 3, [0, 1, 2, 3, 4, 5, 6], [['2026-12-01', null]]); // فُعّلت في ١ ديسمبر
  const tasks = [a, b];
  assert.equal(dayScore(tasks, {}, '2026-11-30').max, 2); // قبل تفعيل b
  assert.equal(dayScore(tasks, {}, '2026-12-01').max, 5); // الاثنان
  assert.equal(dayScore(tasks, {}, '2026-12-02').max, 3); // a متوقفة
});

test('الإنجاز لمهمة غير معمول بها في ذلك اليوم لا يُحتسب', () => {
  const fast = mk('f', 5, [1, 4], [[START, null]]);
  const log = { '2026-12-02': { f: true } }; // الأربعاء
  assert.equal(dayScore([fast], log, '2026-12-02').done, 0);
  assert.equal(dayScore([fast], { '2026-12-03': { f: true } }, '2026-12-03').done, 5);
});

test('النسبة والأسبوع', () => {
  const t1 = mk('t1', 2, [0, 1, 2, 3, 4, 5, 6], [[START, null]]);
  const t2 = mk('t2', 4, [0, 1, 2, 3, 4, 5, 6], [[START, null]]);
  const log = { '2026-11-28': { t1: true, t2: true }, '2026-11-29': { t2: true } };
  const w = weekScore([t1, t2], log, '2026-12-01');
  assert.equal(w.max, 6 * 7);
  assert.equal(w.done, 6 + 4);
  assert.ok(Math.abs(w.pct - 10 / 42) < 1e-9);
});

test('streak: اليوم الجاري لا يقطع السلسلة، والفراغ يقطعها', () => {
  const t = mk('t', 1, [0, 1, 2, 3, 4, 5, 6], [['2026-11-20', null]]);
  const log = {
    '2026-12-01': { t: true },
    '2026-12-02': { t: true },
    // اليوم ٢٠٢٦-١٢-٠٣ لم يُنجَز بعد
  };
  assert.equal(streak([t], log, '2026-12-03'), 2);
  log['2026-12-03'] = { t: true };
  assert.equal(streak([t], log, '2026-12-03'), 3);
  delete log['2026-12-02'];
  assert.equal(streak([t], log, '2026-12-03'), 1);
});

test('recentWeeks: ٦ أسابيع الأقدم أولًا', () => {
  const t = mk('t', 1, [0, 1, 2, 3, 4, 5, 6], [[START, null]]);
  const r = recentWeeks([t], {}, '2026-12-03', 6);
  assert.equal(r.length, 6);
  assert.equal(r[5].start, '2026-11-28');
  assert.equal(r[0].start, '2026-10-24'); // قبل خمسة أسابيع
});

test('كل ذكر في التطبيق له عدّاد تكرار (محدد أو مفتوح)', () => {
  const missing = [];
  for (const [id, d] of Object.entries(DHIKR))
    d.sections.forEach((sec, si) =>
      sec.items.forEach((it, ii) => {
        if (!(it.count > 0) && !it.open) missing.push(`${id}:${si}-${ii}`);
        for (const q of it.quran || []) assert.ok(QURAN[q], `سورة ناقصة ${q}`);
      })
    );
  assert.deepEqual(missing, []);
});

test('كل مهمة لها ذكر تشير إلى نص موجود', () => {
  for (const t of DEFAULT_TASKS) if (t.dhikr) assert.ok(DHIKR[t.dhikr], t.id);
});

test('لا تظهر عبارة «الجماعة الأولى» في عناوين المهام، والصلوات الخمس ثابتة على وقتها', () => {
  assert.ok(!DEFAULT_TASKS.some((x) => x.title.includes('الجماعة')));
  const fixed = DEFAULT_TASKS.filter((x) => x.fixed);
  assert.equal(fixed.length, 5);
  assert.ok(fixed.every((x) => x.title === 'الصلاة على وقتها'));
});

// ───────────── الأيام البيض والتقويم الهجري ─────────────
import { hijriParts, civilHijri, setHijriOffset } from '../src/lib/hijri.js';

test('الأيام البيض: ثلاثة أيام متتالية فقط (١٣-١٥) في كل شهر هجري', () => {
  setHijriOffset(0);
  const white = { ...DEFAULT_TASKS.find((t) => t.id === 'quran_white'), periods: [['2026-12-01', null]] };
  assert.deepEqual(white.hijriDays, [13, 14, 15]);
  assert.equal(white.fasting, true);
  const on = [];
  for (let i = 0; i < 60; i++) {
    const k = addDays('2026-12-05', i);
    if (isActiveOn(white, k)) on.push(k);
  }
  assert.equal(on.length, 6); // شهران × ٣ أيام
  assert.equal(addDays(on[0], 1), on[1]);
  assert.equal(addDays(on[1], 1), on[2]);
  for (const k of on) assert.ok([13, 14, 15].includes(hijriParts(k).day));
});

test('تعديل الهجري يحرّك الأيام البيض يومًا', () => {
  setHijriOffset(0);
  const white = { ...DEFAULT_TASKS.find((t) => t.id === 'quran_white'), periods: [['2026-12-01', null]] };
  const first0 = Array.from({ length: 40 }, (_, i) => addDays('2026-12-05', i)).find((k) => isActiveOn(white, k));
  setHijriOffset(1); // نقدّم الهجري يومًا: يقع ١٣ قبل يوم
  const first1 = Array.from({ length: 40 }, (_, i) => addDays('2026-12-05', i)).find((k) => isActiveOn(white, k));
  setHijriOffset(0);
  assert.equal(addDays(first1, 1), first0);
});

test('الحساب الجدولي الاحتياطي قريب من أم القرى (فرق ≤ يوم)', () => {
  setHijriOffset(0);
  let off = 0;
  for (let i = 0; i < 365; i++) {
    const k = addDays('2026-01-01', i);
    const u = hijriParts(k);
    const [y, m, d] = k.split('-').map(Number);
    const c = civilHijri(y, m, d);
    const approx = (h) => h.year * 354 + (h.month - 1) * 29.5 + h.day;
    if (Math.abs(approx(u) - approx(c)) > 2.5) off++;
  }
  assert.equal(off, 0);
});

test('مهمة الأيام البيض تُحتسب وزنها ٥ في يومها فقط', () => {
  setHijriOffset(0);
  const white = { ...DEFAULT_TASKS.find((t) => t.id === 'quran_white'), periods: [['2026-12-01', null]] };
  const day = Array.from({ length: 40 }, (_, i) => addDays('2026-12-05', i)).find((k) => isActiveOn(white, k));
  assert.equal(dayScore([white], {}, day).max, 5);
  assert.equal(dayScore([white], {}, addDays(day, -5)).max, 0);
});

// ───────────── خطة تذكير الصيام ─────────────
import { planFastReminders } from '../src/lib/fastPlan.js';

const withPeriods = (ids) =>
  DEFAULT_TASKS.map((t) => ({ ...t, periods: ids.includes(t.id) ? [['2026-11-28', null]] : [] }));
const NOW = new Date(2026, 11, 5, 9, 0, 0); // السبت ٥ ديسمبر صباحًا

test('تذكير الصيام: مساء الأحد والأربعاء قبل الاثنين والخميس، في الوقت المحدد', () => {
  setHijriOffset(0);
  const plan = planFastReminders(withPeriods(['quran_fast']), { on: true, h: 18, m: 30 }, '2026-12-05', NOW);
  assert.ok(plan.length >= 10);
  for (const p of plan) {
    assert.ok([1, 4].includes(dow(p.fastDay)), p.fastDay); // يوم الصيام اثنين أو خميس
    assert.equal(dow(toKey(p.when)), (dow(p.fastDay) + 6) % 7); // التذكير في المساء السابق
    assert.equal(p.when.getHours(), 18);
    assert.equal(p.when.getMinutes(), 30);
    assert.ok(p.when > NOW);
    assert.match(p.body, /^غدًا /);
  }
});

test('تذكير الصيام: لا شيء إذا أُوقف الصيام أو أُطفئ التذكير', () => {
  assert.equal(planFastReminders(withPeriods([]), { on: true, h: 18, m: 30 }, '2026-12-05', NOW).length, 0);
  assert.equal(planFastReminders(withPeriods(['quran_fast']), { on: false, h: 18, m: 30 }, '2026-12-05', NOW).length, 0);
});

test('تذكير الأيام البيض: مساء ١٢ و١٣ و١٤ هجري', () => {
  setHijriOffset(0);
  const plan = planFastReminders(withPeriods(['quran_white']), { on: true, h: 18, m: 30 }, '2026-12-05', NOW);
  assert.equal(plan.length, 3); // أفق ٤٥ يومًا يشمل ١٣-١٥ رجب فقط (٢٢-٢٤ ديسمبر ٢٠٢٦)
  assert.deepEqual(plan.map((p) => p.fastDay), ['2026-12-22', '2026-12-23', '2026-12-24']);
  assert.deepEqual(plan.map((p) => toKey(p.when)), ['2026-12-21', '2026-12-22', '2026-12-23']);
  for (const p of plan) {
    assert.ok([13, 14, 15].includes(hijriParts(p.fastDay).day));
    assert.match(p.body, /الأيام البيض/);
  }
});

test('تذكير واحد في اليوم عند اجتماع الاثنين/الخميس مع الأيام البيض', () => {
  setHijriOffset(0);
  const plan = planFastReminders(withPeriods(['quran_fast', 'quran_white']), { on: true, h: 18, m: 30 }, '2026-12-05', NOW);
  const ids = plan.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});
