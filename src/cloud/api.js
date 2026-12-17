// واجهة الخادم. createApi(client) تعمل مع عميل supabase الحقيقي، وdemoApi يطابق شكلها.
// لا منطق هنا غير الاتصال: كل دالة تعيد بيانات بسيطة أو ترمي خطأ.
const throwIf = (r) => {
  if (r && r.error) throw r.error;
  return r.data;
};

export const AUTH_REDIRECT_URL = 'muhasaba://login';

export function parseInviteUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'muhasaba:' || u.hostname !== 'join') return null;
    const code = String(u.searchParams.get('code') || '').trim().toUpperCase();
    return /^[A-Z0-9]{6,8}$/.test(code) ? code : null;
  } catch { return null; }
}

export function parseAuthUrl(url) {
  try {
    const u = String(url || '').trim();
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) return null;
    const hash = u.includes('#') ? u.slice(u.indexOf('#') + 1) : '';
    const query = u.includes('?') ? u.slice(u.indexOf('?') + 1).split('#')[0] : '';
    const hp = new URLSearchParams(hash), qp = new URLSearchParams(query);
    const get = (k) => hp.get(k) || qp.get(k);
    const access_token = get('access_token'), refresh_token = get('refresh_token');
    if (access_token && refresh_token) return { kind: 'session', access_token, refresh_token };
    const code = get('code');
    if (code) return { kind: 'code', code };
    const token_hash = get('token_hash'), type = get('type') || 'magiclink';
    if (token_hash) return { kind: 'otp', token_hash, type };
    const token = get('token');
    if (token) return { kind: 'otp', token, type };
    return null;
  } catch { return null; }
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
    async googleOAuthUrl(redirectTo = AUTH_REDIRECT_URL) {
      const d = throwIf(await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
      }));
      if (!d?.url) throw new Error('google_oauth_url_missing');
      return d.url;
    },
    async verifyOtp(email, token) {
      const d = throwIf(await client.auth.verifyOtp({ email, token, type: 'email' }));
      const u = d && d.user;
      if (!u) throw new Error('invalid token');
      return { userId: u.id, email: u.email || email };
    },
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
      const r = await client.from('profiles').select('id,name').eq('id', userId).maybeSingle();
      const p = throwIf(r);
      return p ? { id: p.id, name: p.name || '' } : null;
    },
    async updateName(userId, name) {
      throwIf(await client.from('profiles').update({ name }).eq('id', userId));
    },

    /** حالة رفقتي كاملة: المجموعة والأعضاء والاقتراحات والأصوات والرسائل. group=null إن لم أكن في رفقة */
    async fetchGroupState() {
      const g = throwIf(await client.from('groups').select('id,name,invite_code,owner_id,created_at').maybeSingle());
      if (!g) return null;
      const [mem, prof, sug, msg] = await Promise.all([
        client.from('group_members').select('user_id,role,joined_at').eq('group_id', g.id),
        client.from('profiles').select('id,name'),
        client
          .from('suggestions')
          .select('id,proposer_id,title,weight,section,days,task_ref,status,created_at,resolved_at')
          .eq('group_id', g.id)
          .order('created_at', { ascending: false })
          .limit(100),
        client
          .from('messages')
          .select('id,sender_id,to_user,body,created_at')
          .eq('group_id', g.id)
          .order('created_at', { ascending: false })
          .limit(60),
      ]);
      const names = Object.fromEntries((throwIf(prof) || []).map((p) => [p.id, p.name || '']));
      const sugRows = throwIf(sug) || [];
      let votes = [];
      if (sugRows.length) {
        const v = await client
          .from('suggestion_votes')
          .select('suggestion_id,user_id,yes')
          .in('suggestion_id', sugRows.map((x) => x.id));
        votes = (throwIf(v) || []).map((x) => ({ suggestionId: x.suggestion_id, userId: x.user_id, yes: x.yes }));
      }
      return {
        group: { id: g.id, name: g.name, inviteCode: g.invite_code, ownerId: g.owner_id, createdAt: g.created_at },
        members: (throwIf(mem) || []).map((m) => ({ id: m.user_id, name: names[m.user_id] || '', role: m.role, joinedAt: m.joined_at })),
        suggestions: sugRows.map((x) => ({
          id: x.id,
          proposerId: x.proposer_id,
          title: x.title,
          weight: x.weight,
          section: x.section,
          days: x.days,
          taskRef: x.task_ref || null,
          status: x.status,
          createdAt: x.created_at,
          resolvedAt: x.resolved_at || null,
        })),
        votes,
        messages: (throwIf(msg) || []).map((x) => ({
          id: x.id,
          senderId: x.sender_id,
          toUser: x.to_user || null,
          body: x.body,
          createdAt: x.created_at,
        })),
      };
    },

    async createGroup(name) {
      throwIf(await client.rpc('create_group', { p_name: name }));
    },
    async joinGroup(code) {
      throwIf(await client.rpc('join_group', { p_code: code }));
    },
    async leaveGroup() {
      throwIf(await client.rpc('leave_group'));
    },
    async deleteGroup() {
      throwIf(await client.rpc('delete_group'));
    },
    async renameGroup(name) {
      throwIf(await client.rpc('rename_group', { p_name: name }));
    },
    async regenInvite() {
      throwIf(await client.rpc('regen_invite'));
    },
    async removeMember(userId) {
      throwIf(await client.rpc('remove_member', { p_user: userId }));
    },
    async setDeputy(userId) {
      throwIf(await client.rpc('set_deputy', { p_user: userId }));
    },
    async propose({ title, weight, section, days, taskRef }) {
      throwIf(
        await client.rpc('propose_suggestion', {
          p_title: title,
          p_weight: weight,
          p_section: section,
          p_days: days,
          p_task_ref: taskRef || null,
        })
      );
    },
    async vote(id, yes) {
      throwIf(await client.rpc('vote_suggestion', { p_id: id, p_yes: yes }));
    },
    async decide(id, approve) {
      throwIf(await client.rpc('decide_suggestion', { p_id: id, p_approve: approve }));
    },
    async withdraw(id) {
      throwIf(await client.rpc('withdraw_suggestion', { p_id: id }));
    },
    async sendMessage(toUser, body) {
      throwIf(await client.rpc('send_message', { p_to: toUser || null, p_body: body }));
    },
    async deleteMessage(id) {
      throwIf(await client.rpc('delete_message', { p_id: id }));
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
    /** نسب عدة مستخدمين دفعة واحدة. الخادم يقطع عند ١٠٠٠ صف فنجلب على صفحات */
    async fetchScoresFor(userIds, fromDay) {
      const out = [];
      const PAGE = 1000;
      for (let from = 0; from < 20000; from += PAGE) {
        const r = await client
          .from('daily_scores')
          .select('user_id,day,done,total,updated_at')
          .in('user_id', userIds)
          .gte('day', fromDay)
          .order('user_id', { ascending: true })
          .order('day', { ascending: true })
          .range(from, from + PAGE - 1);
        const rows = throwIf(r) || [];
        for (const x of rows) out.push({ userId: x.user_id, day: x.day, done: x.done, total: x.total, updatedAt: x.updated_at });
        if (rows.length < PAGE) break;
      }
      return out;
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
