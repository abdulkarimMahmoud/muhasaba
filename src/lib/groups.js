// منطق الرفقة (مجموعة الأصدقاء): دوال نقية قابلة للاختبار، بلا اعتماد على الواجهة أو الخادم.
import { DEFAULT_TASKS } from '../data/tasks.js';

export const MAX_MEMBERS = 50;
export const MAX_MESSAGE_LEN = 300;
export const MAX_OPEN_PER_MEMBER = 3;

/** اعتماد العبادة يتطلب موافقة جميع الأعضاء، حفاظًا على شرط الإجماع. */
export const approvalNeeded = (members) => Math.max(1, members);
/** أي رفض يعني أن شرط الإجماع لم يتحقق. */
export const rejectAt = (members) => (members > 0 ? 1 : 0);

/**
 * يلخّص أصوات اقتراح. الأصوات تُحسب من الأعضاء الحاليين فقط.
 * @returns {{yes:number,no:number,need:number,members:number,mine:boolean|null,left:number}}
 */
export function tally(votes, memberIds, myId) {
  const ids = new Set(memberIds);
  let yes = 0;
  let no = 0;
  let mine = null;
  for (const v of votes || []) {
    if (!ids.has(v.userId)) continue;
    if (v.yes) yes += 1;
    else no += 1;
    if (v.userId === myId) mine = !!v.yes;
  }
  const members = ids.size;
  const need = approvalNeeded(members);
  return { yes, no, need, members, mine, left: Math.max(0, need - yes) };
}

/** مهمة محلية من اقتراح معتمد لم تكن في جدول التطبيق الأصلي */
export function taskFromSuggestion(s, today) {
  return {
    id: 'grp_' + s.id,
    section: s.section,
    title: s.title,
    weight: s.weight,
    days: s.days.slice(),
    fixed: false,
    light: false,
    dhikr: null,
    fasting: false,
    hijriDays: null,
    custom: true, // تُحذف وتُدار كمهمة خاصة، لكن grp تعني أنها جاءت من الرفقة
    grp: true,
    periods: [[today, null]],
  };
}

/**
 * يفعّل الاقتراحات المعتمدة محليًا مرة واحدة لكل اقتراح، بعد ذلك يبقى الاختيار للمستخدم
 * (إن أوقف المهمة لا نعيد تفعيلها). التفعيل يبدأ من اليوم لا من يوم الاعتماد، فلا يُحاسَب على أيام لم يعلم بها.
 * @param tasks  مهام المستخدم
 * @param approved اقتراحات حالتها approved: [{id,title,weight,section,days,taskRef}]
 * @param seen   معرّفات اقتراحات عولجت سابقًا
 * @returns {{tasks, seen, added:string[]}}  added = عناوين ما فُعّل الآن
 */
export function applyApproved(tasks, approved, seen, today) {
  const done = new Set(seen || []);
  let next = tasks;
  const added = [];
  for (const s of approved) {
    if (done.has(s.id)) continue;
    done.add(s.id);
    const local = s.taskRef ? next.find((t) => t.id === s.taskRef && !t.custom) : null;
    if (local) {
      if (!(local.periods || []).some(([, to]) => to == null)) {
        next = next.map((t) => (t === local ? { ...t, periods: [...(t.periods || []), [today, null]] } : t));
        added.push(local.title);
      }
      continue;
    }
    if (next.some((t) => t.id === 'grp_' + s.id)) continue;
    next = [...next, taskFromSuggestion(s, today)];
    added.push(s.title);
  }
  return { tasks: next, seen: [...done], added };
}

/** عند مغادرة الرفقة: ما جاء منها يصبح مهمة خاصة عادية بلا أي ارتباط */
export function detachGroupTasks(tasks) {
  if (!tasks.some((t) => t.grp)) return tasks;
  return tasks.map((t) => (t.grp ? { ...t, grp: false } : t));
}

