// تذكيرات الأذكار (إشعارات محلية يومية). كل الاستدعاءات محمية: إن لم تتوفر الإشعارات
// (مثل المتصفح أو رفض الإذن) يستمر التطبيق بلا أي خلل.
import { Platform } from 'react-native';
import { planFastReminders } from './fastPlan';

let Notifications = null;
function load() {
  if (Notifications || Platform.OS === 'web') return Notifications;
  try {
    // eslint-disable-next-line global-require
    Notifications = require('expo-notifications');
  } catch {
    Notifications = null;
  }
  return Notifications;
}

export const REMINDER_COPY = {
  morning: { title: 'أذكار الصباح', body: 'حان وقت أذكار الصباح — سنشدّ عضدك بأخيك' },
  evening: { title: 'أذكار المساء', body: 'حان وقت أذكار المساء — لا تنسَ وردك' },
};

export async function setupNotifications() {
  const N = load();
  if (!N) return false;
  try {
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('adhkar', {
        name: 'تذكير الأذكار',
        importance: N.AndroidImportance.DEFAULT,
      });
    }
    return true;
  } catch {
    return false;
  }
}

/** يطلب الإذن عند الحاجة. يعيد true إن كان ممنوحًا. */
export async function ensurePermission() {
  const N = load();
  if (!N) return false;
  try {
    const cur = await N.getPermissionsAsync();
    if (cur.granted) return true;
    if (cur.canAskAgain === false) return false;
    const req = await N.requestPermissionsAsync();
    return !!req.granted;
  } catch {
    return false;
  }
}

export async function cancelReminder(kind) {
  const N = load();
  if (!N) return;
  try {
    await N.cancelScheduledNotificationAsync(`reminder-${kind}`);
  } catch {
    /* لا شيء */
  }
}

export async function scheduleReminder(kind, hour, minute) {
  const N = load();
  if (!N) return false;
  try {
    await cancelReminder(kind);
    await N.scheduleNotificationAsync({
      identifier: `reminder-${kind}`,
      content: REMINDER_COPY[kind],
      trigger: {
        type: N.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: 'adhkar',
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** يعيد جدولة التذكيرات المفعّلة بحسب الإعدادات (يُستدعى عند فتح التطبيق) */
export async function syncReminders(reminders) {
  for (const kind of ['morning', 'evening']) {
    const r = reminders[kind];
    if (r && r.on) await scheduleReminder(kind, r.h, r.m);
    else await cancelReminder(kind);
  }
}

// ───────────── تذكير الصيام (مساء اليوم السابق، بعد المغرب) ─────────────
const FAST_PREFIX = 'fast-';

/**
 * يجدول إشعارًا مساء اليوم السابق لكل يوم صيام قادم بحسب مهام الصيام المفعّلة (انظر fastPlan.js).
 * يلغي القديم أولًا فيبقى الجدول مطابقًا لما فعّله المستخدم الآن.
 */
export async function syncFastReminders(tasks, fast, today) {
  const N = load();
  if (!N) return;
  try {
    const pending = await N.getAllScheduledNotificationsAsync();
    await Promise.all(
      pending
        .filter((r) => String(r.identifier).startsWith(FAST_PREFIX))
        .map((r) => N.cancelScheduledNotificationAsync(r.identifier))
    );
    const plan = planFastReminders(tasks, fast, today);
    if (plan.length === 0) return;
    if (!(await ensurePermission())) return;
    for (const p of plan) {
      await N.scheduleNotificationAsync({
        identifier: p.id,
        content: { title: p.title, body: p.body },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: p.when, channelId: 'adhkar' },
      });
    }
  } catch {
    /* لا نكسر التطبيق إن تعذّرت الإشعارات */
  }
}
