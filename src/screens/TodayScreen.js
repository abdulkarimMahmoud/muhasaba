import React, { useMemo, useState } from 'react';
import { View, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useStore } from '../store';
import { useTheme, FONT, RADIUS } from '../theme';
import { Text, Icon, Card, Bar, ScreenHeader } from '../components/ui';
import { ROW, START } from '../rtl';
import { SECTIONS } from '../data/tasks';
import { dayScore, tasksOn, isDone, sectionProgress, streak } from '../lib/scoring';
import {
  weekDays,
  DAY_NAMES,
  DAY_SHORT,
  fromKey,
  compareKeys,
  formatGregorian,
  formatHijri,
  arNum,
} from '../lib/dates';

const pctText = (p) => `${arNum(Math.round(p * 100))}٪`;

export default function TodayScreen({ today, onOpenDhikr, onGoTasks }) {
  const th = useTheme();
  const tasks = useStore((s) => s.tasks);
  const log = useStore((s) => s.log);
  const name = useStore((s) => s.profile.name);
  useStore((s) => s.settings.hijriOffset); // إعادة الرسم عند تعديل التاريخ الهجري (الأيام البيض)
  const toggleDone = useStore((s) => s.toggleDone);

  const [selected, setSelected] = useState(today);
  const [collapsed, setCollapsed] = useState({});
  // إن تغيّر اليوم (منتصف الليل) والمستخدم على «اليوم» ننتقل معه
  const [lastToday, setLastToday] = useState(today);
  if (lastToday !== today) {
    setLastToday(today);
    if (selected === lastToday) setSelected(today);
  }

  const days = useMemo(() => weekDays(today), [today]);
  const score = dayScore(tasks, log, selected);
  const list = tasksOn(tasks, selected);
  const sections = SECTIONS.map((s) => ({ ...s, tasks: list.filter((t) => t.section === s.id) })).filter(
    (s) => s.tasks.length
  );
  const run = streak(tasks, log, today);
  const isToday = selected === today;
  const dateObj = fromKey(selected);
  const hijri = formatHijri(selected);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }}
      showsVerticalScrollIndicator={false}
    >
      {/* الترحيب */}
      <ScreenHeader kicker={name ? `السلام عليكم يا ${name}` : 'السلام عليكم'} title={isToday ? 'محاسبة اليوم' : `محاسبة ${DAY_NAMES[dateObj.getDay()]}`} />

      {/* بطاقة اليوم */}
      <Card style={{ gap: 12, backgroundColor: th.primary, borderColor: th.primary }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ alignItems: START, flexShrink: 1 }}>
            <Text variant="heading" color={th.onPrimary}>
              {DAY_NAMES[dateObj.getDay()]}، {formatGregorian(selected)}
            </Text>
            {hijri ? (
              <Text variant="small" color={th.onPrimary} style={{ opacity: 0.8 }}>
                {hijri}
              </Text>
            ) : null}
          </View>
          <Text variant="display" color={th.onPrimary} accessibilityLabel={`الإنجاز ${pctText(score.pct)}`}>
            {pctText(score.pct)}
          </Text>
        </View>
        <Bar pct={score.pct} height={12} color={th.accent} track="rgba(255,255,255,0.22)" />
        <View style={{ flexDirection: ROW, justifyContent: 'space-between' }}>
          <Text variant="small" color={th.onPrimary}>
            {arNum(score.done)} من {arNum(score.max)} نقطة
          </Text>
          <View style={{ flexDirection: ROW, alignItems: 'center', gap: 5 }}>
            <Icon name="fire" size={17} color={th.accent} />
            <Text variant="small" color={th.onPrimary}>
              {run ? `${arNum(run)} أيام متتالية` : 'ابدأ سلسلتك اليوم'}
            </Text>
          </View>
        </View>
      </Card>

      {/* أيام الأسبوع */}
      <View style={{ flexDirection: ROW, gap: 6 }}>
        {days.map((k) => {
          const d = dayScore(tasks, log, k);
          const future = compareKeys(k, today) > 0;
          const active = k === selected;
          const level = d.max ? Math.min(4, Math.ceil(d.pct * 4)) : 0;
          return (
            <Pressable
              key={k}
              disabled={future}
              onPress={() => setSelected(k)}
              accessibilityRole="button"
              accessibilityLabel={DAY_NAMES[fromKey(k).getDay()]}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: 8,
                borderRadius: RADIUS.sm + 2,
                borderWidth: 2,
                borderColor: active ? th.accent : 'transparent',
                backgroundColor: future ? 'transparent' : th.heat[level],
                opacity: future ? 0.4 : 1,
              }}
            >
              <Text
                variant="tiny"
                color={level >= 3 ? '#fff' : th.textSoft}
                style={{ textAlign: 'center' }}
                numberOfLines={1}
              >
                {DAY_SHORT[fromKey(k).getDay()]}
              </Text>
              <Text
                variant="heading"
                color={level >= 3 ? '#fff' : th.text}
                style={{ textAlign: 'center' }}
              >
                {arNum(fromKey(k).getDate())}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* المهام */}
      {sections.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
          <Icon name="playlist-plus" size={36} color={th.textSoft} />
          <Text variant="body" color={th.textSoft} style={{ textAlign: 'center' }}>
            لا توجد مهام مفعّلة لهذا اليوم.
          </Text>
          <Pressable onPress={onGoTasks}>
            <Text variant="heading" color={th.primary}>
              اختر مهامك
            </Text>
          </Pressable>
        </Card>
      ) : (
        sections.map((sec) => {
          const prog = sectionProgress(tasks, log, selected, sec.id);
          const open = !collapsed[sec.id];
          const complete = prog.done === prog.total;
          return (
            <Card key={sec.id} style={{ padding: 0, overflow: 'hidden' }}>
              <Pressable
                onPress={() => setCollapsed((c) => ({ ...c, [sec.id]: open }))}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                style={{
                  flexDirection: ROW,
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  backgroundColor: complete ? th.primarySoft : 'transparent',
                }}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: complete ? th.primary : th.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon
                    name={complete ? 'check' : sec.icon}
                    size={19}
                    color={complete ? th.onPrimary : th.accent}
                  />
                </View>
                <Text variant="heading" style={{ flex: 1 }}>
                  {sec.title}
                </Text>
                <Text variant="small" color={th.textSoft}>
                  {arNum(prog.done)} من {arNum(prog.total)}
                </Text>
                <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={th.textFaint} />
              </Pressable>

              {open &&
                sec.tasks.map((t, i) => {
                  const done = isDone(log, selected, t.id);
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => toggleDone(t.id, selected)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: done }}
                      accessibilityLabel={t.title}
                      style={({ pressed }) => ({
                        flexDirection: ROW,
                        alignItems: 'center',
                        gap: 12,
                        minHeight: 54,
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderTopWidth: StyleSheet.hairlineWidth * 2,
                        borderTopColor: th.border,
                        backgroundColor: pressed ? th.surfaceAlt : 'transparent',
                      })}
                    >
                      <View
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          borderWidth: 2,
                          borderColor: done ? th.primary : th.textFaint,
                          backgroundColor: done ? th.primary : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {done ? <Icon name="check" size={18} color={th.onPrimary} /> : null}
                      </View>
                      <Text
                        variant="body"
                        color={done ? th.textSoft : th.text}
                        style={{ flex: 1 }}
                      >
                        {t.title}
                      </Text>
                      <View
                        style={{
                          minWidth: 28,
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 10,
                          backgroundColor: th.accentSoft,
                          alignItems: 'center',
                        }}
                      >
                        <Text variant="tiny" color={th.accent} style={{ fontFamily: FONT.bold, textAlign: 'center' }}>
                          +{arNum(t.weight)}
                        </Text>
                      </View>
                      {t.dhikr ? (
                        <Pressable
                          onPress={() => onOpenDhikr(t.dhikr, t.id, selected)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`افتح ${t.title}`}
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 18,
                            backgroundColor: th.primarySoft,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name="book-open-variant" size={19} color={th.primary} />
                        </Pressable>
                      ) : null}
                    </Pressable>
                  );
                })}
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}
