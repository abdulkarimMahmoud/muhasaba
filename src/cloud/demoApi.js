// خادم وهمي في الذاكرة لتجربة الشاشات بلا Supabase (EXPO_PUBLIC_CLOUD_DEMO=1).
import { CloudError } from './errors.js';

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const CHEERS = ['أحسنت!', 'واصل التقدم', 'معًا نكمل'];

function fakeScores() {
  const rows = [];
  const now = new Date();
  for (let i = 0; i < 60; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const total = 67;
    const pct = i === 0 ? 0.45 : [0.9, 0.8, 0.0, 0.7, 0.95, 0.6, 0.85][i % 7];
    rows.push({ day: key(d), done: Math.round(total * pct), total, updatedAt: new Date().toISOString() });
  }
  return rows.reverse();
}

export function createDemoApi() {
  const BOT = { id: 'bot', name: 'أبو أحمد', inviteCode: 'DEMO2345', companionId: null, pairedAt: null, groupId: 'group-demo' };
  const profiles = { bot: BOT };
  const scores = { bot: fakeScores() };
  const backups = {};
  const groups = { 'group-demo': { id: 'group-demo', name: 'رفاق الخير', inviteCode: 'DEMO2345', members: ['bot'], practices: [] } };
  const membership = { bot: 'group-demo' };
  const cheers = [];
  let session = null;
  let seq = 1;
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => f(session));
  const need = () => {
    if (!session) throw new CloudError('not_authenticated');
    return session.userId;
  };
  const delay = (v) => new Promise((r) => setTimeout(() => r(v), 30));

  return {
    async getSession() { return delay(session); },
    onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    async sendOtp(email) { if (!/^\S+@\S+\.\S+$/.test(email)) throw new CloudError('invalid_email'); await delay(); },
    async verifyOtp(email, token) {
      if (token !== '123456') throw new CloudError('invalid_code');
      const userId = 'u-' + email.toLowerCase();
      if (!profiles[userId]) {
        profiles[userId] = { id: userId, name: '', inviteCode: 'ME' + Math.random().toString(36).slice(2, 8).toUpperCase(), companionId: null, pairedAt: null, groupId: null };
        scores[userId] = [];
      }
      session = { userId, email };
      emit();
      return delay(session);
    },
    async signOut() { session = null; emit(); },
    async fetchProfile(userId) { const p = profiles[userId]; return delay(p ? { ...p, groupId: membership[userId] || null } : null); },
    async fetchCompanion(id) { const p = profiles[id]; return delay(p ? { id: p.id, name: p.name, pairedAt: p.pairedAt } : null); },
    async updateName(userId, name) { if (profiles[userId]) profiles[userId].name = name; await delay(); },
    async pairWithCode(code) {
      const me = profiles[need()];
      const c = String(code).trim().toUpperCase();
      const other = Object.values(profiles).find((p) => p.inviteCode === c);
      if (!other) throw new CloudError('code_not_found');
      if (other.id === me.id) throw new CloudError('own_code');
      if (me.companionId) throw new CloudError('already_paired');
      if (other.companionId) throw new CloudError('companion_taken');
      const at = new Date().toISOString();
      me.companionId = other.id; other.companionId = me.id; me.pairedAt = other.pairedAt = at;
      return delay({ id: other.id, name: other.name });
    },
    async unpair() { const me = profiles[need()]; const other = me.companionId && profiles[me.companionId]; me.companionId = null; me.pairedAt = null; if (other) { other.companionId = null; other.pairedAt = null; } await delay(); },
    async pushBackup(userId, data) { backups[userId] = { data, updatedAt: new Date().toISOString() }; await delay(); },
    async pullBackup(userId) { return delay(backups[userId] || null); },
    async pushDailyScores(userId, rows) {
      const list = (scores[userId] = scores[userId] || []);
      for (const r of rows) { const i = list.findIndex((x) => x.day === r.day); const row = { ...r, updatedAt: new Date().toISOString() }; if (i >= 0) list[i] = row; else list.push(row); }
      await delay();
    },
    async fetchScores(userId, fromDay) { return delay((scores[userId] || []).filter((x) => x.day >= fromDay)); },
    async createGroup(name) {
      const id = `group-${seq++}`; const userId = need();
      if (membership[userId]) throw new CloudError('already_in_group');
      groups[id] = { id, name: name || 'رفاق الخير', inviteCode: `GRP${String(seq).padStart(5, '0')}`, members: [userId], practices: [] };
      membership[userId] = id;
      return delay(groups[id]);
    },
    async joinGroupByCode(code) {
      const userId = need();
      if (membership[userId]) throw new CloudError('already_in_group');
      const group = Object.values(groups).find((g) => g.inviteCode === String(code).trim().toUpperCase());
      if (!group) throw new CloudError('code_not_found');
      group.members.push(userId); membership[userId] = group.id;
      return delay(group);
    },
    async leaveGroup() {
      const userId = need(); const gid = membership[userId]; const group = groups[gid];
      if (group) { group.members = group.members.filter((id) => id !== userId); if (!group.members.length) delete groups[gid]; }
      delete membership[userId]; await delay();
    },
    async fetchGroup(groupId, userId) {
      const g = groups[groupId]; if (!g) return delay(null);
      return delay({ id: g.id, name: g.name, inviteCode: g.inviteCode,
        members: g.members.map((id) => ({ id, name: profiles[id]?.name || '', joinedAt: '' })),
        practices: g.practices.map((p) => ({ ...p, yes: Object.values(p.votes).filter(Boolean).length, no: Object.values(p.votes).filter((x) => x === false).length, myVote: p.votes[userId] })) });
    },
    async fetchGroupScores(userIds, fromDay) {
      return delay(userIds.flatMap((userId) => (scores[userId] || []).filter((x) => x.day >= fromDay).map((x) => ({ ...x, userId }))));
    },
    async sendGroupCheer(groupId, toUserId, message) {
      const userId = need(); const g = groups[groupId];
      if (!g || !g.members.includes(userId) || !g.members.includes(toUserId)) throw new CloudError('not_group_member');
      if (!CHEERS.includes(message)) throw new CloudError('invalid_cheer');
      cheers.unshift({ id: `cheer-${seq++}`, group_id: groupId, from_user: userId, to_user: toUserId, message, created_at: new Date().toISOString() }); await delay();
    },
    async fetchGroupCheers(groupId) { return delay(cheers.filter((c) => c.group_id === groupId).slice(0, 15)); },
    async createPracticeProposal(groupId, title) {
      const userId = need(); const g = groups[groupId];
      if (!g || !g.members.includes(userId)) throw new CloudError('not_group_member');
      const p = { id: `practice-${seq++}`, title: String(title).trim(), status: 'pending', proposedBy: userId, createdAt: new Date().toISOString(), votes: { [userId]: true } };
      if (Object.keys(p.votes).length === g.members.length) p.status = 'approved';
      g.practices.unshift(p); await delay();
    },
    async votePractice(practiceId, approved) {
      const userId = need(); const gid = membership[userId]; const g = groups[gid];
      const p = g?.practices.find((x) => x.id === practiceId);
      if (!p || p.status !== 'pending') throw new CloudError('proposal_closed');
      p.votes[userId] = !!approved;
      if (Object.values(p.votes).some((v) => v === false)) p.status = 'rejected';
      else if (g.members.every((id) => p.votes[id] === true)) p.status = 'approved';
      await delay();
    },
  };
}
