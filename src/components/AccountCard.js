import React from 'react';
import { View } from 'react-native';
import { useCloud } from '../cloud/store';
import { useTheme } from '../theme';
import { Text, Icon, Card, Button } from './ui';
import { ROW, START } from '../rtl';
import { confirmAction } from '../lib/confirm';
import { arNum } from '../lib/dates';

function timeAgo(iso) {
  if (!iso) return 'لم تتم بعد في هذه الجلسة';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 2) return 'الآن';
  if (mins < 60) return `قبل ${arNum(mins)} دقيقة`;
  return `قبل ${arNum(Math.round(mins / 60))} ساعة`;
}

/** بطاقة الحساب في الإعدادات. لا تظهر إن لم تُفعَّل السحابة في هذه النسخة */
export default function AccountCard({ onGoCompanion }) {
  const th = useTheme();
  const mode = useCloud((s) => s.mode);
  const status = useCloud((s) => s.status);
  const session = useCloud((s) => s.session);
  const lastSyncAt = useCloud((s) => s.lastSyncAt);
  const busy = useCloud((s) => s.busy);
  const error = useCloud((s) => s.error);
  const syncNow = useCloud((s) => s.syncNow);
  const signOut = useCloud((s) => s.signOut);
  if (mode === 'off' || status === 'loading') return null;

  if (status !== 'signedIn') {
    return (
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
          <Icon name="cloud-outline" size={20} color={th.accent} />
          <Text variant="heading">الحساب والنسخ الاحتياطي</Text>
        </View>
        <Text variant="small" color={th.textSoft}>
          سجّل بالبريد لتحفظ بياناتك في السحابة وتسترجعها على أي جهاز، وتربط رفيقك.
        </Text>
        <Button title="تسجيل الدخول" icon="login" kind="soft" onPress={onGoCompanion} />
      </Card>
    );
  }

  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
        <Icon name="cloud-check-outline" size={20} color={th.primary} />
        <Text variant="heading">حسابي</Text>
      </View>
      <View style={{ alignItems: START }}>
        <Text variant="small" style={{ writingDirection: 'ltr' }} selectable>
          {session?.email}
        </Text>
        <Text variant="tiny" color={th.textSoft}>
          آخر مزامنة: {timeAgo(lastSyncAt)}. تُحفظ بياناتك تلقائيًا بعد كل تغيير.
        </Text>
      </View>
      {error ? (
        <Text variant="small" color={th.danger}>
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: ROW, gap: 10 }}>
        <Button title="مزامنة الآن" icon="cloud-sync-outline" kind="soft" style={{ flex: 1 }} disabled={busy} onPress={() => syncNow()} />
        <Button
          title="تسجيل الخروج"
          icon="logout"
          kind="soft"
          style={{ flex: 1 }}
          disabled={busy}
          onPress={() => confirmAction('تسجيل الخروج', 'تبقى بياناتك على هذا الجهاز وفي حسابك، ويتوقف الرفع والمتابعة حتى تدخل من جديد.', 'خروج', signOut)}
        />
      </View>
    </Card>
  );
}
