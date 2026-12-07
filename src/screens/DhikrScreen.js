import React, { useMemo, useState } from 'react';
import { Modal, View, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { useTheme, FONT, RADIUS } from '../theme';
import { Text, Icon, Card, Button } from '../components/ui';
import { ROW, START, TEXT_END } from '../rtl';
import { DHIKR, QURAN } from '../data/adhkar';
import { isDone } from '../lib/scoring';
import { arNum } from '../lib/dates';

/**
 * قارئ الأذكار: يعرض النص، وعدّاد باللمس لكل ذكر له عدد.
 * العدّاد مؤقت داخل الشاشة، أما اعتماد المهمة فيُسجَّل بزر «أتممتُ» أسفل الشاشة.
 */
export default function DhikrScreen({ visible, dhikrId, taskId, dayKey, onClose }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const log = useStore((s) => s.log);
  const toggleDone = useStore((s) => s.toggleDone);
  const [counts, setCounts] = useState({});
  const [big, setBig] = useState(false);

  const data = dhikrId ? DHIKR[dhikrId] : null;

  const countable = useMemo(() => {
    if (!data) return [];
    const out = [];
    data.sections.forEach((s, si) =>
      s.items.forEach((it, ii) => {
        if ((it.count || it.open) && !it.optional) out.push({ key: `${si}-${ii}`, need: it.open ? 1 : it.count });
      })
    );
    return out;
  }, [data]);

  if (!data) return null;
  const finished = countable.filter((c) => (counts[c.key] || 0) >= c.need).length;
  const done = taskId ? isDone(log, dayKey, taskId) : false;
  const scale = big ? 1.22 : 1;

  const tap = (key, need) =>
    setCounts((c) => ({ ...c, [key]: Math.min(need, (c[key] || 0) + 1) }));
  const reset = (key) => setCounts((c) => ({ ...c, [key]: 0 }));

  const handleClose = () => {
    setCounts({});
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <View style={{ flex: 1, backgroundColor: th.bg, paddingTop: insets.top }}>
        {/* الرأس */}
        <View
          style={{
            flexDirection: ROW,
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}
        >
          <Pressable
            onPress={handleClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="إغلاق"
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: th.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="close" size={22} />
          </Pressable>
          <View style={{ flex: 1, alignItems: START }}>
            <Text variant="title">{data.title}</Text>
            {countable.length ? (
              <Text variant="small" color={th.textSoft}>
                أُنجز {arNum(finished)} من {arNum(countable.length)}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => setBig((b) => !b)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="تكبير الخط"
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: big ? th.primarySoft : th.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="format-size" size={21} color={big ? th.primary : th.text} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}
          showsVerticalScrollIndicator={false}
        >
          {data.sections.map((sec, si) => (
            <View key={si} style={{ gap: 10 }}>
              {sec.heading ? (
                <Text variant="heading" color={th.accent} style={{ marginTop: si ? 8 : 0 }}>
                  {sec.heading}
                </Text>
              ) : null}
              {sec.hint ? (
                <Text variant="small" color={th.textSoft}>
                  {sec.hint}
                </Text>
              ) : null}

              {sec.items.map((it, ii) => {
                const key = `${si}-${ii}`;
                const have = counts[key] || 0;
                const counted = !!(it.count || it.open);
                const need = it.open ? 1 : it.count;
                const complete = counted ? have >= need : false;
                const body = (
                  <Card
                    style={{
                      gap: 10,
                      borderColor: complete ? th.primary : th.border,
                      backgroundColor: complete ? th.primarySoft : th.surface,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: ROW,
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      {counted ? (
                        <View
                          style={{
                            flexDirection: ROW,
                            alignItems: 'center',
                            gap: 6,
                            backgroundColor: complete ? th.primary : th.accentSoft,
                            borderRadius: 999,
                            paddingHorizontal: 12,
                            paddingVertical: 4,
                          }}
                        >
                          {complete ? <Icon name="check" size={16} color={th.onPrimary} /> : null}
                          <Text
                            variant="small"
                            color={complete ? th.onPrimary : th.accent}
                            style={{ fontFamily: FONT.bold }}
                          >
                            {it.open
                              ? have
                                ? arNum(have)
                                : 'اضغط للعدّ'
                              : it.count > 1
                              ? `${arNum(have)} من ${arNum(it.count)}`
                              : complete
                              ? 'تم'
                              : 'مرة واحدة'}
                          </Text>
                        </View>
                      ) : it.countLabel ? (
                        <Text variant="small" color={th.accent}>
                          {it.countLabel}
                        </Text>
                      ) : null}
                      <Text variant="tiny" color={th.textFaint} style={{ flex: 1, textAlign: TEXT_END }} numberOfLines={2}>
                        {it.source || ''}
                      </Text>
                    </View>
                    {counted && it.countLabel ? (
                      <Text variant="tiny" color={th.textSoft}>
                        {it.countLabel}
                      </Text>
                    ) : null}
                    <Text
                      color={th.text}
                      style={{
                        fontFamily: FONT.quran,
                        fontSize: 22 * scale,
                        lineHeight: 42 * scale,
                      }}
                    >
                      {it.text}
                    </Text>

                    {it.quran
                      ? it.quran.map((q) => (
                          <View
                            key={q}
                            style={{
                              backgroundColor: th.surfaceAlt,
                              borderRadius: RADIUS.sm,
                              padding: 10,
                              gap: 4,
                            }}
                          >
                            <Text variant="tiny" color={th.accent}>
                              {QURAN[q].title}
                            </Text>
                            <Text
                              style={{
                                fontFamily: FONT.quran,
                                fontSize: 21 * scale,
                                lineHeight: 40 * scale,
                              }}
                            >
                              {QURAN[q].text}
                            </Text>
                          </View>
                        ))
                      : null}

                    {it.note ? (
                      <Text variant="small" color={th.textSoft}>
                        {it.note}
                      </Text>
                    ) : null}

                  </Card>
                );

                return counted ? (
                  <Pressable
                    key={key}
                    onPress={() => tap(key, it.open ? Infinity : it.count)}
                    onLongPress={() => reset(key)}
                    accessibilityRole="button"
                    accessibilityHint="اضغط للعدّ، واضغط مطولًا للتصفير"
                  >
                    {body}
                  </Pressable>
                ) : (
                  <View key={key}>{body}</View>
                );
              })}

              {sec.notes
                ? sec.notes.map((n, i) => (
                    <Text key={i} variant="small" color={th.textSoft}>
                      {n}
                    </Text>
                  ))
                : null}
            </View>
          ))}

          {data.credit ? (
            <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>
              {data.credit}
            </Text>
          ) : null}
        </ScrollView>

        {/* زر الاعتماد */}
        {taskId ? (
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              padding: 14,
              paddingBottom: 14 + insets.bottom,
              backgroundColor: th.bg,
              borderTopWidth: 1,
              borderTopColor: th.border,
            }}
          >
            <Button
              title={done ? 'تمّ الاعتماد — اضغط للتراجع' : 'أتممتُ هذا الذكر'}
              icon={done ? 'check-circle' : 'check'}
              kind={done ? 'soft' : 'primary'}
              onPress={() => {
                toggleDone(taskId, dayKey);
                if (!done) handleClose();
              }}
            />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