/** مهام الجدول الأصلي التي يمكن اقتراحها (غير الثابتة وغير المفعّلة عندي الآن) */
export function catalogCandidates(tasks, alreadySuggestedRefs = []) {
  const taken = new Set(alreadySuggestedRefs);
  const enabled = new Set(
    tasks.filter((t) => (t.periods || []).some(([, to]) => to == null)).map((t) => t.id)
  );
  return DEFAULT_TASKS.filter((t) => !t.fixed && !enabled.has(t.id) && !taken.has(t.id));
}

export const ROLE_LABEL = { owner: 'المدير', deputy: 'النائب', member: 'عضو' };
export const isLeader = (role) => role === 'owner' || role === 'deputy';

/** ترتيب ثابت: المدير ثم النائب ثم الباقون بالاسم. لا ترتيب بالنسب حتى لا تتحول العبادة إلى سباق */
export function sortMembers(members) {
  const rank = { owner: 0, deputy: 1, member: 2 };
  return members
    .slice()
    .sort((a, b) => rank[a.role] - rank[b.role] || String(a.name).localeCompare(String(b.name), 'ar'));
}

/** متوسط إنجاز الرفقة هذا الأسبوع (متوسط من لديهم بيانات) */
export function groupAverage(summaries) {
  const vals = summaries.map((s) => s && s.weekPct).filter((v) => v != null);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

/** أعضاء لم يسجّلوا شيئًا منذ أيام: فرصة للتشجيع (للمدير والنائب) */
export function needEncouragement(members, summaries, today, threshold = 0.3) {
  return members.filter((m) => {
    const s = summaries[m.id];
    if (!s || !s.hasData) return true;
    return s.weekPct != null && s.weekPct < threshold && s.perDay.filter((d) => !d.future).length >= 3;
  });
}

/** رسائل جاهزة للتشجيع. {name} يُستبدل باسم المستلم إن كانت الرسالة فردية */
export const ENCOURAGEMENTS = [
  { id: 'e1', text: 'جزاكم الله خيرًا على ثباتكم. قليلٌ دائم خير من كثير منقطع.' },
  { id: 'e2', text: 'أسبوع جديد وهمّة جديدة. ابدؤوه بالصلاة على وقتها وأذكار الصباح.' },
  { id: 'e3', text: 'من سلك طريقًا يلتمس فيه علمًا أو عملًا صالحًا سهّل الله له به طريقًا إلى الجنة. واصلوا.' },
  { id: 'e4', text: 'لا تحقّروا من المعروف شيئًا. نقطة اليوم تُبنى عليها نقاط الأسبوع.' },
  { id: 'e5', text: 'تذكّروا أننا نشدّ عضد بعضنا. من تعثّر اليوم فنحن معه غدًا.' },
  { id: 'e6', text: 'اللهم أعنّا على ذكرك وشكرك وحسن عبادتك. لا تتركوا ورد الليلة.' },
];
export const PERSONAL_ENCOURAGEMENTS = [
  { id: 'p1', text: 'يا {name}، افتقدناك. عُد ولو بالصلوات الخمس على وقتها، فنحن معك.' },
  { id: 'p2', text: 'ما شاء الله يا {name}، ثباتك يشدّنا. استمر.' },
  { id: 'p3', text: 'يا {name}، لا بأس إن تعثّرت. ابدأ اليوم من جديد ولو بخطوة صغيرة.' },
];
export const fillName = (text, name) => text.replace('{name}', name || 'أخي');

/** ما ينتظرني في الرفقة: اقتراحات مفتوحة لم أصوّت عليها، ورسائل لم أقرأها */
export function pendingParts({ suggestions, votes, messages, myId, msgSeenAt }) {
  if (!myId) return { open: 0, unread: 0 };
  const voted = new Set((votes || []).filter((v) => v.userId === myId).map((v) => v.suggestionId));
  const open = (suggestions || []).filter((s) => s.status === 'open' && !voted.has(s.id)).length;
  const unread = (messages || []).filter((m) => m.senderId !== myId && (!msgSeenAt || m.createdAt > msgSeenAt)).length;
  return { open, unread };
}

export function pendingCount(args) {
  const { open, unread } = pendingParts(args);
  return open + unread;
}
