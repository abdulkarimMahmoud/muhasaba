import React, { useMemo, useState } from 'react';
import { View, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useStore } from '../store';
import { useTheme, FONT, RADIUS } from '../theme';
import { Text, Icon, Card, Bar, ScreenHeader } from '../components/ui';
import { ROW, START } from '../rtl';
import { SECTIONS } from '../data/tasks';
import { weekScore, isActiveOn, isDone, recentWeeks, streak } from '../lib/scoring';
import {
  weekDays,
  WEEK_ORDER,
  DAY_SHORT,
  DAY_NAMES,
  addDays,
  compareKeys,
  fromKey,
  arNum,
} from '../lib/dates';

const CELL = 34;
const pct = (p) => `${arNum(Math.round(p * 100))}٪`;

export default function WeekScreen({ today }) {
  const th = useTheme();
  const tasks = useStore((s) => s.tasks);
  const log = useStore((s) => s.log);
  useStore((s) => s.settings.hijriOffset); // إعادة الرسم عند تعديل التاريخ الهجري (الأيام البيض)
  const toggleDone = useStore((s) => s.toggleDone);

  const currentStart = weekDays(today)[0];
  const [start, setStart] = useState(currentStart);
  const isCurrent = start === currentStart;
  const days = useMemo(() => weekDays(start), [start]);
  const week = weekScore(tasks, log, start);
  const history = useMemo(() => recentWeeks(tasks, log, today, 6), [tasks, log, today]);
  const best = week.days.reduce((a, d) => (d.pct > (a?.pct ?? -1) && d.max ? d : a), null);
  const run = streak(tasks, log, today);

  const rangeText = `${arNum(fromKey(days[0]).getDate())}/${arNum(fromKey(days[0]).getMonth() + 1)} – ${arNum(
    fromKey(days[6]).getDate()
  )}/${arNum(fromKey(days[6]).getMonth() + 1)}`;

  // أقدم أسبوع نسمح بالتنقّل إليه: أول أسبوع فيه إنجاز أو مهمة مفعّلة
  const earliest = useMemo(() => {
    let min = currentStart;
    tasks.forEach((t) => (t.periods || []).forEach(([f]) => compareKeys(f, min) < 0 && (min = f)));
    return weekDays(min)[0];
  }, [tasks, currentStart]);
  const canBack = compareKeys(start, earliest) > 0;

  // الصفوف: الأقسام ثم المهام التي لها نشاط في هذا الأسبوع
  const rows = SECTIONS.map((s) => ({
    ...s,
    tasks: tasks.filter((t) => t.section === s.id && days.some((k) => isActiveOn(t, k))),
  })).filter((s) => s.tasks.length);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader kicker="المحاسبة الأسبوعية" title={isCurrent ? 'هذا الأسبوع' : 'أسبوع سابق'} />

      {/* التنقل بين الأسابيع */}
      <View style={{ flexDirection: ROW, alignItems: 'center', justifyContent: 'space-between' }}>
        <NavBtn icon="chevron-right" disabled={!canBack} onPress={() => setStart(addDays(start, -7))} label="الأسبوع السابق" />
        <Text variant="heading">{rangeText}</Text>
        <NavBtn icon="chevron-left" disabled={isCurrent} onPress={() => setStart(addDays(start, 7))} label="الأسبوع التالي" />
      </View>

      {/* الملخص */}
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: ROW, alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View style={{ alignItems: START }}>
            <Text variant="small" color={th.textSoft}>
              الإجمالي
            </Text>
            <Text variant="display" color={th.primary}>
              {arNum(week.done)}
              <Text variant="body" color={th.textSoft}>
                {' '}
                من {arNum(week.max)}
              </Text>
            </Text>
          </View>
          <Text variant="display" color={th.accent}>
            {pct(week.pct)}
          </Text>
        </View>
        <Bar pct={week.pct} height={12} />
        <View style={{ flexDirection: ROW, justifyContent: 'space-between', gap: 8 }}>
          <Stat icon="trophy-outline" label="أفضل يوم" value={best ? DAY_NAMES[fromKey(best.key).getDay()] : '—'} />
          <Stat icon="fire" label="أيام متتالية" value={run ? arNum(run) : '—'} />
        </View>
      </Card>

      {/* مخطط آخر ٦ أسابيع */}
      <Card style={{ gap: 10 }}>
        <Text variant="heading">آخر ٦ أسابيع</Text>
        <View style={{ flexDirection: ROW, alignItems: 'flex-end', gap: 8, height: 110 }}>
          {history
            .slice()
            .reverse() // الأحدث على اليمين
            .map((w) => {
              const active = w.start === start;
              return (
                <Pressable
                  key={w.start}
                  onPress={() => setStart(w.start)}
                  accessibilityRole="button"
                  accessibilityLabel={`أسبوع ${pct(w.pct)}`}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 4 }}
                >
                  <Text variant="tiny" color={th.textSoft} style={{ textAlign: 'center' }}>
                    {w.max ? arNum(Math.round(w.pct * 100)) : ''}
                  </Text>
                  <View
                    style={{
                      width: '70%',
                      height: Math.max(4, 70 * w.pct),
                      borderRadius: 6,
                      backgroundColor: active ? th.accent : th.primary,
                      opacity: w.max ? 1 : 0.25,
                    }}
                  />
                  <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>
                    {arNum(fromKey(w.start).getDate())}/{arNum(fromKey(w.start).getMonth() + 1)}
                  </Text>
                </Pressable>
              );
            })}
        </View>
      </Card>

      {/* الجدول كما في الورقة */}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {/* رأس الأيام */}
        <View
          style={{
            flexDirection: ROW,
            alignItems: 'center',
            paddingHorizontal: 10,
            paddingVertical: 8,
            backgroundColor: th.surfaceAlt,
          }}
        >
          <Text variant="small" color={th.textSoft} style={{ flex: 1 }}>
            المهمة
          </Text>
          {WEEK_ORDER.map((d) => {
            const k = days.find((x) => fromKey(x).getDay() === d);
            const isFri = d === 5;
            return (
              <View key={d} style={{ width: CELL, alignItems: 'center' }}>
                <Text
                  variant="tiny"
                  color={isFri ? th.accent : th.textSoft}
                  style={{ textAlign: 'center', fontSize: 10, fontFamily: isFri ? FONT.bold : FONT.regular }}
                  numberOfLines={1}
                >
                  {DAY_SHORT[d]}
                </Text>
                <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>
                  {arNum(fromKey(k).getDate())}
                </Text>
              </View>
            );
          })}
        </View>

        {rows.map((sec) => (
          <View key={sec.id}>
            <View
              style={{
                flexDirection: ROW,
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 6,
                backgroundColor: th.accentSoft,
              }}
            >
              <Icon name={sec.icon} size={15} color={th.accent} />
              <Text variant="small" color={th.accent} style={{ fontFamily: FONT.bold }}>
                {sec.title}
              </Text>
            </View>
            {sec.tasks.map((t) => (
              <View
                key={t.id}
                style={{
                  flexDirection: ROW,
                  alignItems: 'center',
                  paddingHorizontal: 10,
                  minHeight: 36,
                  borderBottomWidth: StyleSheet.hairlineWidth * 2,
                  borderBottomColor: th.border,
                }}
              >
                <Text variant="small" style={{ flex: 1, fontSize: 12.5, lineHeight: 18 }} numberOfLines={2}>
                  {t.title}
                </Text>
                {WEEK_ORDER.map((d) => {
                  const k = days.find((x) => fromKey(x).getDay() === d);
                  const applicable = isActiveOn(t, k);
                  const future = compareKeys(k, today) > 0;
                  const done = applicable && isDone(log, k, t.id);
                  const editable = applicable && !future && isCurrent;
                  return (
                    <Pressable
                      key={d}
                      disabled={!editable}
                      onPress={() => toggleDone(t.id, k)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: done, disabled: !editable }}
                      accessibilityLabel={`${t.title} ${DAY_NAMES[d]}`}
                      style={{ width: CELL, height: 34, alignItems: 'center', justifyContent: 'center' }}
                    >
                      {applicable ? (
                        <View
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 10,
                            borderWidth: 1.5,
                            borderColor: done ? th.primary : future ? th.border : th.textFaint,
                            backgroundColor: done ? th.primary : 'transparent',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {done ? <Icon name="check" size={13} color={th.onPrimary} /> : null}
                        </View>
                      ) : (
                        <View style={{ width: 8, height: 2, borderRadius: 1, backgroundColor: th.border }} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        ))}

        {/* الإجمالي لكل يوم */}
        <View
          style={{
            flexDirection: ROW,
            alignItems: 'center',
            paddingHorizontal: 10,
            paddingVertical: 8,
            backgroundColor: th.primarySoft,
          }}
        >
          <Text variant="small" color={th.primary} style={{ flex: 1, fontFamily: FONT.bold }}>
            الإجمالي
          </Text>
          {WEEK_ORDER.map((d) => {
            const k = days.find((x) => fromKey(x).getDay() === d);
            const s = week.days.find((x) => x.key === k);
            return (
              <View key={d} style={{ width: CELL, alignItems: 'center' }}>
                <Text variant="tiny" color={th.primary} style={{ textAlign: 'center', fontFamily: FONT.bold }}>
                  {s && s.max && compareKeys(k, today) <= 0 ? arNum(s.done) : '·'}
                </Text>
              </View>
            );
          })}
        </View>
      </Card>

      {!isCurrent ? (
        <Text variant="small" color={th.textFaint} style={{ textAlign: 'center' }}>
          الأسابيع السابقة للعرض فقط
        </Text>
      ) : null}
    </ScrollView>
  );
}

function NavBtn({ icon, onPress, disabled, label }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: th.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.3 : 1,
      }}
    >
      <Icon name={icon} size={24} />
    </Pressable>
  );
}

function Stat({ icon, label, value }) {
  const th = useTheme();
  return (
    <View
      style={{
        flex: 1,
        flexDirection: ROW,
        alignItems: 'center',
        gap: 8,
        backgroundColor: th.surfaceAlt,
        borderRadius: RADIUS.sm,
        padding: 10,
      }}
    >
      <Icon name={icon} size={20} color={th.accent} />
      <View style={{ alignItems: START }}>
        <Text variant="tiny" color={th.textSoft}>
          {label}
        </Text>
        <Text variant="heading">{value}</Text>
      </View>
    </View>
  );
}
