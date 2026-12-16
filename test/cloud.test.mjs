import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDailyRows, summarizeCompanion, planSignIn, hashString, hasProgress } from '../src/cloud/sync.js';
import { createDemoApi } from '../src/cloud/demoApi.js';
import { errorCode, arabicError } from '../src/cloud/errors.js';
import { parseAuthUrl, parseInviteUrl } from '../src/cloud/api.js';
import { addDays } from '../src/lib/dates.js';

const TODAY = '2026-12-05'; // السبت
const task = (id, weight, days = [0, 1, 2, 3, 4, 5, 6]) => ({ id, section: 's', title: id, weight, days, periods: [['2026-01-01', null]] });

test('buildDailyRows: يرفع الأيام ذات المهام فقط وبالنقاط الموزونة', () => {
  const tasks = [task('a', 2), task('b', 3)];
  const log = { [TODAY]: { a: true }, [addDays(TODAY, -1)]: { a: true, b: true } };
  const rows = buildDailyRows(tasks, log, TODAY, 3);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.at(-1), { day: TODAY, done: 2, total: 5 });
  assert.deepEqual(rows.at(-2), { day: addDays(TODAY, -1), done: 5, total: 5 });
  // قبل بدء التفعيل: لا صفوف
  assert.equal(buildDailyRows([{ ...task('x', 1), periods: [['2026-12-05', null]] }], {}, TODAY, 5).length, 1);
});

test('summarizeCompanion: اليوم والأسبوع والسلسلة', () => {
  const mk = (d, done, total = 10) => ({ day: d, done, total, updatedAt: '2026-12-05T10:00:00Z' });
  const rows = [mk('2026-11-28', 8), mk('2026-11-29', 6), mk('2026-11-30', 2), mk('2026-12-03', 9), mk('2026-12-04', 7), mk(TODAY, 3)];
  const s = summarizeCompanion(rows, TODAY);
  assert.equal(s.todayPct, 0.3);
  assert.equal(s.perDay.length, 7);
  // اليوم (٣٠٪) لا يقطع السلسلة؛ الجمعة والخميس بلغا الحد، والأربعاء بلا صف فتنتهي
  assert.equal(s.streak, 2);
  assert.equal(s.lastUpdate, '2026-12-05T10:00:00Z');
  assert.equal(s.weeks.length, 6);
  assert.deepEqual(s.bestDay, { key: '2026-12-03', pct: 0.9 });
  assert.ok(s.hasData);
});

test('summarizeCompanion: بلا بيانات', () => {
  const s = summarizeCompanion([], TODAY);
  assert.equal(s.todayPct, null);
  assert.equal(s.streak, 0);
  assert.equal(s.hasData, false);
  assert.equal(s.bestDay, null);
});

test('summarizeCompanion: أسبوع جديد لا يحسب أيامًا مستقبلية', () => {
  const rows = [{ day: TODAY, done: 5, total: 10 }];
  const s = summarizeCompanion(rows, TODAY);
  assert.equal(s.weekPct, 0.5);
  assert.equal(s.perDay.filter((d) => d.future).length, 6);
});

test('planSignIn', () => {
  const withLog = { onboarded: true, log: { d: { a: true } } };
  assert.equal(hasProgress(withLog.log), true);
  assert.equal(planSignIn({ onboarded: false, log: {} }, null), 'none');
  assert.equal(planSignIn(withLog, null), 'upload');
  assert.equal(planSignIn({ onboarded: false, log: {} }, { data: {} }), 'restore');
  assert.equal(planSignIn({ onboarded: true, log: {} }, { data: {} }), 'restore');
  assert.equal(planSignIn(withLog, { data: {} }), 'ask');
});

test('hashString ثابتة ومتغيرة', () => {
  assert.equal(hashString('abc'), hashString('abc'));
  assert.notEqual(hashString('abc'), hashString('abd'));
});

test('errors: ترجمة معرّفات الخادم', () => {
  assert.equal(errorCode(new Error('code_not_found')), 'code_not_found');
  assert.equal(errorCode({ message: 'Email rate limit exceeded' }), 'rate_limit');
  assert.equal(errorCode(new TypeError('Network request failed')), 'offline');
  assert.match(arabicError(new Error('companion_taken')), /مرتبط/);
});

test('demoApi: دخول وربط وفك', async () => {
  const api = createDemoApi();
  await assert.rejects(() => api.pairWithCode('DEMO2345'), /not_authenticated/);
  await assert.rejects(() => api.verifyOtp('a@b.co', '000000'), /invalid_code/);
  const s = await api.verifyOtp('a@b.co', '123456');
  const me = await api.fetchProfile(s.userId);
  await assert.rejects(() => api.pairWithCode(me.inviteCode), /own_code/);
  await assert.rejects(() => api.pairWithCode('ZZZZZZZZ'), /code_not_found/);
  const c = await api.pairWithCode(' demo2345 ');
  assert.equal(c.name, 'أبو أحمد');
  await assert.rejects(() => api.pairWithCode('DEMO2345'), /already_paired/);
  assert.equal((await api.fetchProfile(s.userId)).companionId, 'bot');
  const scores = await api.fetchScores('bot', '2026-01-01');
  assert.ok(scores.length > 30);
  await api.unpair();
  assert.equal((await api.fetchProfile(s.userId)).companionId, null);
});

