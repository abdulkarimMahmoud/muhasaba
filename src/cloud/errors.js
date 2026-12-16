// يحوّل أخطاء الخادم إلى رسائل عربية مفهومة.
const MESSAGES = {
  code_not_found: 'هذا الرمز غير صحيح. تحقق من رمز دعوة المجموعة.',
  already_in_group: 'أنت عضو في مجموعة بالفعل. غادرها أولًا للانضمام إلى مجموعة أخرى.',
  not_group_member: 'لا يمكنك تنفيذ هذا الإجراء خارج مجموعتك.',
  invalid_title: 'اكتب اسم العبادة المقترحة (حتى ٦٠ حرفًا).',
  proposal_closed: 'انتهى التصويت على هذا الاقتراح.',
  own_code: 'هذا رمزك أنت. أعطه لرفيقك ليدخله عنده.',
  already_paired: 'أنت مرتبط برفيق بالفعل. افصل الارتباط أولًا.',
  companion_taken: 'صاحب هذا الرمز مرتبط برفيق آخر.',
  not_authenticated: 'انتهت جلستك. سجّل الدخول من جديد.',
  invalid_email: 'اكتب بريدًا إلكترونيًا صحيحًا.',
  invalid_code: 'الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا.',
  rate_limit: 'خدمة البريد المجانية تسمح برسالتي تسجيل فقط في الساعة لكل مستخدم. انتظر 60 دقيقة ثم أعد المحاولة، أو اطلب مني رابط دخول جاهزًا (بدون بريد).',
  offline: 'تعذّر الاتصال بالإنترنت. تحقق من الشبكة وأعد المحاولة.',
  unknown: 'حدث خطأ غير متوقع. أعد المحاولة.',
};

export function errorCode(err) {
  const raw = String((err && (err.message || err.code || err.error_description)) || err || '').toLowerCase();
  for (const k of ['code_not_found', 'own_code', 'already_paired', 'companion_taken', 'not_authenticated', 'already_in_group', 'not_group_member', 'invalid_title', 'proposal_closed']) {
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
