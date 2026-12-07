import React, { useState } from 'react';
import { View, ScrollView, Pressable, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { useTheme, FONT, RADIUS } from '../theme';
import { Text, Icon, Card, Button } from '../components/ui';
import { ROW, START, textRTL } from '../rtl';
import { DEFAULT_TASKS } from '../data/tasks';
import { arNum } from '../lib/dates';
import { useCloud } from '../cloud/store';
import AuthPanel from '../components/AuthPanel';

export default function OnboardingScreen({ today }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const completeOnboarding = useStore((s) => s.completeOnboarding);
  const [name, setName] = useState('');
  const [preset, setPreset] = useState('light');
  const cloudMode = useCloud((s) => s.mode);
  const signedIn = useCloud((s) => s.status === 'signedIn');
  const [hasAccount, setHasAccount] = useState(false);

  const Option = ({ value, icon, title, body }) => {
    const active = preset === value;
    return (
      <Pressable
        onPress={() => setPreset(value)}
        accessibilityRole="radio"
        accessibilityState={{ selected: active }}
      >
        <Card
          style={{
            flexDirection: ROW,
            alignItems: 'center',
            gap: 12,
            borderWidth: 2,
            borderColor: active ? th.primary : th.border,
            backgroundColor: active ? th.primarySoft : th.surface,
          }}
        >
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: active ? th.primary : th.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={icon} size={22} color={active ? th.onPrimary : th.textSoft} />
          </View>
          <View style={{ flex: 1, alignItems: START }}>
            <Text variant="heading">{title}</Text>
            <Text variant="small" color={th.textSoft}>
              {body}
            </Text>
          </View>
          {active ? <Icon name="check-circle" size={24} color={th.primary} /> : null}
        </Card>
      </Pressable>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: th.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          padding: 20,
          paddingTop: 20 + insets.top,
          paddingBottom: 28 + insets.bottom,
          gap: 18,
          flexGrow: 1,
          justifyContent: 'center',
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: 'center', gap: 4 }}>
          <View
            style={{
              width: 84,
              height: 84,
              borderRadius: 24,
              backgroundColor: th.primary,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 6,
            }}
          >
            <Icon name="mosque" size={46} color={th.accentSoft} />
          </View>
          <Text variant="display" color={th.primary} style={{ textAlign: 'center' }}>
            محاسبة
          </Text>
          <Text variant="heading" color={th.accent} style={{ textAlign: 'center' }}>
            سنشدّ عضدك بأخيك
          </Text>
          <Text variant="small" color={th.textSoft} style={{ textAlign: 'center', marginTop: 6 }}>
            جدول محاسبة أسبوعي لعباداتك، يبدأ معك وحدك ثم يكبر برفيق يشدّ عضدك.
          </Text>
        </View>

        <View style={{ gap: 6 }}>
          <Text variant="small" color={th.textSoft}>
            ما اسمك؟
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="اكتب اسمك"
            placeholderTextColor={th.textFaint}
            style={[
              textRTL,
              {
                fontFamily: FONT.regular,
                fontSize: 17,
                color: th.text,
                backgroundColor: th.surface,
                borderWidth: 1,
                borderColor: th.border,
                borderRadius: RADIUS.sm,
                paddingHorizontal: 14,
                paddingVertical: 12,
              },
            ]}
          />
        </View>

        <View style={{ gap: 10 }}>
          <Text variant="small" color={th.textSoft}>
            من أين تبدأ؟
          </Text>
          <Option
            value="light"
            icon="feather"
            title="بداية خفيفة"
            body="الصلوات الخمس على وقتها + أذكار الصباح والمساء. وتزيد لاحقًا."
          />
          <Option
            value="full"
            icon="format-list-checks"
            title="الجدول كاملًا"
            body={`كل مهام ورقة المحاسبة الأسبوعية (${arNum(DEFAULT_TASKS.length)} مهمة) مع صيام الأيام البيض.`}
          />
        </View>

        <Button
          title="ابدأ"
          icon="arrow-left"
          onPress={() => completeOnboarding({ name, preset, today })}
        />

        {cloudMode !== 'off' ? (
          signedIn ? (
            <Text variant="small" color={th.textSoft} style={{ textAlign: 'center' }}>
              تم تسجيل دخولك. أكمل البداية وستُحفظ بياناتك في حسابك.
            </Text>
          ) : hasAccount ? (
            <Card style={{ gap: 10 }}>
              <Text variant="heading">استرجاع من حسابي</Text>
              <Text variant="small" color={th.textSoft}>
                سجّل الدخول بالبريد وسنسترجع بياناتك المحفوظة تلقائيًا.
              </Text>
              <AuthPanel />
            </Card>
          ) : (
            <Pressable onPress={() => setHasAccount(true)} accessibilityRole="button" hitSlop={8}>
              <Text variant="body" color={th.primary} style={{ textAlign: 'center' }}>
                لدي حساب في محاسبة
              </Text>
            </Pressable>
          )
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
