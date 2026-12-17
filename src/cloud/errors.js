// يحوّل أخطاء الخادم إلى رسائل عربية مفهومة.
const MESSAGES = {
  code_not_found: 'هذا الرمز غير صحيح. تأكد منه مع مدير الرفقة.',
  companion_taken: 'صاحب هذا الرمز مرتبط برفيق آخر.',
  already_paired: 'أنت مرتبط برفيق بالفعل. افصل الارتباط أولًا.',
  already_in_group: 'أنت في رفقة بالفعل. اخرج منها أولًا إن أردت غيرها.',
  not_in_group: 'لست في رفقة بعد.',
  group_full: 'اكتمل عدد أعضاء هذه الرفقة.',
  owner_cannot_leave: 'مدير الرفقة لا يغادرها. احذف الرفقة أو أبقِ فيها.',
  not_allowed: 'هذا الإجراء ليس من صلاحياتك.',
  not_a_member: 'هذا الشخص ليس من الرفقة.',
  invalid_input: 'تحقق مما كتبته وأعد المحاولة.',
  suggestion_closed: 'انتهى التصويت على هذا الاقتراح.',
  not_unanimous: 'لا يمكن اعتماد العبادة قبل موافقة جميع أعضاء الرفقة.',
  too_many_open: 'لديك ثلاثة اقتراحات مفتوحة. انتظر حتى يُحسم أحدها.',
  already_suggested: 'هذه العبادة مقترحة أو معتمدة بالفعل في رفقتك.',
  too_many_messages: 'أرسلت رسائل كثيرة في ساعة. حاول لاحقًا.',
  not_authenticated: 'انتهت جلستك. سجّل الدخول من جديد.',
  invalid_email: 'اكتب بريدًا إلكترونيًا صحيحًا.',
  invalid_code: 'الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا.',
  rate_limit: 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.',
  offline: 'تعذّر الاتصال بالإنترنت. تحقق من الشبكة وأعد المحاولة.',
  unknown: 'حدث خطأ غير متوقع. أعد المحاولة.',
};

export function errorCode(err) {
  const raw = String((err && (err.message || err.code || err.error_description)) || err || '').toLowerCase();
  for (const k of ['code_not_found', 'companion_taken', 'already_paired', 'already_in_group', 'not_in_group', 'group_full', 'owner_cannot_leave', 'not_allowed', 'not_a_member', 'invalid_input', 'suggestion_closed', 'not_unanimous', 'too_many_open', 'already_suggested', 'too_many_messages', 'not_authenticated']) {
    if (raw.includes(k)) return k;
  }
  if (err && err.__code) return err.__code;
  if (raw.includes('rate limit') || raw.includes('too many') || (err && err.status === 429)) return 'rate_limit';
  if (raw.includes('token') && (raw.includes('expired') || raw.includes('invalid'))) return 'invalid_code';
  if (raw.includes('email') && raw.includes('invalid')) return 'invalid_email';
  if (raw.includes('network') || raw.includes('failed to fetch') || raw.includes('fetch')) return 'offline';
  return 'unknown';
}

export const arabicError = (err) => MESSAGES[errorCode(err)] || MESSAGES.unknown;

export class CloudError extends Error {
  constructor(code) {
    super(code);
    this.__code = code;
  }
}
