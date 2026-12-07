import React, { useState } from 'react';
import { View, ScrollView, Pressable, Switch, Share, Modal, TextInput, Alert, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { useTheme, FONT, RADIUS } from '../theme';
import { Text, Icon, Card, Button, Segmented, ScreenHeader } from '../components/ui';
import AccountCard from '../components/AccountCard';
import { ROW, START, textRTL } from '../rtl';
import { arNum, formatHijri, todayKey } from '../lib/dates';
import { ensurePermission, scheduleReminder, cancelReminder } from '../lib/reminders';

const pad = (n) => String(n).padStart(2, '0');
function timeText(h, m) {
  const period = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${arNum(h12)}:${arNum(pad(m))} ${period}`;
}

function ask(title, message, okLabel, onOk) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined' && window.confirm(`${title}\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'إلغاء', style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}

function notify(msg) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined') window.alert(msg);
  } else {
    Alert.alert(msg);
  }
}

export default function SettingsScreen({ onGoCompanion }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useStore((s) => s.settings);
  const name = useStore((s) => s.profile.name);
  const setTheme = useStore((s) => s.setTheme);
  const setReminder = useStore((s) => s.setReminder);
  const setFastReminder = useStore((s) => s.setFastReminder);
  const setHijriOffset = useStore((s) => s.setHijriOffset);
  const fast = settings.fastReminder;
  const hijriOffset = settings.hijriOffset || 0;
  const setName = useStore((s) => s.setName);
  const exportData = useStore((s) => s.exportData);
  const importData = useStore((s) => s.importData);
  const resetAll = useStore((s) => s.resetAll);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreText, setRestoreText] = useState('');

  const toggleReminder = async (kind, on) => {
    if (on) {
      const ok = await ensurePermission();
      if (!ok) {
        notify('لم يُمنح إذن الإشعارات. فعّله من إعدادات الجهاز ليعمل التذكير.');
        return;
      }
      const r = settings.reminders[kind];
      await scheduleReminder(kind, r.h, r.m);
    } else {
      await cancelReminder(kind);
    }
    setReminder(kind, { on });
  };

  const shift = async (kind, delta) => {
    const r = settings.reminders[kind];
    const total = (r.h * 60 + r.m + delta + 1440) % 1440;
    const h = Math.floor(total / 60);
    const m = total % 60;
    setReminder(kind, { h, m });
    if (r.on) await scheduleReminder(kind, h, m);
  };

  const toggleFast = async (on) => {
    if (on) {
      const ok = await ensurePermission();
      if (!ok) {
        notify('لم يُمنح إذن الإشعارات. فعّله من إعدادات الجهاز ليصلك تذكير الصيام.');
        return;
      }
    }
    setFastReminder({ on });
  };

  const shiftFast = (delta) => {
    const total = (fast.h * 60 + fast.m + delta + 1440) % 1440;
    setFastReminder({ h: Math.floor(total / 60), m: total % 60 });
  };

  const backup = async () => {
    const text = exportData();
    try {
      await Share.share({ message: text, title: 'نسخة محاسبة الاحتياطية' });
    } catch {
      /* أُلغيت المشاركة */
    }
  };

  const restore = () => {
    const res = importData(restoreText);
    if (res.ok) {
      setRestoreOpen(false);
      setRestoreText('');
      notify('تمت استعادة النسخة الاحتياطية');
    } else {
      notify(res.error);
    }
  };

  const Reminder = ({ kind, title, icon }) => {
    const r = settings.reminders[kind];
    return (
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 10 }}>
          <Icon name={icon} size={22} color={th.accent} />
          <Text variant="body" style={{ flex: 1 }}>
            {title}
          </Text>
          <Switch
            value={r.on}
            onValueChange={(v) => toggleReminder(kind, v)}
            trackColor={{ false: th.border, true: th.primary }}
            thumbColor="#ffffff"
            accessibilityLabel={title}
          />
        </View>
        {r.on ? (
          <View style={{ flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            <Stepper icon="minus" onPress={() => shift(kind, -15)} label="قبل ١٥ دقيقة" />
            <Text variant="title" color={th.primary} style={{ minWidth: 110, textAlign: 'center' }}>
              {timeText(r.h, r.m)}
            </Text>
            <Stepper icon="plus" onPress={() => shift(kind, 15)} label="بعد ١٥ دقيقة" />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader kicker="التخصيص والبيانات" title="الإعدادات" />

      <AccountCard onGoCompanion={onGoCompanion} />

      <Card style={{ gap: 10 }}>
        <Text variant="heading">الاسم</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="اسمك"
          placeholderTextColor={th.textFaint}
          style={[
            textRTL,
            {
              fontFamily: FONT.regular,
              fontSize: 16,
              color: th.text,
              backgroundColor: th.surfaceAlt,
              borderRadius: RADIUS.sm,
              paddingHorizontal: 12,
              paddingVertical: 10,
            },
          ]}
        />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="heading">المظهر</Text>
        <Segmented
          value={settings.theme}
          onChange={setTheme}
          options={[
            { value: 'light', label: 'نهاري', icon: 'white-balance-sunny' },
            { value: 'dark', label: 'ليلي', icon: 'weather-night' },
            { value: 'auto', label: 'تلقائي', icon: 'cellphone' },
          ]}
        />
      </Card>

      <Card style={{ gap: 14 }}>
        <Text variant="heading">التذكيرات</Text>
        <Reminder kind="morning" title="أذكار الصباح" icon="weather-sunset-up" />
        <View style={{ height: 1, backgroundColor: th.border }} />
        <Reminder kind="evening" title="أذكار المساء" icon="weather-sunset-down" />
        {Platform.OS === 'web' ? (
          <Text variant="tiny" color={th.textFaint}>
            التذكيرات تعمل على الجوال فقط.
          </Text>
        ) : null}
      </Card>

      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 10 }}>
          <Icon name="moon-waning-crescent" size={22} color={th.accent} />
          <Text variant="heading" style={{ flex: 1 }}>
            تذكير الصيام
          </Text>
          <Switch
            value={fast.on}
            onValueChange={toggleFast}
            trackColor={{ false: th.border, true: th.primary }}
            thumbColor="#ffffff"
            accessibilityLabel="تذكير الصيام"
          />
        </View>
        <Text variant="small" color={th.textSoft}>
          يصلك مساء اليوم السابق لكل يوم صيام مفعّل: الاثنين والخميس، والأيام البيض (١٣ و١٤ و١٥ هجريًا). اضبط الوقت ليكون بعد أذان المغرب في بلدك.
        </Text>
        {fast.on ? (
          <View style={{ flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            <Stepper icon="minus" onPress={() => shiftFast(-15)} label="قبل ١٥ دقيقة" />
            <Text variant="title" color={th.primary} style={{ minWidth: 110, textAlign: 'center' }}>
              {timeText(fast.h, fast.m)}
            </Text>
            <Stepper icon="plus" onPress={() => shiftFast(15)} label="بعد ١٥ دقيقة" />
          </View>
        ) : null}
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="heading">التقويم الهجري</Text>
        <Text variant="body" color={th.primary}>
          اليوم: {formatHijri(todayKey())}
        </Text>
        <View style={{ flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <Stepper icon="minus" onPress={() => setHijriOffset(hijriOffset - 1)} label="تأخير يوم" />
          <Text variant="heading" style={{ minWidth: 110, textAlign: 'center' }}>
            {hijriOffset === 0 ? 'بلا تعديل' : `${hijriOffset > 0 ? '+' : '−'}${arNum(Math.abs(hijriOffset))} يوم`}
          </Text>
          <Stepper icon="plus" onPress={() => setHijriOffset(hijriOffset + 1)} label="تقديم يوم" />
        </View>
        <Text variant="tiny" color={th.textFaint}>
          يعتمد على تقويم أم القرى، وقد يختلف يومًا عن رؤية الهلال في بلدك، فتتغيّر الأيام البيض. عدّله هنا إن لزم.
        </Text>
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="heading">بياناتك</Text>
        <Text variant="small" color={th.textSoft}>
          كل شيء محفوظ على جهازك فقط. انسخ نسخة احتياطية قبل تغيير الجهاز أو حذف التطبيق.
        </Text>
        <View style={{ flexDirection: ROW, gap: 8 }}>
          <Button kind="soft" title="نسخ احتياطي" icon="export-variant" style={{ flex: 1 }} onPress={backup} />
          <Button kind="soft" title="استعادة" icon="import" style={{ flex: 1 }} onPress={() => setRestoreOpen(true)} />
        </View>
        <Button
          kind="soft"
          title="مسح كل البيانات"
          icon="trash-can-outline"
          onPress={() =>
            ask('مسح كل البيانات', 'سيُحذف سجلك ومهامك المخصّصة ولا يمكن التراجع.', 'مسح', () => resetAll())
          }
        />
      </Card>

      <Card style={{ alignItems: 'center', gap: 4, paddingVertical: 20 }}>
        <Text variant="title" color={th.primary} style={{ textAlign: 'center' }}>
          محاسبة
        </Text>
        <Text variant="heading" color={th.accent} style={{ textAlign: 'center' }}>
          سنشدّ عضدك بأخيك
        </Text>
        <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center', marginTop: 6 }}>
          نصوص الأذكار مختصرة من كتاب «الأذكار» للشيخ عبدالعزيز الطريفي
        </Text>
      </Card>

      <Modal visible={restoreOpen} animationType="slide" transparent onRequestClose={() => setRestoreOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: th.bg,
              borderTopLeftRadius: RADIUS.lg,
              borderTopRightRadius: RADIUS.lg,
              padding: 18,
              paddingBottom: 18 + insets.bottom,
              gap: 12,
            }}
          >
            <Text variant="title">استعادة نسخة احتياطية</Text>
            <Text variant="small" color={th.textSoft}>
              الصق النص الذي نسخته سابقًا. ستحلّ النسخة محلّ بياناتك الحالية.
            </Text>
            <TextInput
              value={restoreText}
              onChangeText={setRestoreText}
              multiline
              placeholder="{ ... }"
              placeholderTextColor={th.textFaint}
              style={{
                height: 160,
                textAlignVertical: 'top',
                color: th.text,
                backgroundColor: th.surface,
                borderWidth: 1,
                borderColor: th.border,
                borderRadius: RADIUS.sm,
                padding: 10,
                fontSize: 12,
              }}
            />
            <View style={{ flexDirection: ROW, gap: 8 }}>
              <Button title="استعادة" icon="check" style={{ flex: 1 }} onPress={restore} disabled={!restoreText.trim()} />
              <Button kind="soft" title="إلغاء" style={{ flex: 1 }} onPress={() => setRestoreOpen(false)} />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function Stepper({ icon, onPress, label }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: th.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={22} />
    </Pressable>
  );
}
