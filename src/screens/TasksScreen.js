import React, { useState } from 'react';
import { View, ScrollView, Pressable, Switch, Modal, TextInput, Alert, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { useTheme, FONT, RADIUS } from '../theme';
import { Text, Icon, Card, Button, Chip, ScreenHeader } from '../components/ui';
import { ROW, START, textRTL } from '../rtl';
import { SECTIONS } from '../data/tasks';
import { isEnabledNow } from '../lib/scoring';
import { WEEK_ORDER, DAY_NAMES, arNum } from '../lib/dates';

function daysLabel(task) {
  if (task.hijriDays) return `${task.hijriDays.map(arNum).join(' و')} من كل شهر هجري`;
  const days = task.days;
  if (days.length === 7) return 'كل يوم';
  if (days.length === 1) return `${DAY_NAMES[days[0]]} فقط`;
  if (days.length === 6 && !days.includes(5)) return 'كل يوم عدا الجمعة';
  return days
    .slice()
    .sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b))
    .map((d) => DAY_NAMES[d])
    .join(' و');
}

function pointsLabel(w) {
  if (w === 1) return 'نقطة واحدة';
  if (w === 2) return 'نقطتان';
  return `${arNum(w)} نقاط`;
}

// تأكيد يعمل على الجوال والمتصفح
function confirm(title, message, okLabel, onOk) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined' && window.confirm(`${title}\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'إلغاء', style: 'cancel' },
    { text: okLabel, onPress: onOk },
  ]);
}

export default function TasksScreen({ today }) {
  const th = useTheme();
  const tasks = useStore((s) => s.tasks);
  const setTaskEnabled = useStore((s) => s.setTaskEnabled);
  const applyPreset = useStore((s) => s.applyPreset);
  const removeCustomTask = useStore((s) => s.removeCustomTask);
  const [adding, setAdding] = useState(false);

  const enabledCount = tasks.filter(isEnabledNow).length;

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader kicker={`${arNum(enabledCount)} مهمة مفعّلة من ${arNum(tasks.length)}`} title="مهامي" />

      <Card style={{ gap: 6, backgroundColor: th.accentSoft, borderColor: th.accentSoft }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
          <Icon name="lightbulb-on-outline" size={20} color={th.accent} />
          <Text variant="heading" color={th.accent}>
            ابدأ خفيفًا ثم زِد
          </Text>
        </View>
        <Text variant="small" color={th.text}>
          الصلوات الخمس على وقتها ثابتة، وكل ما سواها تضيفه متى شئت. أي مهمة تفعّلها تُحتسب من اليوم، ولا يتغيّر ما مضى من أسابيعك.
        </Text>
        <View style={{ flexDirection: ROW, gap: 8, marginTop: 6 }}>
          <Button
            kind="soft"
            title="بداية خفيفة"
            icon="feather"
            style={{ flex: 1 }}
            onPress={() =>
              confirm('بداية خفيفة', 'ستبقى الصلوات الخمس وأذكار الصباح والمساء فقط، وتُوقَف بقية المهام من اليوم.', 'تطبيق', () =>
                applyPreset('light', today)
              )
            }
          />
          <Button
            kind="soft"
            title="الجدول كاملًا"
            icon="format-list-checks"
            style={{ flex: 1 }}
            onPress={() =>
              confirm('الجدول كاملًا', 'ستُفعَّل كل مهام الجدول من اليوم.', 'تطبيق', () => applyPreset('full', today))
            }
          />
        </View>
      </Card>

      {SECTIONS.map((sec) => {
        const list = tasks.filter((t) => t.section === sec.id);
        if (!list.length) return null;
        return (
          <Card key={sec.id} style={{ padding: 0, overflow: 'hidden' }}>
            <View
              style={{
                flexDirection: ROW,
                alignItems: 'center',
                gap: 10,
                padding: 12,
                backgroundColor: th.surfaceAlt,
              }}
            >
              <Icon name={sec.icon} size={20} color={th.accent} />
              <Text variant="heading" style={{ flex: 1 }}>
                {sec.title}
              </Text>
              <Text variant="small" color={th.textSoft}>
                {arNum(list.filter(isEnabledNow).length)} من {arNum(list.length)}
              </Text>
            </View>
            {list.map((t) => {
              const on = isEnabledNow(t);
              return (
                <View
                  key={t.id}
                  style={{
                    flexDirection: ROW,
                    alignItems: 'center',
                    gap: 10,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    minHeight: 58,
                    borderTopWidth: StyleSheet.hairlineWidth * 2,
                    borderTopColor: th.border,
                  }}
                >
                  <View style={{ flex: 1, alignItems: START }}>
                    <Text variant="body" color={on ? th.text : th.textSoft}>
                      {t.title}
                    </Text>
                    <Text variant="tiny" color={th.textFaint}>
                      {daysLabel(t)}، {pointsLabel(t.weight)}
                    </Text>
                  </View>
                  {t.custom ? (
                    <Pressable
                      hitSlop={8}
                      onPress={() =>
                        confirm('حذف المهمة', `حذف «${t.title}» نهائيًا مع سجلها؟`, 'حذف', () => removeCustomTask(t.id))
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`حذف ${t.title}`}
                    >
                      <Icon name="trash-can-outline" size={20} color={th.danger} />
                    </Pressable>
                  ) : null}
                  {t.fixed ? (
                    <View style={{ flexDirection: ROW, alignItems: 'center', gap: 4 }}>
                      <Icon name="lock-outline" size={16} color={th.textFaint} />
                      <Text variant="tiny" color={th.textFaint}>
                        ثابتة
                      </Text>
                    </View>
                  ) : (
                    <Switch
                      value={on}
                      onValueChange={(v) => setTaskEnabled(t.id, v, today)}
                      trackColor={{ false: th.border, true: th.primary }}
                      thumbColor="#ffffff"
                      accessibilityLabel={t.title}
                    />
                  )}
                </View>
              );
            })}
          </Card>
        );
      })}

      <Button title="إضافة مهمة خاصة" icon="plus" onPress={() => setAdding(true)} />

      <AddTaskModal visible={adding} onClose={() => setAdding(false)} today={today} />
    </ScrollView>
  );
}

