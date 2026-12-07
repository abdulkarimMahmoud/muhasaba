// حالة الحساب والرفيق (في الذاكرة). بيانات المستخدم نفسها تبقى في store.js المحلي أولًا.
import { create } from 'zustand';
import { AppState, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../store';
import { CLOUD_MODE } from './config';
import { createDemoApi } from './demoApi';
import { arabicError } from './errors';
import { buildDailyRows, summarizeCompanion, planSignIn, hashString, SCORE_DAYS } from './sync';
import { todayKey, addDays } from '../lib/dates';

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
let lastPushAt = null; // وقت آخر رفع ناجح للسحابة من هذا الجهاز (يُحفظ محليًا)
const META_KEY = 'muhasaba-cloud-meta-v1';

async function loadMeta() {
  try {
    const raw = await AsyncStorage.getItem(META_KEY);
    if (raw) lastPushAt = JSON.parse(raw).lastPushAt || null;
  } catch {
    /* تجاهل */
  }
}

function saveLastPushAt(iso) {
  lastPushAt = iso;
  AsyncStorage.setItem(META_KEY, JSON.stringify({ lastPushAt: iso })).catch(() => {});
}
let linkSub = null; // مستمع روابط الدخول العميقة

/** يحلّل رابطًا قادمًا من البريد؛ يتفادى تحميل عميل supabase إن لم يكن الرابط رابط دخول */
function isAuthLink(url) {
  try {
    // eslint-disable-next-line global-require
    return !!require('./api').parseAuthUrl(url);
  } catch {
    return false;
  }
}

export const useCloud = create((set, get) => ({
  mode: CLOUD_MODE,
  status: CLOUD_MODE === 'off' ? 'off' : 'loading', // off | loading | signedOut | signedIn
  session: null, // { userId, email }
  profile: null, // { id, name, inviteCode, companionId, pairedAt }
  companion: null, // { id, name, pairedAt }
  mine: null, // ملخص نسبي
  theirs: null, // ملخص نسب رفيقي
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
    // الدخول من رابط البريد: عند فتح التطبيق من الرابط أو عودته للواجهة
    const handleUrl = (url) => {
      if (url && get().status !== 'signedIn' && isAuthLink(url)) get().signInWithLink(String(url));
    };
    Linking.getInitialURL()
      .then((u) => handleUrl(u))
      .catch(() => {});
    try {
      linkSub = Linking.addEventListener('url', (e) => handleUrl(e && e.url));
    } catch {
      linkSub = null;
    }
    AppState.addEventListener('change', (st) => {
      const client = a.client;
      if (client && client.auth) {
        if (st === 'active') client.auth.startAutoRefresh();
        else client.auth.stopAutoRefresh();
      }
      if (st === 'active' && get().status === 'signedIn') get().refreshCompanion();
    });
    useStore.subscribe(() => get().scheduleSync());
    await loadMeta();
    try {
      const s = await a.getSession();
      // جلسة محفوظة = فتح عادي للتطبيق (ليس دخولًا جديدًا): لا سؤال استرجاع/رفع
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
      companion: null,
      mine: null,
      theirs: null,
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
        // ننتقل لشاشة الرابط دائمًا (حتى عند فشل الإرسال) ليتمكن المستخدم من لصق رابط وصل سابقًا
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

  /** دخول عبر رابط البريد: يُفتح التلقائيًا، أو يلصقه المستخدم يدويًا */
  async signInWithLink(url) {
    const ok = await get().run(async () => {
      const s = await getApi().redeemAuthUrl(String(url || '').trim());
      await get().afterSignIn(s);
      return true;
    });
    return !!ok;
  },

  /**
   * بعد التحقق من الهوية.
   * auto=true: استعادة جلسة محفوظة عند فتح التطبيق — لا نسأل "أيهما تريد أن يبقى؟"
   *            بل نتبع قاعدة عليا بسيطة: أحدث نسخة هي التي تفوز.
   * auto=false: دخول جديد صريح (رابط/رمز) — يظهر السؤال عند وجود بيانات عند الطرفين.
   */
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
        // فتح عادي على نفس الجهاز: لا نسأل إطلاقًا.
        // استرجع فقط إن كانت السحابة تغيّرت بعد آخر رفع من هذا الجهاز (جهاز آخر أحدث).
        const cloudChangedSinceMyPush = backup.updatedAt && (!lastPushAt || backup.updatedAt > lastPushAt);
        if (cloudChangedSinceMyPush && lastPushAt) {
          const r = useStore.getState().importData(JSON.stringify(backup.data));
          if (r.ok) lastHash = hashString(useStore.getState().exportData());
        } else {
          // هذا الجهاز هو مصدر الحقيقة: نرفع بصمت
          lastHash = null;
          await get().syncNow({ silent: true });
        }
      } else {
        set({ pendingChoice: { updatedAt: backup.updatedAt, data: backup.data } });
      }
    }
    if (!get().pendingChoice) await get().refreshCompanion();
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
      await get().refreshCompanion();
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
      if (!auto) await get().refreshCompanion();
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

  async refreshCompanion() {
    const { status, session } = get();
    if (status !== 'signedIn') return;
    try {
      const a = getApi();
      const profile = await a.fetchProfile(session.userId);
      if (!profile) return;
      const from = addDays(todayKey(), -SCORE_DAYS);
      const today = todayKey();
      const mineRows = await a.fetchScores(session.userId, from);
      const next = { profile, mine: summarizeCompanion(mineRows, today), refreshedAt: new Date().toISOString() };
      if (profile.companionId) {
        const [companion, rows] = await Promise.all([a.fetchCompanion(profile.companionId), a.fetchScores(profile.companionId, from)]);
        next.companion = companion;
        next.theirs = summarizeCompanion(rows, today);
      } else {
        next.companion = null;
        next.theirs = null;
      }
      set(next);
    } catch {
      /* نُبقي آخر ما عُرض */
    }
  },

  async pair(code) {
    const ok = await get().run(async () => {
      // نرفع نسبي أولًا ليرى الرفيق شيئًا فور الربط
      await getApi().pushDailyScores(get().session.userId, dailyRows());
      await getApi().pairWithCode(code);
      await get().refreshCompanion();
      return true;
    });
    return !!ok;
  },

  async unpair() {
    await get().run(async () => {
      await getApi().unpair();
      await get().refreshCompanion();
    });
  },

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
