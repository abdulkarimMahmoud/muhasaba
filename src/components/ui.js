import React from 'react';
import { Text as RNText, View, Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme, FONT, RADIUS } from '../theme';
import { useStore } from '../store';
import { ROW, START, textRTL } from '../rtl';

const SIZES = {
  display: { fontSize: 30, lineHeight: 46, fontFamily: FONT.bold },
  title: { fontSize: 20, lineHeight: 32, fontFamily: FONT.bold },
  heading: { fontSize: 16, lineHeight: 26, fontFamily: FONT.semi },
  body: { fontSize: 15, lineHeight: 24, fontFamily: FONT.regular },
  small: { fontSize: 13, lineHeight: 20, fontFamily: FONT.regular },
  tiny: { fontSize: 11, lineHeight: 16, fontFamily: FONT.regular },
};

/** نص عربي: يمين، RTL، خط Cairo */
export function Text({ variant = 'body', color, style, children, ...rest }) {
  const th = useTheme();
  return (
    <RNText
      {...rest}
      style={[textRTL, SIZES[variant], { color: color || th.text }, style]}
    >
      {children}
    </RNText>
  );
}

export function Icon({ name, size = 22, color, style }) {
  const th = useTheme();
  return <MaterialCommunityIcons name={name} size={size} color={color || th.text} style={style} />;
}

export function Card({ style, children }) {
  const th = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: th.surface,
          borderRadius: RADIUS.md,
          borderWidth: StyleSheet.hairlineWidth * 2,
          borderColor: th.border,
          padding: 14,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', icon, style, disabled }) {
  const th = useTheme();
  const bg = kind === 'primary' ? th.primary : kind === 'danger' ? th.danger : th.surfaceAlt;
  const fg = kind === 'soft' ? th.text : th.onPrimary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          flexDirection: ROW,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: bg,
          borderRadius: RADIUS.md,
          paddingVertical: 12,
          paddingHorizontal: 18,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <Text variant="heading" color={fg}>
        {title}
      </Text>
    </Pressable>
  );
}

/** شريط تقدّم أفقي، يمتلئ من اليمين */
export function Bar({ pct, height = 10, color, track, style }) {
  const th = useTheme();
  return (
    <View
      style={[
        {
          height,
          borderRadius: height,
          backgroundColor: track || th.surfaceAlt,
          overflow: 'hidden',
          alignItems: START,
        },
        style,
      ]}
    >
      <View
        style={{
          height: '100%',
          width: `${Math.max(0, Math.min(1, pct)) * 100}%`,
          backgroundColor: color || th.primary,
          borderRadius: height,
        }}
      />
    </View>
  );
}

/** مفتاح اختيار بين عدة خيارات (segmented) */
export function Segmented({ options, value, onChange }) {
  const th = useTheme();
  return (
    <View
      style={{
        flexDirection: ROW,
        backgroundColor: th.surfaceAlt,
        borderRadius: RADIUS.sm + 2,
        padding: 3,
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 9,
              borderRadius: RADIUS.sm,
              backgroundColor: active ? th.surface : 'transparent',
              flexDirection: ROW,
              justifyContent: 'center',
              gap: 6,
            }}
          >
            {o.icon ? (
              <Icon name={o.icon} size={17} color={active ? th.primary : th.textSoft} />
            ) : null}
            <Text variant="small" color={active ? th.primary : th.textSoft} style={{ fontFamily: active ? FONT.bold : FONT.regular }}>
              {o.label}
            </Text>
            {o.badge ? (
              <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: th.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                <Text variant="tiny" color="#fff" style={{ textAlign: 'center', lineHeight: 15 }}>{o.badge}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, active, onPress, style }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={[
        {
          paddingVertical: 7,
          paddingHorizontal: 13,
          borderRadius: 999,
          backgroundColor: active ? th.primary : th.surfaceAlt,
        },
        style,
      ]}
    >
      <Text variant="small" color={active ? th.onPrimary : th.textSoft}>
        {label}
      </Text>
    </Pressable>
  );
}

/** زر تبديل المظهر بين النهاري والليلي (يوضع أعلى اليسار) */
export function ThemeToggle() {
  const th = useTheme();
  const setTheme = useStore((s) => s.setTheme);
  const dark = th.mode === 'dark';
  return (
    <Pressable
      onPress={() => setTheme(dark ? 'light' : 'dark')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={dark ? 'التبديل إلى المظهر النهاري' : 'التبديل إلى المظهر الليلي'}
      style={({ pressed }) => ({
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: th.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={dark ? 'white-balance-sunny' : 'weather-night'} size={23} color={th.accent} />
    </Pressable>
  );
}

/** رأس الشاشة: العنوان على اليمين وزر المظهر على اليسار */
export function ScreenHeader({ kicker, title }) {
  const th = useTheme();
  return (
    <View style={{ flexDirection: ROW, alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, alignItems: START }}>
        <Text variant="small" color={th.textSoft}>
          {kicker}
        </Text>
        <Text variant="display" style={{ marginTop: -4 }}>
          {title}
        </Text>
      </View>
      <ThemeToggle />
    </View>
  );
}