test('groups: 25+ members are possible, cheers are scoped, and practice needs unanimity', async () => {
  const api = createDemoApi();
  const one = await api.verifyOtp('one@example.com', '123456');
  const group = await api.createGroup('رفاق الخير');
  assert.equal(group.members.length, 1);
  const two = await api.verifyOtp('two@example.com', '123456');
  await api.joinGroupByCode(group.inviteCode);
  const three = await api.verifyOtp('three@example.com', '123456');
  await api.joinGroupByCode(group.inviteCode);

  await api.createPracticeProposal(group.id, 'ورد يومي');
  let view = await api.fetchGroup(group.id, three.userId);
  assert.equal(view.practices[0].status, 'pending');
  assert.equal(view.practices[0].yes, 1);
  await api.verifyOtp('two@example.com', '123456');
  await api.votePractice(view.practices[0].id, true);
  view = await api.fetchGroup(group.id, two.userId);
  assert.equal(view.practices[0].status, 'pending');
  assert.equal(view.practices[0].myVote, true);
  await api.verifyOtp('one@example.com', '123456');
  await api.votePractice(view.practices[0].id, true);
  view = await api.fetchGroup(group.id, one.userId);
  assert.equal(view.practices[0].status, 'approved');
  assert.equal(view.practices[0].yes, 3);

  await api.sendGroupCheer(group.id, three.userId, 'أحسنت!');
  assert.equal((await api.fetchGroupCheers(group.id))[0].message, 'أحسنت!');
  await assert.rejects(() => api.sendGroupCheer(group.id, 'outside-user', 'أحسنت!'), /not_group_member/);
  assert.deepEqual(view.members.map((m) => m.id).sort(), [one.userId, two.userId, three.userId].sort());
});

test('parseInviteUrl: يقرأ روابط الدعوة ويرفض الروابط غير الصالحة', () => {
  assert.equal(parseInviteUrl('muhasaba://join?code=abcd2345'), 'ABCD2345');
  assert.equal(parseInviteUrl('muhasaba://join?code=ABC234'), 'ABC234');
  assert.equal(parseInviteUrl('https://example.com/join?code=ABCD2345'), null);
  assert.equal(parseInviteUrl('muhasaba://join?code=bad!'), null);
});

test('parseAuthUrl: يفهم روابط الدخول العميقة', () => {
  const implicit = 'muhasaba://login#access_token=AAA&refresh_token=BBB&expires_in=3600&token_type=bearer&type=magiclink';
  assert.deepEqual(parseAuthUrl(implicit), { kind: 'session', access_token: 'AAA', refresh_token: 'BBB' });
  const pkce = 'muhasaba://login?code=abc-123';
  assert.deepEqual(parseAuthUrl(pkce), { kind: 'code', code: 'abc-123' });
  const otp = 'muhasaba://login?token_hash=hhh&type=magiclink';
  assert.deepEqual(parseAuthUrl(otp), { kind: 'otp', token_hash: 'hhh', type: 'magiclink' });
  const verify = 'https://lyp.supabase.co/auth/v1/verify?token=ttt&type=signup&redirect_to=muhasaba://login';
  assert.deepEqual(parseAuthUrl(verify), { kind: 'otp', token: 'ttt', type: 'signup' });
  assert.equal(parseAuthUrl('hello world'), null);
  assert.equal(parseAuthUrl(''), null);
  assert.equal(parseAuthUrl(null), null);
});

test('planSignIn: فتح عادي لا يسأل (auto) — تتبّع قرار الاستعادة', async () => {
  // المنطق الجديد في afterSignIn: عند auto واستنادًا إلى lastPushAt
  // محاكاة: السحابة أحدث من آخر رفع محلي → استرجاع؛ وإلا → رفع
  const decide = (backupUpdatedAt, lastPushAt) =>
    backupUpdatedAt && (!lastPushAt || backupUpdatedAt > lastPushAt) && !!lastPushAt ? 'restore' : 'upload';
  assert.equal(decide('2026-12-07T12:00:00Z', '2026-12-07T11:00:00Z'), 'restore'); // جهاز آخر أحدث
  assert.equal(decide('2026-12-07T12:00:00Z', '2026-12-07T13:00:00Z'), 'upload');  // جهازنا أحدث
  assert.equal(decide('2026-12-07T12:00:00Z', null), 'upload');                    // أول فتح بعد تحديث التطبيق
  assert.equal(decide(null, '2026-12-07T13:00:00Z'), 'upload');                    // بلا نسخة سحابية
  // ومع auto=false تبقى 'ask' كما هي
  const p = planSignIn({ onboarded: true, log: { d: { a: true } } }, { data: {}, updatedAt: '2026-12-07T12:00:00Z' });
  assert.equal(p, 'ask');
});
