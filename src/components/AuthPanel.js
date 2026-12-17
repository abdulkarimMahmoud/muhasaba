import React, { useState } from 'react';
import { View, TextInput, Pressable } from 'react-native';
import { useCloud } from '../cloud/store';
import { useTheme, FONT, RADIUS } from '../theme';
import { Text, Button, Icon } from './ui';
import { TEXT_END, ROW } from '../rtl';

// حقل لاتيني (بريد/رمز/رابط): يُكتب من اليسار حتى يظهر صحيحًا
function LatinInput({ style, ...p }) {
  const th = useTheme();
  return (
    <TextInput
      placeholderTextColor={th.textFaint}
      autoCapitalize="none"
      autoCorrect={false}
      {...p}
      style={[
        {
          textAlign: TEXT_END,
          writingDirection: 'ltr',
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
        style,
      ]}
    />
  );
}
export { LatinInput };

/** دخول بريد: خطوتان (البريد ثم الرابط/الرمز) */
export default function AuthPanel() {
  const th = useTheme();
  const codeSentTo = useCloud((s) => s.codeSentTo);
  const busy = useCloud((s) => s.busy);
  const error = useCloud((s) => s.error);
  const signInWithGoogle = useCloud((s) => s.signInWithGoogle);
  const requestCode = useCloud((s) => s.requestCode);
  const confirmCode = useCloud((s) => s.confirmCode);
  const signInWithLink = useCloud((s) => s.signInWithLink);
  const backToEmail = useCloud((s) => s.backToEmail);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [link, setLink] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [showPaste, setShowPaste] = useState(false);

  if (!codeSentTo) {
    return (
      <View style={{ gap: 10 }}>
        <Button title="المتابعة باستخدام Google" icon="google" disabled={busy} onPress={signInWithGoogle} />
        <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center', marginVertical: 2 }}>أو سجّل بالبريد الإلكتروني</Text>
        <Text variant="small" color={th.textSoft}>
          بريدك الإلكتروني
        </Text>
        <LatinInput
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          onSubmitEditing={() => requestCode(email)}
          accessibilityLabel="البريد الإلكتروني"
        />
        <Button title="أرسل لي رابط الدخول" icon="email-outline" disabled={busy || !email.trim()} onPress={() => requestCode(email)} />
        {error ? (
          <Text variant="small" color={th.danger} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <Text variant="small" color={th.textSoft}>
        أرسلنا رسالة إلى {codeSentTo}. افتحها واضغط زر الدخول، وسيكمل التطبيق تلقائيًا. إن لم يكن التطبيق مثبّتًا على جهاز فتحته منه، عُد إليه أولًا ثم افتح الرابط من البريد، أو الصق الرابط هنا.
      </Text>

      {showPaste ? (
        <LatinInput
          value={link}
          onChangeText={setLink}
          placeholder="الصق رابط الدخول من البريد"
          autoComplete="off"
          multiline
          style={{ minHeight: 64, fontSize: 13, paddingTop: 10 }}
          accessibilityLabel="رابط الدخول"
        />
      ) : null}
      <Button
        title={showPaste ? 'دخول بالرابط' : 'دخلت؟ إن لم يعمل الرابط، الصقه هنا'}
        icon={showPaste ? 'login' : 'link-outline'}
        kind={showPaste ? 'primary' : 'soft'}
        disabled={busy || (showPaste && !link.trim())}
        onPress={() => {
          if (showPaste) signInWithLink(link);
          else setShowPaste(true);
        }}
      />

      {!showCode ? (
        <Button title="بدلًا من ذلك: لدي رمز من ٦ أرقام" kind="soft" icon="dialpad" onPress={() => setShowCode(true)} />
      ) : (
        <>
          <LatinInput
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
            placeholder="123456"
            keyboardType="number-pad"
            maxLength={8}
            textContentType="oneTimeCode"
            onSubmitEditing={() => confirmCode(code)}
            style={{ letterSpacing: 6, fontSize: 22, textAlign: 'center' }}
            accessibilityLabel="رمز التحقق"
          />
          <Button title="دخول بالرمز" icon="login" disabled={busy || code.length < 6} onPress={() => confirmCode(code)} />
        </>
      )}

      <Button
        title="تغيير البريد أو إعادة الإرسال"
        kind="soft"
        onPress={() => {
          setCode('');
          setLink('');
          setShowCode(false);
          setShowPaste(false);
          backToEmail();
        }}
      />

      {error ? (
        <Text variant="small" color={th.danger} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 6 }}>
        <Icon name="information-outline" size={15} color={th.textFaint} />
        <Text variant="tiny" color={th.textFaint} style={{ flex: 1 }}>
          ملاحظة: على الخطة المجانية قد يصل الرمز في بعض الحالات بدل الرابط. استعمل الزر المناسب.
        </Text>
      </View>
    </View>
  );
}
