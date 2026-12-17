import test from 'node:test';
import assert from 'node:assert/strict';
import {
  approvalNeeded, rejectAt, tally, applyApproved, detachGroupTasks, catalogCandidates,
  sortMembers, pendingCount, pendingParts, needEncouragement, groupAverage, fillName, MAX_MEMBERS,
} from '../src/lib/groups.js';
import { DEFAULT_TASKS } from '../src/data/tasks.js';
import { isActiveOn } from '../src/lib/scoring.js';

const fresh = () => DEFAULT_TASKS.map((t) => ({ ...t, periods: t.light || t.fixed ? [['2026-12-01', null]] : [], custom: false }));
const sug = (o) => ({ id: 's1', title: 'صلة رحم', weight: 3, section: 'adhkar', days: [5], taskRef: null, ...o });

test('الإجماع مطلوب لقبول اقتراح العبادة', () => {
  assert.deepEqual([1, 2, 3, 4, 13, 25, 26, 50].map(approvalNeeded), [1, 2, 3, 4, 13, 25, 26, 50]);
  assert.deepEqual([1, 2, 3, 4, 13, 50].map(rejectAt), [1, 1, 1, 1, 1, 1]);
  assert.equal(MAX_MEMBERS, 50);
});

test('tally: يتجاهل أصوات من غادروا ويعرف صوتي', () => {
  const votes = [
    { userId: 'a', yes: true }, { userId: 'b', yes: true }, { userId: 'c', yes: false },
    { userId: 'gone', yes: true },
  ];
  const t = tally(votes, ['a', 'b', 'c', 'd'], 'c');
  assert.deepEqual({ yes: t.yes, no: t.no, need: t.need, members: t.members, mine: t.mine, left: t.left }, { yes: 2, no: 1, need: 4, members: 4, mine: false, left: 2 });
  assert.equal(tally([], ['a'], 'a').mine, null);
});

test('applyApproved: مهمة جديدة تُضاف من اليوم ولمرة واحدة', () => {
  const r = applyApproved(fresh(), [sug()], [], '2026-12-17');
  const t = r.tasks.find((x) => x.id === 'grp_s1');
  assert.ok(t && t.grp && t.custom);
  assert.deepEqual(t.periods, [['2026-12-17', null]]);
  assert.deepEqual(r.added, ['صلة رحم']);
  assert.ok(isActiveOn(t, '2026-12-18')); // الجمعة
  // لا تتكرر
  const again = applyApproved(r.tasks, [sug()], r.seen, '2026-12-18');
  assert.equal(again.tasks.length, r.tasks.length);
  assert.deepEqual(again.added, []);
});

test('applyApproved: عبادة من الجدول الأصلي تُفعَّل، ولا تُعاد بعد إيقافها', () => {
  const s = sug({ id: 's2', title: 'الضحى ٤ ركعات', taskRef: 'fajr_duha', days: [0, 1, 2, 3, 4, 5, 6] });
  const r = applyApproved(fresh(), [s], [], '2026-12-17');
  const duha = r.tasks.find((t) => t.id === 'fajr_duha');
  assert.deepEqual(duha.periods, [['2026-12-17', null]]);
  assert.equal(r.tasks.filter((t) => t.id === 'fajr_duha').length, 1);
  // المستخدم أوقفها لاحقًا ثم تُحدَّث الرفقة: لا تعود
  const off = r.tasks.map((t) => (t.id === 'fajr_duha' ? { ...t, periods: [['2026-12-17', '2026-12-20']] } : t));
  const again = applyApproved(off, [s], r.seen, '2026-12-21');
  assert.deepEqual(again.tasks.find((t) => t.id === 'fajr_duha').periods, [['2026-12-17', '2026-12-20']]);
  // وإن كانت مفعّلة أصلًا فلا إضافة ولا إعلان
  const on = applyApproved(fresh(), [sug({ id: 's3', taskRef: 'fajr_morning', title: 'أذكار الصباح' })], [], '2026-12-17');
  assert.deepEqual(on.added, []);
});

test('detachGroupTasks: تصبح خاصة', () => {
  const r = applyApproved(fresh(), [sug()], [], '2026-12-17');
  const d = detachGroupTasks(r.tasks);
  const t = d.find((x) => x.id === 'grp_s1');
  assert.equal(t.grp, false);
  assert.equal(t.custom, true);
  assert.equal(detachGroupTasks(fresh()).length, fresh().length);
});

test('catalogCandidates: غير الثابتة وغير المفعّلة وغير المقترحة', () => {
  const list = catalogCandidates(fresh(), ['fajr_duha']);
  assert.ok(list.length > 10);
  assert.ok(!list.some((t) => t.fixed || t.id === 'fajr_duha' || t.id === 'fajr_morning'));
});

test('sortMembers: المدير فالنائب فالأعضاء بالاسم', () => {
  const l = sortMembers([
    { id: '1', name: 'يوسف', role: 'member' }, { id: '2', name: 'سلمان', role: 'deputy' },
    { id: '3', name: 'خالد', role: 'member' }, { id: '4', name: 'أحمد', role: 'owner' },
  ]);
  assert.deepEqual(l.map((m) => m.id), ['4', '2', '3', '1']);
});

test('pendingCount: اقتراحات لم أصوّت عليها ورسائل جديدة', () => {
  const base = {
    myId: 'me', msgSeenAt: '2026-12-10T00:00:00Z',
    suggestions: [{ id: 'a', status: 'open' }, { id: 'b', status: 'open' }, { id: 'c', status: 'approved' }],
    votes: [{ suggestionId: 'a', userId: 'me', yes: true }],
    messages: [
      { senderId: 'x', createdAt: '2026-12-11T00:00:00Z' }, { senderId: 'x', createdAt: '2026-12-01T00:00:00Z' },
      { senderId: 'me', createdAt: '2026-12-12T00:00:00Z' },
    ],
  };
  assert.equal(pendingCount(base), 2);
  assert.equal(pendingCount({ ...base, msgSeenAt: null }), 3);
  assert.equal(pendingCount({ ...base, myId: null }), 0);
  assert.deepEqual(pendingParts(base), { open: 1, unread: 1 });
});

test('needEncouragement وgroupAverage', () => {
  const day = (future, pct) => ({ future, pct });
  const low = { hasData: true, weekPct: 0.1, perDay: [day(false, 0.1), day(false, 0), day(false, 0.2), day(true, null)] };
  const ok = { hasData: true, weekPct: 0.8, perDay: [day(false, 0.8), day(false, 0.8), day(false, 0.8)] };
  const members = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const need = needEncouragement(members, { a: low, b: ok }, '2026-12-17');
  assert.deepEqual(need.map((m) => m.id), ['a', 'c']); // c بلا بيانات
  assert.equal(groupAverage([low, ok, null]), 0.45);
  assert.equal(groupAverage([]), null);
  assert.equal(fillName('يا {name}', 'خالد'), 'يا خالد');
});
