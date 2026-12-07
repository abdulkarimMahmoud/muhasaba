// خادم وهمي في الذاكرة لتجربة الشاشات بلا Supabase (EXPO_PUBLIC_CLOUD_DEMO=1).
// يوجد فيه رفيق افتراضي «أبو أحمد» برمز DEMO2345. رمز التحقق دائمًا 123456.
import { CloudError } from './errors.js';

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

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
  const BOT = { id: 'bot', name: 'أبو أحمد', inviteCode: 'DEMO2345', companionId: null, pairedAt: null };
  const profiles = { bot: BOT };
  const scores = { bot: fakeScores() };
  const backups = {};
  let session = null;
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => f(session));
  const need = () => {
    if (!session) throw new CloudError('not_authenticated');
    return session.userId;
  };
  const delay = (v) => new Promise((r) => setTimeout(() => r(v), 150));

  return {
    async getSession() {
      return delay(session);
    },
    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async sendOtp(email) {
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new CloudError('invalid_email');
      await delay();
    },
    async verifyOtp(email, token) {
      if (token !== '123456') throw new CloudError('invalid_code');
      const userId = 'u-' + email.toLowerCase();
      if (!profiles[userId]) {
        profiles[userId] = { id: userId, name: '', inviteCode: 'ME' + Math.random().toString(36).slice(2, 8).toUpperCase(), companionId: null, pairedAt: null };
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
    async fetchCompanion(id) {
      const p = profiles[id];
      return delay(p ? { id: p.id, name: p.name, pairedAt: p.pairedAt } : null);
    },
    async updateName(userId, name) {
      if (profiles[userId]) profiles[userId].name = name;
      await delay();
    },
    async pairWithCode(code) {
      const me = profiles[need()];
      const c = String(code).trim().toUpperCase();
      const other = Object.values(profiles).find((p) => p.inviteCode === c);
      if (!other) throw new CloudError('code_not_found');
      if (other.id === me.id) throw new CloudError('own_code');
      if (me.companionId) throw new CloudError('already_paired');
      if (other.companionId) throw new CloudError('companion_taken');
      const at = new Date().toISOString();
      me.companionId = other.id;
      other.companionId = me.id;
      me.pairedAt = other.pairedAt = at;
      return delay({ id: other.id, name: other.name });
    },
    async unpair() {
      const me = profiles[need()];
      const other = me.companionId && profiles[me.companionId];
      me.companionId = null;
      me.pairedAt = null;
      if (other) {
        other.companionId = null;
        other.pairedAt = null;
      }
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
    async fetchScores(userId, fromDay) {
      return delay((scores[userId] || []).filter((x) => x.day >= fromDay));
    },
  };
}