function AddTaskModal({ visible, onClose, today }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const addCustomTask = useStore((s) => s.addCustomTask);
  const [title, setTitle] = useState('');
  const [weight, setWeight] = useState(2);
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5, 6]);
  const [section, setSection] = useState('adhkar');

  const toggleDay = (d) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  const valid = title.trim().length > 0 && days.length > 0;

  const save = () => {
    if (!valid) return;
    addCustomTask({ title, weight, days, section, today });
    setTitle('');
    setWeight(2);
    setDays([0, 1, 2, 3, 4, 5, 6]);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: th.bg,
            borderTopLeftRadius: RADIUS.lg,
            borderTopRightRadius: RADIUS.lg,
            padding: 18,
            paddingBottom: 18 + insets.bottom,
            gap: 14,
            maxHeight: '90%',
          }}
        >
          <View style={{ flexDirection: ROW, alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="title">مهمة جديدة</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="إغلاق">
              <Icon name="close" size={24} />
            </Pressable>
          </View>

          <View style={{ gap: 6 }}>
            <Text variant="small" color={th.textSoft}>
              اسم المهمة
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="مثال: صلة رحم"
              placeholderTextColor={th.textFaint}
              style={[
                textRTL,
                {
                  fontFamily: FONT.regular,
                  fontSize: 16,
                  color: th.text,
                  backgroundColor: th.surface,
                  borderWidth: 1,
                  borderColor: th.border,
                  borderRadius: RADIUS.sm,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text variant="small" color={th.textSoft}>
              الوزن (عدد النقاط)
            </Text>
            <View style={{ flexDirection: ROW, gap: 8 }}>
              {[1, 2, 3, 4, 5].map((w) => (
                <Chip key={w} label={arNum(w)} active={w === weight} onPress={() => setWeight(w)} style={{ flex: 1, alignItems: 'center' }} />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text variant="small" color={th.textSoft}>
              الأيام
            </Text>
            <View style={{ flexDirection: ROW, flexWrap: 'wrap', gap: 8 }}>
              {WEEK_ORDER.map((d) => (
                <Chip key={d} label={DAY_NAMES[d]} active={days.includes(d)} onPress={() => toggleDay(d)} />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text variant="small" color={th.textSoft}>
              القسم
            </Text>
            <View style={{ flexDirection: ROW, flexWrap: 'wrap', gap: 8 }}>
              {SECTIONS.map((s) => (
                <Chip key={s.id} label={s.title} active={s.id === section} onPress={() => setSection(s.id)} />
              ))}
            </View>
          </View>

          <Button title="حفظ المهمة" icon="check" onPress={save} disabled={!valid} />
        </View>
      </View>
    </Modal>
  );
}
