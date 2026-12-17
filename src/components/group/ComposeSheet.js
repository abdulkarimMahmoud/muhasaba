import React, { useState } from 'react';
import { View, TextInput } from 'react-native';
import { useCloud } from '../../cloud/store';
import { useTheme, FONT, RADIUS } from '../../theme';
import { Text, Button, Chip } from '../ui';
import Sheet from '../Sheet';
import { ROW, textRTL } from '../../rtl';
import { ENCOURAGEMENTS, PERSONAL_ENCOURAGEMENTS, MAX_MESSAGE_LEN, fillName } from '../../lib/groups';
import { arNum } from '../../lib/dates';

/** رسالة تشجيع من المدير أو النائب: لجميع الأعضاء (to=null) أو لعضو بعينه */
export default function ComposeSheet({ visible, onClose, to }) {
  const th = useTheme();
  const sendMessage = useCloud((s) => s.sendMessage);
  const busy = useCloud((s) => s.busy);
  const error = useCloud((s) => s.error);
  const clearError = useCloud((s) => s.clearError);
  const [text, setText] = useState('');
  const templates = to ? PERSONAL_ENCOURAGEMENTS : ENCOURAGEMENTS;
  const valid = text.trim().length > 0 && text.length <= MAX_MESSAGE_LEN;

  const close = () => {
    clearError();
    onClose();
  };
  const send = async () => {
    if (await sendMessage(to ? to.id : null, text.trim())) {
      setText('');
      onClose();
    }
  };

  return (
    <Sheet visible={visible} onClose={close} title={to ? `تشجيع ${to.name || 'عضو'}` : 'تشجيع لكل الرفقة'}>
      <Text variant="small" color={th.textSoft}>
        {to ? 'تصل الرسالة إليه وحده داخل التطبيق.' : 'تظهر الرسالة لجميع الأعضاء داخل التطبيق.'} اختر رسالة جاهزة أو اكتب بنفسك.
      </Text>
      <View style={{ gap: 8 }}>
        {templates.map((t) => (
          <Chip key={t.id} label={fillName(t.text, to && to.name)} onPress={() => setText(fillName(t.text, to && to.name))} style={{ borderRadius: 14, paddingVertical: 9 }} />
        ))}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="اكتب رسالة تشجيع"
        placeholderTextColor={th.textFaint}
        multiline
        maxLength={MAX_MESSAGE_LEN}
        accessibilityLabel="نص الرسالة"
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
            minHeight: 96,
            textAlignVertical: 'top',
          },
        ]}
      />
      <View style={{ flexDirection: ROW, justifyContent: 'space-between' }}>
        <Text variant="tiny" color={th.textFaint}>
          {`${arNum(text.length)} من ${arNum(MAX_MESSAGE_LEN)}`}
        </Text>
      </View>
      {error ? (
        <Text variant="small" color={th.danger}>
          {error}
        </Text>
      ) : null}
      <Button title="إرسال" icon="send" disabled={busy || !valid} onPress={send} />
    </Sheet>
  );
}
