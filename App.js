import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable, AppState, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts, Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold } from '@expo-google-fonts/cairo';
import { Amiri_400Regular, Amiri_700Bold } from '@expo-google-fonts/amiri';

import { useStore } from './src/store';
import { useTheme } from './src/theme';
import { Text, Icon } from './src/components/ui';
import { ROW } from './src/rtl';
import { todayKey, arNum } from './src/lib/dates';
import { pendingCount } from './src/lib/groups';
import { useCloud } from './src/cloud/store';
import { setupNotifications, syncReminders, syncFastReminders } from './src/lib/reminders';

import TodayScreen from './src/screens/TodayScreen';
import WeekScreen from './src/screens/WeekScreen';
import TasksScreen from './src/screens/TasksScreen';
import CompanionScreen from './src/screens/CompanionScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import DhikrScreen from './src/screens/DhikrScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';

const TABS = [
  { id: 'today', title: 'اليوم', icon: 'check-circle-outline', iconOn: 'check-circle' },
  { id: 'week', title: 'الأسبوع', icon: 'calendar-week', iconOn: 'calendar-week' },
  { id: 'tasks', title: 'مهامي', icon: 'format-list-checks', iconOn: 'format-list-checks' },
  { id: 'companion', title: 'الرفقة', icon: 'account-group-outline', iconOn: 'account-group' },
  { id: 'settings', title: 'الإعدادات', icon: 'cog-outline', iconOn: 'cog' },
];

/** اليوم الحالي، يتحدّث عند منتصف الليل وعند العودة للتطبيق */
function useToday() {
  const [today, setToday] = useState(todayKey());
  useEffect(() => {
    const refresh = () => setToday(todayKey());
    const sub = AppState.addEventListener('change', (st) => st === 'active' && refresh());
    const timer = setInterval(refresh, 60 * 1000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  return today;
}

function Shell() {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const onboarded = useStore((s) => s.onboarded);
  const reminders = useStore((s) => s.settings.reminders);
  const tasks = useStore((s) => s.tasks);
  const fastReminder = useStore((s) => s.settings.fastReminder);
  const hijriOffset = useStore((s) => s.settings.hijriOffset);
  const today = useToday();
  const initCloud = useCloud((s) => s.init);
  const cloudStatus = useCloud((s) => s.status);
  const refreshGroup = useCloud((s) => s.refreshGroup);
  const suggestions = useCloud((s) => s.suggestions);
  const votes = useCloud((s) => s.votes);
  const messages = useCloud((s) => s.messages);
  const myId = useCloud((s) => s.session?.userId || null);
  const activated = useCloud((s) => s.activated);
  const clearActivated = useCloud((s) => s.clearActivated);
  const msgSeenAt = useStore((s) => s.group?.msgSeenAt || null);
  const badge = useMemo(() => pendingCount({ suggestions, votes, messages, myId, msgSeenAt }), [suggestions, votes, messages, myId, msgSeenAt]);
  const [tab, setTab] = useState('today');
  const [dhikr, setDhikr] = useState(null); // { id, taskId, dayKey }

  // إعادة جدولة التذكيرات عند فتح التطبيق وعند تغيّر الإعدادات
  useEffect(() => {
    setupNotifications().then(() => syncReminders(reminders));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // الحساب السحابي (إن كان مفعّلًا في هذه النسخة): استعادة الجلسة والمزامنة التلقائية
  useEffect(() => {
    initCloud();
  }, [initCloud]);

  useEffect(() => {
    if (cloudStatus !== 'signedIn') return undefined;
    const t = setInterval(refreshGroup, 3 * 60 * 1000);
    return () => clearInterval(t);
  }, [cloudStatus, refreshGroup]);

  // تذكير الصيام: يُعاد ضبطه عند تفعيل/إيقاف مهمة صيام، أو تغيّر الوقت، أو تعديل الهجري، أو مرور يوم
  useEffect(() => {
    if (onboarded) syncFastReminders(tasks, fastReminder, today);
  }, [onboarded, tasks, fastReminder, hijriOffset, today]);

  if (!onboarded) {
    return (
      <>
        <StatusBar style={th.mode === 'dark' ? 'light' : 'dark'} />
        <OnboardingScreen today={today} />
      </>
    );
  }

  const openDhikr = (id, taskId, dayKey) => setDhikr({ id, taskId, dayKey });

  return (
    <View style={{ flex: 1, backgroundColor: th.bg, paddingTop: insets.top }}>
      <StatusBar style={th.mode === 'dark' ? 'light' : 'dark'} />
      {activated.length ? (
        <Pressable
          onPress={clearActivated}
          accessibilityRole="button"
          accessibilityLabel="إغلاق التنبيه"
          style={{ marginHorizontal: 16, marginTop: 8, padding: 12, borderRadius: 14, backgroundColor: th.accentSoft, flexDirection: ROW, alignItems: 'center', gap: 10 }}
        >
          <Icon name="account-group" size={22} color={th.accent} />
          <Text variant="small" style={{ flex: 1 }}>فُعّلت من رفقتك: {activated.join('، ')}. تجدها في مهامك.</Text>
          <Icon name="close" size={18} color={th.textSoft} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        {tab === 'today' && <TodayScreen today={today} onOpenDhikr={openDhikr} onGoTasks={() => setTab('tasks')} />}
        {tab === 'week' && <WeekScreen today={today} />}
        {tab === 'tasks' && <TasksScreen today={today} />}
        {tab === 'companion' && <CompanionScreen today={today} />}
        {tab === 'settings' && <SettingsScreen onGoCompanion={() => setTab('companion')} />}
      </View>

      <View
        style={{
          flexDirection: ROW,
          backgroundColor: th.surface,
          borderTopWidth: StyleSheet.hairlineWidth * 2,
          borderTopColor: th.border,
          paddingBottom: insets.bottom,
        }}
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTab(t.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t.title}
              style={{ flex: 1, alignItems: 'center', paddingTop: 8, paddingBottom: 6, gap: 1 }}
            >
              <View
                style={{
                  paddingHorizontal: 18,
                  paddingVertical: 3,
                  borderRadius: 14,
                  backgroundColor: active ? th.primarySoft : 'transparent',
                }}
              >
                <Icon name={active ? t.iconOn : t.icon} size={24} color={active ? th.primary : th.textFaint} />
                {t.id === 'companion' && badge > 0 ? (
                  <View accessibilityLabel={`${badge} عناصر بانتظارك`} style={{ position: 'absolute', top: -2, right: 8, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: th.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                    <Text variant="tiny" color="#fff" style={{ textAlign: 'center', lineHeight: 15 }}>{arNum(badge)}</Text>
                  </View>
                ) : null}
              </View>
              <Text variant="tiny" color={active ? th.primary : th.textFaint} style={{ textAlign: 'center' }}>
                {t.title}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <DhikrScreen
        visible={!!dhikr}
        dhikrId={dhikr?.id}
        taskId={dhikr?.taskId}
        dayKey={dhikr?.dayKey}
        onClose={() => setDhikr(null)}
      />
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Cairo_400Regular,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Amiri_400Regular,
    Amiri_700Bold,
  });
  const hydrated = useStore((s) => s.hydrated);

  if (!fontsLoaded || !hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F5F0E6' }}>
        <ActivityIndicator color="#1F6B52" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}
