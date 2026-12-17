// الحالة والتخزين المحلي (AsyncStorage). كل البيانات على الجهاز فقط.
//
// مصمَّم ليسهل لاحقًا ربطه برفيق:
//  - profile.id معرّف ثابت للمستخدم (يصبح معرّف الحساب عند المزامنة)
//  - لكل مهمة id ثابت، والسجل مفتاحه التاريخ ثم id المهمة (أحداث بسيطة قابلة للمزامنة)
//  - companion مخصّص مسبقًا لبيانات الرفيق الواحد (null الآن)
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_TASKS } from './data/tasks';
import { weekStart, compareKeys } from './lib/dates';
import { setHijriOffset } from './lib/hijri';
import { applyApproved, detachGroupTasks } from './lib/groups';

const STORE_VERSION = 1;

const uid = () =>
  'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const freshTasks = () => DEFAULT_TASKS.map((t) => ({ ...t, periods: [], custom: false }));

const DEFAULT_SETTINGS = {
  theme: 'auto', // auto | light | dark
  reminders: {
    morning: { on: false, h: 5, m: 30 },
    evening: { on: false, h: 16, m: 30 },
  },
  // تذكير مساء اليوم السابق لكل يوم صيام مفعّل (الاثنين والخميس والأيام البيض)
  fastReminder: { on: true, h: 18, m: 30 },
  // تعديل التاريخ الهجري بالأيام (-٢ إلى +٢) إن اختلف عن رؤية بلدك
  hijriOffset: 0,
};

const initialData = () => ({
  version: STORE_VERSION,
  onboarded: false,
  profile: { id: uid(), name: '' },
  companion: null, // توافق بيانات الإصدارات السابقة
  group: { seen: [], msgSeenAt: null },
  tasks: freshTasks(),
  log: {},
  settings: DEFAULT_SETTINGS,
});

/** يغلق الفترة المفتوحة عند اليوم، ويحذف الفترات الفارغة */
function closePeriods(periods, today) {
  return periods
    .map(([from, to]) => (to == null ? [from, today] : [from, to]))
    .filter(([from, to]) => to == null || compareKeys(to, from) > 0);
}

function openPeriod(periods, from) {
  if (periods.some(([, to]) => to == null)) return periods;
  return [...periods, [from, null]];
}

