// واجهة الخادم. createApi(client) تعمل مع عميل supabase الحقيقي، وdemoApi يطابق شكلها.
// لا منطق هنا غير الاتصال: كل دالة تعيد بيانات بسيطة أو ترمي خطأ.
const throwIf = (r) => {
  if (r && r.error) throw r.error;
  return r.data;
};

const mapProfile = (p) =>
  p ? { id: p.id, name: p.name || '', inviteCode: p.invite_code, companionId: p.companion_id || null, pairedAt: p.paired_at || null } : null;

/** رابط العودة بعد الضغط على رابط البريد (deep link). يجب أن يكون مسجلًا في Supabase */
export const AUTH_REDIRECT_URL = 'muhasaba://login';

/**
 * يحلّل رابط الدخول القادم من البريد (رابط عميق أو رابط ملصوق).
 * يعيد: { kind:'session', access_token, refresh_token } أو { kind:'code', code }
 *        أو { kind:'otp', token|token_hash, type } أو null إن لم يكن رابط دخول.
 */
export function parseAuthUrl(url) {
  try {
    const u = String(url || '').trim();
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) return null;
    const hash = u.includes('#') ? u.slice(u.indexOf('#') + 1) : '';
    const query = u.includes('?') ? u.slice(u.indexOf('?') + 1).split('#')[0] : '';
    const hp = new URLSearchParams(hash);
    const qp = new URLSearchParams(query);
    const get = (k) => hp.get(k) || qp.get(k);
    const access_token = get('access_token');
    const refresh_token = get('refresh_token');
    if (access_token && refresh_token) return { kind: 'session', access_token, refresh_token };
    const code = get('code');
    if (code) return { kind: 'code', code };
    const token_hash = get('token_hash');
    const type = get('type') || 'magiclink';
    if (token_hash) return { kind: 'otp', token_hash, type };
    const token = get('token');
    if (token) return { kind: 'otp', token, type };
    return null;
  } catch {
    return null;
  }
}

export function createApi(client) {
  return {
    async getSession() {
      const { data } = await client.auth.getSession();
      const u = data && data.session && data.session.user;
      return u ? { userId: u.id, email: u.email || '' } : null;
    },
    onAuthChange(cb) {
      const { data } = client.auth.onAuthStateChange((_e, session) => {
        const u = session && session.user;
        cb(u ? { userId: u.id, email: u.email || '' } : null);
      });
      return () => data.subscription.unsubscribe();
    },
    async sendOtp(email) {
      throwIf(await client.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: AUTH_REDIRECT_URL } }));
    },
    async verifyOtp(email, token) {
      const d = throwIf(await client.auth.verifyOtp({ email, token, type: 'email' }));
      const u = d && d.user;
      if (!u) throw new Error('invalid token');
      return { userId: u.id, email: u.email || email };
    },
    /**
     * يدخل عبر رابط البريد (رابط عميق فتح التطبيق، أو رابط الصقه المستخدم).
     * يدعم التدفق الضمني (access_token) و PKCE (code) ورموز OTP.
     */
    async redeemAuthUrl(url) {
      const p = parseAuthUrl(url);
      if (!p) throw Object.assign(new Error('invalid link'), { __code: 'invalid_code' });
      let session;
      if (p.kind === 'session') {
        const d = throwIf(await client.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token }));
        session = d && d.session;
      } else if (p.kind === 'code') {
        const d = throwIf(await client.auth.exchangeCodeForSession(p.code));
        session = d && d.session;
      } else {
        const args = p.token_hash ? { token_hash: p.token_hash, type: p.type } : { token: p.token, type: p.type };
        const d = throwIf(await client.auth.verifyOtp(args));
        session = d && d.session;
      }
      const u = session && session.user;
      if (!u) throw new Error('invalid token');
      return { userId: u.id, email: u.email || '' };
    },
    async signOut() {
      await client.auth.signOut();
    },

    async fetchProfile(userId) {
      const r = await client
        .from('profiles')
        .select('id,name,invite_code,companion_id,paired_at')
        .eq('id', userId)
        .maybeSingle();
      return mapProfile(throwIf(r));
    },
    async fetchCompanion(companionId) {
      const r = await client.from('profiles').select('id,name,paired_at').eq('id', companionId).maybeSingle();
      const p = throwIf(r);
      return p ? { id: p.id, name: p.name || '', pairedAt: p.paired_at } : null;
    },
    async updateName(userId, name) {
      throwIf(await client.from('profiles').update({ name }).eq('id', userId));
    },
    async pairWithCode(code) {
      const d = throwIf(await client.rpc('pair_with_code', { p_code: code }));
      const row = Array.isArray(d) ? d[0] : d;
      return { id: row.out_id, name: row.out_name || '' };
    },
    async unpair() {
      throwIf(await client.rpc('unpair'));
    },

    async pushBackup(userId, data) {
      throwIf(
        await client.from('backups').upsert({ user_id: userId, data, updated_at: new Date().toISOString() })
      );
    },
    async pullBackup(userId) {
      const r = await client.from('backups').select('data,updated_at').eq('user_id', userId).maybeSingle();
      const b = throwIf(r);
      return b ? { data: b.data, updatedAt: b.updated_at } : null;
    },
    async pushDailyScores(userId, rows) {
      if (!rows.length) return;
      throwIf(
        await client
          .from('daily_scores')
          .upsert(rows.map((r) => ({ user_id: userId, day: r.day, done: r.done, total: r.total })))
      );
    },
    async fetchScores(userId, fromDay) {
      const r = await client
        .from('daily_scores')
        .select('day,done,total,updated_at')
        .eq('user_id', userId)
        .gte('day', fromDay)
        .order('day', { ascending: true });
      return (throwIf(r) || []).map((x) => ({ day: x.day, done: x.done, total: x.total, updatedAt: x.updated_at }));
    },
  };
}

let singleton = null;

/** يبني عميل supabase الحقيقي عند أول طلب فقط (حتى لا يُحمَّل في الوضع المحلي) */
export function getRealApi() {
  if (singleton) return singleton;
  // eslint-disable-next-line global-require
  require('react-native-url-polyfill/auto');
  // eslint-disable-next-line global-require
  const { createClient } = require('@supabase/supabase-js');
  // eslint-disable-next-line global-require
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  // eslint-disable-next-line global-require
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = require('./config');
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  singleton = { ...createApi(client), client };
  return singleton;
}
