// خادم وهمي في الذاكرة لتجربة الشاشات بلا Supabase (EXPO_PUBLIC_CLOUD_DEMO=1).
// فيه رفقتان تجريبيتان: DEMO2345 «رفقة الفجر» (تنضم إليها عضوًا)، وDEMO2346 «رفقة الليل» (تنضم نائبًا لتجرّب أدوات الإدارة).
// رمز التحقق دائمًا 123456.
import { CloudError } from './errors.js';
import { MAX_MEMBERS } from '../lib/groups.js';

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function fakeScores(seed = 0) {
  const rows = [];
  const now = new Date();
  for (let i = 0; i < 60; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const total = 67;
    const base = [0.9, 0.8, 0.0, 0.7, 0.95, 0.6, 0.85][(i + seed) % 7];
    const pct = i === 0 ? [0.45, 0.2, 0.7, 0.0, 0.9][seed % 5] : seed % 4 === 3 ? base * 0.4 : base;
    rows.push({ day: key(d), done: Math.round(total * pct), total, updatedAt: new Date().toISOString() });
  }
  return rows.reverse();
}

export function createDemoApi() {
  const names = {};
  const scores = {};
  const backups = {};
  const profiles = {};
  const G = { groups: {}, members: {}, suggestions: [], votes: [], messages: [] };
  let session = null;
  let seq = 0;
  const nid = (p) => `${p}${++seq}`;
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => f(session));
  const need = () => {
    if (!session) throw new CloudError('not_authenticated');
    return session.userId;
  };
  const delay = (v) => new Promise((r) => setTimeout(() => r(v), 150));
  const myMember = () => G.members[need()] || null;
  const myGroupId = () => (myMember() || {}).groupId || null;
  const err = (c) => {
    throw new CloudError(c);
  };
  const membersOf = (gid) => Object.entries(G.members).filter(([, m]) => m.groupId === gid).map(([id]) => id);
  const isLeaderMe = () => ['owner', 'deputy'].includes((myMember() || {}).role);

  function resolve(sid) {
    const s = G.suggestions.find((x) => x.id === sid);
    if (!s || s.status !== 'open') return;
    const ids = new Set(membersOf(s.groupId));
    const vs = G.votes.filter((v) => v.suggestionId === sid && ids.has(v.userId));
    const y = vs.filter((v) => v.yes).length;
    const r = vs.length - y;
    if (ids.size > 0 && y === ids.size) Object.assign(s, { status: 'approved', resolvedAt: new Date().toISOString() });
    else if (r > 0) Object.assign(s, { status: 'rejected', resolvedAt: new Date().toISOString() });
  }
  function removeMemberRow(uid) {
    const m = G.members[uid];
    if (!m) return;
    const gid = m.groupId;
    const open = G.suggestions.filter((s) => s.groupId === gid && s.status === 'open');
    G.votes = G.votes.filter((v) => !(v.userId === uid && open.some((s) => s.id === v.suggestionId)));
    G.suggestions = G.suggestions.filter((s) => !(s.groupId === gid && s.proposerId === uid && s.status === 'open'));
    delete G.members[uid];
    G.suggestions.filter((s) => s.groupId === gid && s.status === 'open').forEach((s) => resolve(s.id));
  }

  // ───── بيانات تجريبية ─────
  const BOT_NAMES = ['أبو أحمد', 'سلمان', 'خالد', 'يوسف', 'عمر', 'فهد', 'ماجد', 'بدر', 'تركي', 'نايف', 'عادل', 'صالح'];
  const makeGroup = (gid, name, code, botIds, label) => {
    G.groups[gid] = { id: gid, name, inviteCode: code, ownerId: botIds[0], createdAt: ago(60 * 24 * 40) };
    botIds.forEach((id, i) => {
      G.members[id] = { groupId: gid, role: i === 0 ? 'owner' : i === 1 && label === 'fajr' ? 'deputy' : 'member', joinedAt: ago(60 * 24 * (30 - i)) };
    });
  };
  const bots = BOT_NAMES.map((n, i) => {
    const id = 'bot' + (i + 1);
    names[id] = n;
    profiles[id] = { id, name: n };
    scores[id] = fakeScores(i);
    return id;
  });
  makeGroup('g-fajr', 'رفقة الفجر', 'DEMO2345', bots, 'fajr');
  const night = ['nbot1', 'nbot2', 'nbot3', 'nbot4'];
  ['مشعل', 'إبراهيم', 'حمد', 'زياد'].forEach((n, i) => {
    names[night[i]] = n;
    profiles[night[i]] = { id: night[i], name: n };
    scores[night[i]] = fakeScores(i + 2);
  });
  makeGroup('g-night', 'رفقة الليل', 'DEMO2346', night, 'night');

  const addSug = (o) => G.suggestions.push({ id: nid('sg'), groupId: 'g-fajr', createdAt: ago(60 * 5), resolvedAt: null, taskRef: null, ...o });
  addSug({ id: 'sg-old', proposerId: 'bot2', title: 'الورد (ربعين)', weight: 4, section: 'qiyam', days: [0, 1, 2, 3, 4, 5, 6], taskRef: 'qiyam_wird', status: 'approved', createdAt: ago(60 * 24 * 6), resolvedAt: ago(60 * 24 * 5) });
  addSug({ id: 'sg-duha', proposerId: 'bot1', title: 'الضحى ٤ ركعات', weight: 2, section: 'fajr', days: [0, 1, 2, 3, 4, 5, 6], taskRef: 'fajr_duha', status: 'open' });
  addSug({ id: 'sg-rahim', proposerId: 'bot3', title: 'صلة رحم أسبوعية', weight: 3, section: 'adhkar', days: [5], status: 'open', createdAt: ago(60 * 2) });
  ['bot1', 'bot3', 'bot4', 'bot5', 'bot6'].forEach((u) => G.votes.push({ suggestionId: 'sg-duha', userId: u, yes: true }));
  G.votes.push({ suggestionId: 'sg-duha', userId: 'bot7', yes: false });
  ['bot3', 'bot5', 'bot8'].forEach((u) => G.votes.push({ suggestionId: 'sg-rahim', userId: u, yes: true }));
  G.messages.push(
    { id: 'm1', groupId: 'g-fajr', senderId: 'bot1', toUser: null, body: 'جزاكم الله خيرًا على ثباتكم. قليلٌ دائم خير من كثير منقطع.', createdAt: ago(60 * 20) },
    { id: 'm2', groupId: 'g-fajr', senderId: 'bot2', toUser: null, body: 'أسبوع جديد وهمّة جديدة. ابدؤوه بالصلاة على وقتها وأذكار الصباح.', createdAt: ago(60 * 3) }
  );

  return {
    async getSession() {
      return delay(session);
    },
    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async sendOtp(email) {
      if (!/^\S+@\S+\.\S+$/.test(email)) err('invalid_email');
      await delay();
    },
    async verifyOtp(email, token) {
      if (token !== '123456') err('invalid_code');
      const userId = 'u-' + email.toLowerCase();
      if (!profiles[userId]) {
        profiles[userId] = { id: userId, name: '' };
        scores[userId] = [];
      }
      session = { userId, email };
      emit();
      return delay(session);
    },
    async signOut() {
      session = null;
      emit();
    },
    async fetchProfile(userId) {
      return delay(profiles[userId] ? { ...profiles[userId] } : null);
    },
    async updateName(userId, name) {
      if (profiles[userId]) profiles[userId].name = name;
      names[userId] = name;
      await delay();
    },

    async fetchGroupState() {
      const me = need();
      const gid = myGroupId();
      if (!gid) return delay(null);
      names[me] = (profiles[me] && profiles[me].name) || names[me] || '';
      const ids = membersOf(gid);
      const sugs = G.suggestions.filter((s) => s.groupId === gid).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return delay(
        JSON.parse(
          JSON.stringify({
            group: G.groups[gid],
            members: ids.map((id) => ({ id, name: names[id] || '', role: G.members[id].role, joinedAt: G.members[id].joinedAt })),
            suggestions: sugs,
            votes: G.votes.filter((v) => sugs.some((s) => s.id === v.suggestionId)),
            messages: G.messages
              .filter((m) => m.groupId === gid && (m.toUser == null || m.toUser === me || m.senderId === me))
              .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
          })
        )
      );
    },
    async createGroup(name) {
      const me = need();
      if (G.members[me]) err('already_in_group');
      const n = String(name || '').trim();
      if (!n || n.length > 40) err('invalid_input');
      const gid = nid('g');
      const code = ('GRP' + Math.random().toString(36).slice(2, 7)).toUpperCase();
      G.groups[gid] = { id: gid, name: n, inviteCode: code, ownerId: me, createdAt: new Date().toISOString() };
      G.members[me] = { groupId: gid, role: 'owner', joinedAt: new Date().toISOString() };
      await delay();
    },
    async joinGroup(code) {
      const me = need();
      if (G.members[me]) err('already_in_group');
      const c = String(code).trim().toUpperCase();
      const g = Object.values(G.groups).find((x) => x.inviteCode === c);
      if (!g) err('code_not_found');
      if (membersOf(g.id).length >= MAX_MEMBERS) err('group_full');
      // تجريبي: رمز رفقة الليل يجعلك نائبًا لتجرّب أدوات الإدارة
      const role = g.id === 'g-night' ? 'deputy' : 'member';
      G.members[me] = { groupId: g.id, role, joinedAt: new Date().toISOString() };
      G.suggestions.filter((s) => s.groupId === g.id && s.status === 'open').forEach((s) => resolve(s.id));
      await delay();
    },
    async leaveGroup() {
      const m = myMember();
      if (!m) return;
      if (m.role === 'owner') err('owner_cannot_leave');
      removeMemberRow(need());
      await delay();
    },
    async deleteGroup() {
      const m = myMember();
      if (!m || m.role !== 'owner') err('not_allowed');
      const gid = m.groupId;
      membersOf(gid).forEach((id) => delete G.members[id]);
      delete G.groups[gid];
      G.suggestions = G.suggestions.filter((s) => s.groupId !== gid);
      G.messages = G.messages.filter((x) => x.groupId !== gid);
      await delay();
    },
    async renameGroup(name) {
      const m = myMember();
      if (!m || m.role !== 'owner') err('not_allowed');
      const n = String(name || '').trim();
      if (!n || n.length > 40) err('invalid_input');
      G.groups[m.groupId].name = n;
      await delay();
    },
    async regenInvite() {
      const m = myMember();
      if (!m || m.role !== 'owner') err('not_allowed');
      G.groups[m.groupId].inviteCode = ('GRP' + Math.random().toString(36).slice(2, 7)).toUpperCase();
      await delay();
    },
    async removeMember(userId) {
      const m = myMember();
      if (!m || m.role !== 'owner') err('not_allowed');
      if (userId === need()) err('owner_cannot_leave');
      if (!G.members[userId] || G.members[userId].groupId !== m.groupId) err('not_a_member');
      removeMemberRow(userId);
      await delay();
    },
    async setDeputy(userId) {
      const m = myMember();
      if (!m || m.role !== 'owner') err('not_allowed');
      for (const id of membersOf(m.groupId)) if (G.members[id].role === 'deputy') G.members[id].role = 'member';
      if (userId) {
        if (!G.members[userId] || G.members[userId].groupId !== m.groupId || G.members[userId].role !== 'member') err('not_a_member');
        G.members[userId].role = 'deputy';
      }
      await delay();
    },
    async propose({ title, weight, section, days, taskRef }) {
      const me = need();
      const gid = myGroupId();
      if (!gid) err('not_in_group');
      const t = String(title || '').trim();
      if (!t || t.length > 80 || !(weight >= 1 && weight <= 5) || !days || !days.length) err('invalid_input');
      const mine = G.suggestions.filter((s) => s.groupId === gid && s.proposerId === me && s.status === 'open');
      if (mine.length >= 3) err('too_many_open');
      const dup = G.suggestions.some(
        (s) => s.groupId === gid && s.status !== 'rejected' && ((taskRef && s.taskRef === taskRef) || s.title.trim().toLowerCase() === t.toLowerCase())
      );
      if (dup) err('already_suggested');
      const id = nid('sg');
      G.suggestions.push({ id, groupId: gid, proposerId: me, title: t, weight, section, days, taskRef: taskRef || null, status: 'open', createdAt: new Date().toISOString(), resolvedAt: null });
      G.votes.push({ suggestionId: id, userId: me, yes: true });
      resolve(id);
      await delay();
    },
    async vote(id, yes) {
      const me = need();
      const s = G.suggestions.find((x) => x.id === id && x.groupId === myGroupId());
      if (!s) err('not_allowed');
      if (s.status !== 'open') err('suggestion_closed');
      G.votes = G.votes.filter((v) => !(v.suggestionId === id && v.userId === me));
      G.votes.push({ suggestionId: id, userId: me, yes: !!yes });
      resolve(id);
      await delay();
    },
    async decide(id, approve) {
      if (!isLeaderMe()) err('not_allowed');
      const s = G.suggestions.find((x) => x.id === id && x.groupId === myGroupId());
      if (!s) err('not_allowed');
      if (s.status !== 'open') err('suggestion_closed');
      if (approve) {
        const ids = membersOf(s.groupId);
        const yes = G.votes.filter((v) => v.suggestionId === id && v.yes && ids.includes(v.userId)).length;
        if (yes !== ids.length) err('not_unanimous');
        Object.assign(s, { status: 'approved', resolvedAt: new Date().toISOString() });
      } else Object.assign(s, { status: 'rejected', resolvedAt: new Date().toISOString() });
      await delay();
    },
    async withdraw(id) {
      const me = need();
      const s = G.suggestions.find((x) => x.id === id && x.groupId === myGroupId());
      if (!s) err('not_allowed');
      if (s.status !== 'open') err('suggestion_closed');
      if (s.proposerId !== me && myMember().role !== 'owner') err('not_allowed');
      G.suggestions = G.suggestions.filter((x) => x.id !== id);
      G.votes = G.votes.filter((v) => v.suggestionId !== id);
      await delay();
    },
    async sendMessage(toUser, body) {
      const me = need();
      if (!isLeaderMe()) err('not_allowed');
      const b = String(body || '').trim();
      if (!b || b.length > 300) err('invalid_input');
      const gid = myGroupId();
      if (toUser && !(G.members[toUser] && G.members[toUser].groupId === gid)) err('not_a_member');
      G.messages.push({ id: nid('m'), groupId: gid, senderId: me, toUser: toUser || null, body: b, createdAt: new Date().toISOString() });
      await delay();
    },
    async deleteMessage(id) {
      const me = need();
      const m = G.messages.find((x) => x.id === id && x.groupId === myGroupId());
      if (m && (m.senderId === me || myMember().role === 'owner')) G.messages = G.messages.filter((x) => x.id !== id);
      await delay();
    },

    async pushBackup(userId, data) {
      backups[userId] = { data, updatedAt: new Date().toISOString() };
      await delay();
    },
    async pullBackup(userId) {
      return delay(backups[userId] || null);
    },
    async pushDailyScores(userId, rows) {
      const list = (scores[userId] = scores[userId] || []);
      for (const r of rows) {
        const i = list.findIndex((x) => x.day === r.day);
        const row = { ...r, updatedAt: new Date().toISOString() };
        if (i >= 0) list[i] = row;
        else list.push(row);
      }
      await delay();
    },
    async fetchScoresFor(userIds, fromDay) {
      const out = [];
      for (const id of userIds) for (const r of scores[id] || []) if (r.day >= fromDay) out.push({ userId: id, ...r });
      return delay(out);
    },
  };
}
