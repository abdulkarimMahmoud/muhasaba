import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import { useCloud } from '../../cloud/store';
import { useTheme } from '../../theme';
import { Text, Icon, Card, Button } from '../ui';
import ComposeSheet from './ComposeSheet';
import { ROW, START } from '../../rtl';
import { ROLE_LABEL, isLeader } from '../../lib/groups';
import { ago } from '../../lib/ago';
import { arNum } from '../../lib/dates';
import { confirmAction } from '../../lib/confirm';

/** رسائل التشجيع الواردة، وللمدير والنائب زر الإرسال */
export default function MessagesCard({ myId, myRole, seenAt }) {
  const th = useTheme();
  const messages = useCloud((s) => s.messages);
  const members = useCloud((s) => s.members);
  const deleteMessage = useCloud((s) => s.deleteMessage);
  const [all, setAll] = useState(false);
  const [compose, setCompose] = useState(false);
  const leader = isLeader(myRole);
  const shown = all ? messages.slice(0, 20) : messages.slice(0, 3);
  const nameOf = (id) => (members.find((m) => m.id === id) || {}).name || 'عضو';
  const roleOf = (id) => (members.find((m) => m.id === id) || {}).role || 'member';

  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
        <Icon name="message-text-outline" size={22} color={th.accent} />
        <Text variant="heading" style={{ flex: 1 }}>
          رسائل التشجيع
        </Text>
      </View>
      {messages.length ? (
        shown.map((m) => {
          const fresh = m.senderId !== myId && (!seenAt || m.createdAt > seenAt);
          const personal = !!m.toUser;
          return (
            <View
              key={m.id}
              style={{
                gap: 4,
                padding: 12,
                borderRadius: 14,
                backgroundColor: fresh ? th.accentSoft : th.surfaceAlt,
                alignItems: START,
              }}
            >
              <View style={{ flexDirection: ROW, alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text variant="small" style={{ fontFamily: 'Cairo_700Bold' }}>
                  {m.senderId === myId ? 'أنت' : nameOf(m.senderId)}
                </Text>
                <Text variant="tiny" color={th.accent}>
                  {ROLE_LABEL[roleOf(m.senderId)]}
                </Text>
                {personal ? (
                  <Text variant="tiny" color={th.primary}>
                    {m.toUser === myId ? '· إليك وحدك' : `· إلى ${nameOf(m.toUser)}`}
                  </Text>
                ) : null}
                <Text variant="tiny" color={th.textFaint}>
                  {ago(m.createdAt)}
                </Text>
                {fresh ? (
                  <Text variant="tiny" color={th.accent}>
                    جديدة
                  </Text>
                ) : null}
              </View>
              <Text variant="body">{m.body}</Text>
              {m.senderId === myId || myRole === 'owner' ? (
                <Pressable hitSlop={8} onPress={() => confirmAction('حذف الرسالة', 'تُحذف الرسالة عند الجميع.', 'حذف', () => deleteMessage(m.id), true)}>
                  <Text variant="tiny" color={th.textFaint}>
                    حذف
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        })
      ) : (
        <Text variant="small" color={th.textFaint}>
          {leader ? 'لم تُرسل رسائل بعد. شجّع أعضاء رفقتك بكلمة طيبة.' : 'لا رسائل بعد. إذا شجّعك المدير أو نائبه فستجد رسالته هنا.'}
        </Text>
      )}
      {messages.length > 3 ? (
        <Pressable onPress={() => setAll((v) => !v)} hitSlop={8}>
          <Text variant="small" color={th.primary}>
            {all ? 'عرض الأحدث فقط' : `عرض الكل (${arNum(messages.length)})`}
          </Text>
        </Pressable>
      ) : null}
      {leader ? <Button title="أرسل تشجيعًا للجميع" icon="send" kind="soft" onPress={() => setCompose(true)} /> : null}
      <ComposeSheet visible={compose} onClose={() => setCompose(false)} to={null} />
    </Card>
  );
}
