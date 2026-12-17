import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme';
import { Text, Icon } from '../ui';
import { ROW } from '../../rtl';
import { DAY_SHORT, dow, arNum } from '../../lib/dates';
import { pctText } from '../../lib/labels';

function heatIndex(p) {
  if (p == null) return 0;
  if (p < 0.25) return 1;
  if (p < 0.5) return 2;
  if (p < 0.75) return 3;
  return 4;
}

export function HeatRow({ summary, today }) {
  const th = useTheme();
  return (
    <View style={{ flexDirection: ROW, gap: 5 }}>
      {summary.perDay.map((d) => {
        const idx = d.future ? 0 : heatIndex(d.pct);
        const isToday = d.key === today;
        return (
          <View key={d.key} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <View
              style={{
                width: '100%',
                height: 40,
                borderRadius: 10,
                backgroundColor: th.heat[idx],
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: isToday ? 2 : 0,
                borderColor: th.accent,
                opacity: d.future ? 0.45 : 1,
              }}
              accessibilityLabel={`${DAY_SHORT[dow(d.key)]} ${d.future ? 'لم يأتِ بعد' : pctText(d.pct)}`}
            >
              <Text variant="tiny" color={idx >= 3 ? th.onPrimary : th.text} style={{ textAlign: 'center' }}>
                {d.future ? '' : d.pct == null ? '—' : arNum(Math.round(d.pct * 100))}
              </Text>
            </View>
            <Text variant="tiny" color={th.textSoft} style={{ textAlign: 'center' }}>
              {DAY_SHORT[dow(d.key)]}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function Stat({ icon, value, label, color }) {
  const th = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2, backgroundColor: th.surfaceAlt, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6 }}>
      <Icon name={icon} size={20} color={color || th.accent} />
      <Text variant="title" style={{ textAlign: 'center' }}>
        {value}
      </Text>
      <Text variant="tiny" color={th.textSoft} style={{ textAlign: 'center' }}>
        {label}
      </Text>
    </View>
  );
}
