import React from 'react';
import { View, TextInput } from 'react-native';
import { useTheme, FONT, RADIUS } from '../theme';
import { Text, Chip } from './ui';
import { ROW, textRTL } from '../rtl';
import { SECTIONS } from '../data/tasks';
import { WEEK_ORDER, DAY_NAMES, arNum } from '../lib/dates';

export const EMPTY_TASK = { title: '', weight: 2, days: [0, 1, 2, 3, 4, 5, 6], section: 'adhkar' };
export const taskFormValid = (v) => v.title.trim().length > 0 && v.days.length > 0;

/** حقول مهمة جديدة: الاسم والوزن والأيام والقسم. تُستعمل للمهمة الخاصة ولاقتراح عبادة على الرفقة */
export default function TaskForm({ value, onChange, placeholder = 'مثال: صلة رحم' }) {
  const th = useTheme();
  const set = (patch) => onChange({ ...value, ...patch });
  const toggleDay = (d) => set({ days: value.days.includes(d) ? value.days.filter((x) => x !== d) : [...value.days, d] });
  return (
    <>
      <View style={{ gap: 6 }}>
        <Text variant="small" color={th.textSoft}>
          اسم العبادة
        </Text>
        <TextInput
          value={value.title}
          onChangeText={(title) => set({ title })}
          placeholder={placeholder}
          placeholderTextColor={th.textFaint}
          maxLength={80}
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
            <Chip key={w} label={arNum(w)} active={w === value.weight} onPress={() => set({ weight: w })} style={{ flex: 1, alignItems: 'center' }} />
          ))}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Text variant="small" color={th.textSoft}>
          الأيام
        </Text>
        <View style={{ flexDirection: ROW, flexWrap: 'wrap', gap: 8 }}>
          {WEEK_ORDER.map((d) => (
            <Chip key={d} label={DAY_NAMES[d]} active={value.days.includes(d)} onPress={() => toggleDay(d)} />
          ))}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Text variant="small" color={th.textSoft}>
          القسم
        </Text>
        <View style={{ flexDirection: ROW, flexWrap: 'wrap', gap: 8 }}>
          {SECTIONS.map((s) => (
            <Chip key={s.id} label={s.title} active={s.id === value.section} onPress={() => set({ section: s.id })} />
          ))}
        </View>
      </View>
    </>
  );
}