export const useStore = create(
  persist(
    (set, get) => ({
      ...initialData(),
      hydrated: false,

      completeOnboarding: ({ name, preset, today }) => {
        const from = weekStart(today); // نبدأ من أول الأسبوع ليكتمل جدول هذا الأسبوع
        set((s) => ({
          onboarded: true,
          profile: { ...s.profile, name: name.trim() },
          tasks: s.tasks.map((t) => {
            const on = preset === 'full' || t.light || t.fixed;
            return { ...t, periods: on ? openPeriod(t.periods, from) : t.periods };
          }),
        }));
      },

      /** يضبط المهام على «خفيف» أو «كامل». الأيام الماضية لا تتغيّر. */
      applyPreset: (preset, today) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.custom) return t;
            const shouldBeOn = preset === 'full' || t.light || t.fixed;
            const isOn = t.periods.some(([, to]) => to == null);
            if (shouldBeOn && !isOn) return { ...t, periods: openPeriod(t.periods, today) };
            if (!shouldBeOn && isOn) return { ...t, periods: closePeriods(t.periods, today) };
            return t;
          }),
        })),

      setTaskEnabled: (id, enabled, today) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t;
            if (t.fixed && !enabled) return t; // الصلوات الخمس ثابتة
            return {
              ...t,
              periods: enabled ? openPeriod(t.periods, today) : closePeriods(t.periods, today),
            };
          }),
        })),

      toggleDone: (id, key) =>
        set((s) => {
          const day = { ...(s.log[key] || {}) };
          if (day[id]) delete day[id];
          else day[id] = true;
          const log = { ...s.log };
          if (Object.keys(day).length) log[key] = day;
          else delete log[key];
          return { log };
        }),

      addCustomTask: ({ title, weight, days, section, today }) =>
        set((s) => ({
          tasks: [
            ...s.tasks,
            {
              id: 'custom_' + uid(),
              section,
              title: title.trim(),
              weight,
              days,
              fixed: false,
              light: false,
              dhikr: null,
              custom: true,
              periods: [[today, null]],
            },
          ],
        })),

      removeCustomTask: (id) =>
        set((s) => ({ tasks: s.tasks.filter((t) => !(t.id === id && t.custom)) })),

      /** تفعيل اقتراحات الرفقة المعتمدة محليًا مرة واحدة لكل اقتراح. */
      applyGroupApproved: (approved, today) => {
        const state = get();
        const seen = state.group?.seen || [];
        const result = applyApproved(state.tasks, approved, seen, today);
        if (result.added.length || result.seen.length !== seen.length) {
          set((s) => ({ tasks: result.tasks, group: { ...(s.group || {}), seen: result.seen } }));
        }
        return result.added;
      },

      /** عند مغادرة الرفقة تبقى مهامها محلية خاصة، وننسى مؤشرات الرسائل والاقتراحات. */
      detachGroup: () => set((s) => ({ tasks: detachGroupTasks(s.tasks), group: { seen: [], msgSeenAt: null } })),
      markMessagesSeen: (iso) => set((s) => ({ group: { ...(s.group || {}), seen: s.group?.seen || [], msgSeenAt: iso } })),

      setName: (name) => set((s) => ({ profile: { ...s.profile, name: name.trim() } })),

      setTheme: (theme) => set((s) => ({ settings: { ...s.settings, theme } })),

      setFastReminder: (patch) =>
        set((s) => ({
          settings: { ...s.settings, fastReminder: { ...s.settings.fastReminder, ...patch } },
        })),

      setHijriOffset: (n) =>
        set((s) => ({ settings: { ...s.settings, hijriOffset: Math.max(-2, Math.min(2, n)) } })),

      setReminder: (kind, patch) =>
        set((s) => ({
          settings: {
            ...s.settings,
            reminders: {
              ...s.settings.reminders,
              [kind]: { ...s.settings.reminders[kind], ...patch },
            },
          },
        })),

      exportData: () => {
        const { version, profile, tasks, log, settings, group } = get();
        return JSON.stringify({ app: 'muhasaba', version, profile, tasks, log, settings, groupSeen: group?.seen || [] }, null, 2);
      },

      importData: (text) => {
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          return { ok: false, error: 'النص ليس نسخة احتياطية صالحة' };
        }
        if (!data || data.app !== 'muhasaba' || !Array.isArray(data.tasks) || typeof data.log !== 'object') {
          return { ok: false, error: 'هذه ليست نسخة احتياطية من تطبيق محاسبة' };
        }
        set((s) => ({
          onboarded: true,
          profile: data.profile || s.profile,
          tasks: mergeTasks(data.tasks),
          log: data.log,
          settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
          group: { ...(s.group || {}), seen: Array.isArray(data.groupSeen) ? data.groupSeen : (s.group?.seen || []) },
        }));
        return { ok: true };
      },

      resetAll: () => set({ ...initialData(), hydrated: true }),
    }),
    {
      name: 'muhasaba-store-v1',
      version: STORE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        version: s.version,
        onboarded: s.onboarded,
        profile: s.profile,
        companion: s.companion,
        group: s.group || { seen: [], msgSeenAt: null },
        tasks: s.tasks,
        log: s.log,
        settings: s.settings,
      }),
      // يدمج المهام الجديدة من التحديثات دون المساس بما اختاره المستخدم
      merge: (persisted, current) => {
        const p = persisted || {};
        return {
          ...current,
          ...p,
          tasks: mergeTasks(p.tasks || current.tasks),
          group: { seen: [], msgSeenAt: null, ...(p.group || {}) },
          settings: {
            ...DEFAULT_SETTINGS,
            ...(p.settings || {}),
            reminders: { ...DEFAULT_SETTINGS.reminders, ...((p.settings || {}).reminders || {}) },
            fastReminder: { ...DEFAULT_SETTINGS.fastReminder, ...((p.settings || {}).fastReminder || {}) },
          },
        };
      },
      onRehydrateStorage: () => () => {
        useStore.setState({ hydrated: true });
      },
    }
  )
);

/** يضمن وجود كل مهام الجدول الأصلية، ويحتفظ بالمهام المخصصة وحالة التفعيل */
export function mergeTasks(saved) {
  const byId = Object.fromEntries((saved || []).map((t) => [t.id, t]));
  const merged = DEFAULT_TASKS.map((d) => {
    const s = byId[d.id];
    // تعريف المهام الأصلية (العنوان والوزن والأيام...) يأتي دائمًا من الكود، ويُحفظ من المستخدم الفترات فقط
    return { ...d, periods: (s && s.periods) || [], custom: false };
  });
  const custom = (saved || []).filter((t) => t.custom);
  return [...merged, ...custom];
}

// يبقي وحدة التقويم الهجري متزامنة مع إعداد المستخدم (قبل أي إعادة رسم)
useStore.subscribe((state) => setHijriOffset(state.settings.hijriOffset || 0));
