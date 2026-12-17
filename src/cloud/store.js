// حالة الحساب والرفقة (في الذاكرة). بيانات المستخدم نفسها تبقى في store.js المحلي أولًا.
import { create } from 'zustand';
import { AppState, Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../store';
import { CLOUD_MODE } from './config';
import { createDemoApi } from './demoApi';
import { arabicError } from './errors';
import { buildDailyRows, summarizeCompanion, planSignIn, hashString } from './sync';
import { todayKey, addDays } from '../lib/dates';

const MEMBER_SCORE_DAYS = 42; // ستة أسابيع تكفي لشاشات الرفقة

let api = null;
function getApi() {
  if (api || CLOUD_MODE === 'off') return api;
  if (CLOUD_MODE === 'demo') api = createDemoApi();
  else {
    // eslint-disable-next-line global-require
    api = require('./api').getRealApi();
  }
  return api;
}

const AUTOSYNC_MS = 3000;

let lastHash = null; // بصمة آخر بيانات رُفعت
let timer = null;
let started = false;
let lastPushAt = null;
let pendingInviteCode = null;
const META_KEY = 'muhasaba-cloud-meta-v1';
async function loadMeta() {
  try { const raw = await AsyncStorage.getItem(META_KEY); if (raw) lastPushAt = JSON.parse(raw).lastPushAt || null; } catch { /* تجاهل */ }
}
function saveLastPushAt(iso) {
  lastPushAt = iso;
  AsyncStorage.setItem(META_KEY, JSON.stringify({ lastPushAt: iso })).catch(() => {});
}
function isAuthLink(url) {
  try { return !!require('./api').parseAuthUrl(url); } catch { return false; }
}

export const useCloud = create((set, get) => ({
  mode: CLOUD_MODE,
  status: CLOUD_MODE === 'off' ? 'off' : 'loading', // off | loading | signedOut | signedIn
  session: null, // { userId, email }
  profile: null, // { id, name }
  group: null, // { id, name, inviteCode, ownerId, createdAt } أو null إن لم أكن في رفقة
  members: [], // [{ id, name, role, joinedAt }]
  suggestions: [],
  votes: [],
  messages: [],
  summaries: {}, // { [userId]: ملخص النسب }
  activated: [], // عناوين عبادات فُعّلت للتو من اقتراحات معتمدة (تُعرض مرة)
  pendingChoice: null, // { updatedAt } عند وجود بيانات عند الطرفين
  codeSentTo: null, // البريد الذي أُرسل إليه الرمز
  busy: false,
  error: null,
  lastSyncAt: null,
  refreshedAt: null,

  clearError: () => set({ error: null }),

  async run(fn) {
    set({ busy: true, error: null });
    try {
      return await fn();
    } catch (e) {
      set({ error: arabicError(e) });
      return undefined;
    } finally {
      set({ busy: false });
    }
  },

  /** يُستدعى مرة عند فتح التطبيق بعد تحميل التخزين المحلي */
  async init() {
    const a = getApi();
    if (!a || started) return;
    started = true;
    a.onAuthChange((s) => {
      if (!s && get().status === 'signedIn') get().reset();
    });
    const handleUrl = (url) => {
      if (!url) return;
      const code = require('./api').parseInviteUrl(String(url));
      if (code) {
        if (get().status === 'signedIn') get().joinGroup(code);
        else pendingInviteCode = code;
        return;
      }
      if (get().status !== 'signedIn' && isAuthLink(url)) get().signInWithLink(String(url));
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    try { Linking.addEventListener('url', (e) => handleUrl(e && e.url)); } catch { /* غير مدعوم */ }
    AppState.addEventListener('change', (st) => {
      const client = a.client;
      if (client && client.auth) {
        if (st === 'active') client.auth.startAutoRefresh();
        else client.auth.stopAutoRefresh();
      }
      if (st === 'active' && get().status === 'signedIn') get().refreshGroup();
    });
    useStore.subscribe(() => get().scheduleSync());
    await loadMeta();
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') handleUrl(window.location.href);
      const s = await a.getSession();
      if (s) await get().afterSignIn(s, { auto: true });
      else set({ status: 'signedOut' });
    } catch {
      set({ status: 'signedOut' });
    }
  },

  reset() {
    clearTimeout(timer);
    lastHash = null;
    set({
      status: 'signedOut',
      session: null,
      profile: null,
      group: null,
      members: [],
      suggestions: [],
      votes: [],
      messages: [],
      summaries: {},
      activated: [],
      pendingChoice: null,
      codeSentTo: null,
    });
  },

  async requestCode(email) {
    const e = String(email || '').trim().toLowerCase();
    const ok = await get().run(async () => {
      if (!/^\S+@\S+\.\S+$/.test(e)) throw Object.assign(new Error('invalid_email'), { __code: 'invalid_email' });
      try {
        await getApi().sendOtp(e);
      } finally {
        set({ codeSentTo: e });
      }
      return true;
    });
    return !!ok;
  },

  async confirmCode(code) {
    const email = get().codeSentTo;
    if (!email) return false;
    const ok = await get().run(async () => {
      const s = await getApi().verifyOtp(email, String(code || '').replace(/\D/g, ''));
      await get().afterSignIn(s);
      return true;
    });
    return !!ok;
  },

  backToEmail: () => set({ codeSentTo: null, error: null }),

  async signInWithLink(url) {
    const ok = await get().run(async () => {
      const s = await getApi().redeemAuthUrl(String(url || '').trim());
      await get().afterSignIn(s);
      return true;
    });
    return !!ok;
  },

  async signInWithGoogle() {
    const ok = await get().run(async () => {
      const redirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'muhasaba://login';
      const url = await getApi().googleOAuthUrl(redirectTo);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.assign(url);
        return true;
      }
      const result = await WebBrowser.openAuthSessionAsync(url, 'muhasaba://login');
      if (result.type !== 'success' || !result.url) return false;
      const s = await getApi().redeemAuthUrl(result.url);
      await get().afterSignIn(s);
      return true;
    });
    return !!ok;
  },

  async afterSignIn(session, { auto = false } = {}) {
    const a = getApi();
    const local = useStore.getState();
    let profile = await a.fetchProfile(session.userId);
    if (!profile) throw new Error('unknown');
    if (!profile.name && local.profile.name) {
      await a.updateName(session.userId, local.profile.name);
      profile = { ...profile, name: local.profile.name };
    }
    set({ session, profile, status: 'signedIn', codeSentTo: null });

    const backup = await a.pullBackup(session.userId);
    const plan = planSignIn(local, backup);
    if (plan === 'restore') {
      const r = useStore.getState().importData(JSON.stringify(backup.data));
      if (r.ok) lastHash = hashString(useStore.getState().exportData());
    } else if (plan === 'upload') {
      await get().syncNow({ silent: true });
    } else if (plan === 'ask') {
      if (auto) {
        const cloudChangedSinceMyPush = backup.updatedAt && (!lastPushAt || backup.updatedAt > lastPushAt);
        if (cloudChangedSinceMyPush && lastPushAt) {
          const r = useStore.getState().importData(JSON.stringify(backup.data));
          if (r.ok) lastHash = hashString(useStore.getState().exportData());
        } else {
          lastHash = null;
          await get().syncNow({ silent: true });
        }
      } else set({ pendingChoice: { updatedAt: backup.updatedAt, data: backup.data } });
    }
    if (pendingInviteCode) {
      const inviteCode = pendingInviteCode;
      pendingInviteCode = null;
      try {
        await a.pushDailyScores(session.userId, dailyRows());
        await a.joinGroup(inviteCode);
      } catch (e) { set({ error: arabicError(e) }); }
    }
    if (!get().pendingChoice) await get().refreshGroup();
  },

  /** عند وجود بيانات محلية وسحابية معًا */
  async resolveChoice(choice) {
    const pending = get().pendingChoice;
    if (!pending) return;
    await get().run(async () => {
      if (choice === 'restore') {
        const r = useStore.getState().importData(JSON.stringify(pending.data));
        if (!r.ok) throw new Error('unknown');
        lastHash = hashString(useStore.getState().exportData());
        await getApi().pushDailyScores(get().session.userId, dailyRows());
      } else {
        lastHash = null;
        await get().syncNow({ silent: true });
      }
      set({ pendingChoice: null });
      await get().refreshGroup();
    });
  },

  scheduleSync() {
    if (get().status !== 'signedIn' || get().pendingChoice) return;
    clearTimeout(timer);
    timer = setTimeout(() => get().syncNow({ auto: true }), AUTOSYNC_MS);
  },

  async syncNow({ silent, auto } = {}) {
    const { status, session, profile, pendingChoice } = get();
    const local = useStore.getState();
    if (status !== 'signedIn' || pendingChoice || !local.onboarded) return;
    const body = async () => {
      const a = getApi();
      const text = local.exportData();
      const hash = hashString(text);
      if (auto && hash === lastHash) return;
      if (local.profile.name && profile && local.profile.name !== profile.name) {
        await a.updateName(session.userId, local.profile.name);
        set({ profile: { ...get().profile, name: local.profile.name } });
      }
      await a.pushBackup(session.userId, JSON.parse(text));
      await a.pushDailyScores(session.userId, dailyRows());
      saveLastPushAt(new Date().toISOString());
      lastHash = hash;
      set({ lastSyncAt: new Date().toISOString() });
      if (!auto) await get().refreshGroup();
    };
    if (auto) {
      try {
        await body(); // الصامتة لا تُظهر أخطاء الشبكة
      } catch {
        /* تُعاد المحاولة عند التغيير التالي */
      }
    } else if (silent) await body();
    else await get().run(body);
  },

  clearActivated: () => set({ activated: [] }),

  /** يجلب حالة الرفقة ونسب أعضائها ويفعّل ما اعتُمد من اقتراحاتها */
  async refreshGroup() {
    const { status, session } = get();
    if (status !== 'signedIn') return;
    try {
      const a = getApi();
      const profile = await a.fetchProfile(session.userId);
      if (!profile) return;
      const st = await a.fetchGroupState();
      const hadGroup = !!get().group;
      if (!st) {
        set({ profile, group: null, members: [], suggestions: [], votes: [], messages: [], summaries: {}, refreshedAt: new Date().toISOString() });
        if (hadGroup || useStore.getState().tasks.some((t) => t.grp)) useStore.getState().detachGroup();
        return;
      }
      const today = todayKey();
      const rows = await a.fetchScoresFor(
        st.members.map((m) => m.id),
        addDays(today, -MEMBER_SCORE_DAYS)
      );
      const by = {};
      for (const r of rows) (by[r.userId] = by[r.userId] || []).push(r);
      const summaries = {};
      for (const m of st.members) summaries[m.id] = summarizeCompanion(by[m.id] || [], today);
      const approved = st.suggestions.filter((x) => x.status === 'approved');
      const added = useStore.getState().applyGroupApproved(approved, today);
      set({
        profile,
        group: st.group,
        members: st.members,
        suggestions: st.suggestions,
        votes: st.votes,
        messages: st.messages,
        summaries,
        activated: added.length ? [...get().activated, ...added] : get().activated,
        refreshedAt: new Date().toISOString(),
      });
    } catch {
      /* نُبقي آخر ما عُرض */
    }
  },

  /** ينفّذ إجراءً على الرفقة ثم يحدّث الحالة. يعيد true عند النجاح */
  async act(fn) {
    const ok = await get().run(async () => {
      await fn(getApi());
      await get().refreshGroup();
      return true;
    });
    return !!ok;
  },

  createGroup: (name) =>
    get().act(async (a) => {
      await a.pushDailyScores(get().session.userId, dailyRows());
      await a.createGroup(name);
    }),
  joinGroup: (code) =>
    get().act(async (a) => {
      // نرفع نسبي أولًا ليراني الأعضاء فور الانضمام
      await a.pushDailyScores(get().session.userId, dailyRows());
      await a.joinGroup(code);
    }),
  leaveGroup: () => get().act((a) => a.leaveGroup()),
  deleteGroup: () => get().act((a) => a.deleteGroup()),
  renameGroup: (name) => get().act((a) => a.renameGroup(name)),
  regenInvite: () => get().act((a) => a.regenInvite()),
  removeMember: (id) => get().act((a) => a.removeMember(id)),
  setDeputy: (id) => get().act((a) => a.setDeputy(id)),
  propose: (s) => get().act((a) => a.propose(s)),
  vote: (id, yes) => get().act((a) => a.vote(id, yes)),
  decide: (id, approve) => get().act((a) => a.decide(id, approve)),
  withdraw: (id) => get().act((a) => a.withdraw(id)),
  sendMessage: (to, body) => get().act((a) => a.sendMessage(to, body)),
  deleteMessage: (id) => get().act((a) => a.deleteMessage(id)),

  async signOut() {
    await get().run(async () => {
      await getApi().signOut();
      get().reset();
    });
  },
}));

function dailyRows() {
  const s = useStore.getState();
  return buildDailyRows(s.tasks, s.log, todayKey());
}
