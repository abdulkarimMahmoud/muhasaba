import React, { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, Pressable, Share, Platform, ActivityIndicator, TextInput } from 'react-native';
import { useCloud } from '../cloud/store';
import { useTheme, FONT } from '../theme';
import { Text, Icon, Card, Button, Bar, ScreenHeader, Segmented } from '../components/ui';
import AuthPanel, { LatinInput } from '../components/AuthPanel';
import { ROW, START } from '../rtl';
import { arNum } from '../lib/dates';
import { confirmAction } from '../lib/confirm';

const CHEERS = ['أحسنت!', 'واصل التقدم', 'معًا نكمل'];
const pctText = (p) => (p == null ? '—' : `${arNum(Math.round(p * 100))}٪`);

export default function CompanionScreen() {
  const th = useTheme();
  const mode = useCloud((s) => s.mode);
  const status = useCloud((s) => s.status);
  const pendingChoice = useCloud((s) => s.pendingChoice);
  const group = useCloud((s) => s.group);
  const refreshCompanion = useCloud((s) => s.refreshCompanion);

  useEffect(() => {
    if (status !== 'signedIn') return undefined;
    refreshCompanion();
    const t = setInterval(refreshCompanion, 60000);
    return () => clearInterval(t);
  }, [status, refreshCompanion]);

  let body;
  if (mode === 'off') body = <CloudOff />;
  else if (status === 'loading') body = <ActivityIndicator color={th.primary} style={{ marginTop: 40 }} />;
  else if (status === 'signedOut') body = <SignedOut />;
  else if (pendingChoice) body = <ChoiceCard />;
  else if (!group) body = <GroupSetup />;
  else body = <GroupDashboard />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30, gap: 14 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ScreenHeader kicker="رفاق يشدّ بعضهم بعضًا" title="الرفاق" />
      {body}
    </ScrollView>
  );
}

function Intro() {
  const th = useTheme();
  return (
    <Card style={{ gap: 6, backgroundColor: th.accentSoft, borderColor: th.accentSoft }}>
      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
        <Icon name="account-group-outline" size={22} color={th.accent} />
        <Text variant="heading" color={th.accent}>تقدّموا معًا</Text>
      </View>
      <Text variant="small">شارك رفاقك نسبة الإنجاز والتقدّم فقط؛ تفاصيل عباداتك ومهامك تبقى خاصة بك. لا حدّ لعدد أعضاء المجموعة.</Text>
    </Card>
  );
}

function CloudOff() {
  const th = useTheme();
  return (
    <>
      <Intro />
      <Card style={{ gap: 8, alignItems: START }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
          <Icon name="cloud-off-outline" size={22} color={th.textSoft} />
          <Text variant="heading">الحساب غير مفعّل في هذه النسخة</Text>
        </View>
        <Text variant="small" color={th.textSoft}>تعمل المحاسبة محليًا. يلزم الاتصال بالخدمة السحابية لاستخدام مجموعات الرفاق.</Text>
      </Card>
    </>
  );
}

function SignedOut() {
  const th = useTheme();
  return (
    <>
      <Intro />
      <Card style={{ gap: 10 }}>
        <Text variant="heading">سجّل الدخول</Text>
        <Text variant="small" color={th.textSoft}>أنشئ مجموعة أو انضم إلى رفاقك باستخدام رمز الدعوة.</Text>
        <AuthPanel />
      </Card>
    </>
  );
}

function ChoiceCard() {
  const th = useTheme();
  const resolveChoice = useCloud((s) => s.resolveChoice);
  const busy = useCloud((s) => s.busy);
  const updatedAt = useCloud((s) => s.pendingChoice?.updatedAt);
  return (
    <Card style={{ gap: 10 }}>
      <Text variant="heading">وجدنا بيانات محفوظة في حسابك</Text>
      <Text variant="small" color={th.textSoft}>{updatedAt ? `آخر تحديث: ${updatedAt}` : 'اختر النسخة التي تريد الاحتفاظ بها.'}</Text>
      <Button title="استرجاع النسخة المحفوظة" icon="cloud-download-outline" disabled={busy} onPress={() => confirmAction('استرجاع النسخة المحفوظة', 'ستحلّ نسخة الحساب محل بيانات هذا الجهاز.', 'استرجاع', () => resolveChoice('restore'), true)} />
      <Button title="رفع بيانات هذا الجهاز" kind="soft" icon="cloud-upload-outline" disabled={busy} onPress={() => confirmAction('رفع بيانات هذا الجهاز', 'ستحلّ بيانات الجهاز محل النسخة المحفوظة.', 'رفع', () => resolveChoice('upload'), true)} />
    </Card>
  );
}

function GroupSetup() {
  const th = useTheme();
  const profile = useCloud((s) => s.profile);
  const error = useCloud((s) => s.error);
  const busy = useCloud((s) => s.busy);
  const createGroup = useCloud((s) => s.createGroup);
  const joinGroup = useCloud((s) => s.joinGroup);
  const [code, setCode] = useState('');
  return (
    <>
      <Intro />
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
          <Icon name="account-multiple-plus-outline" color={th.primary} />
          <Text variant="heading">ابدأ مجموعة</Text>
        </View>
        <Text variant="small" color={th.textSoft}>أنشئ مجموعة «رفاق الخير» ثم شارك رمزها؛ يستطيع أصدقاؤك الانضمام، حتى ٢٥ عضوًا أو أكثر.</Text>
        <Button title="إنشاء مجموعة" icon="account-group" disabled={busy} onPress={createGroup} />
      </Card>
      <Card style={{ gap: 10 }}>
        <Text variant="heading">لديك رمز دعوة؟</Text>
        <Text variant="small" color={th.textSoft}>أدخل رمز المجموعة للانضمام إليها.</Text>
        <LatinInput value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} placeholder="ABCD2345" maxLength={8} style={{ letterSpacing: 4, textAlign: 'center', fontSize: 20 }} onSubmitEditing={() => code.length >= 6 && joinGroup(code)} accessibilityLabel="رمز المجموعة" />
        <Button title="انضم إلى المجموعة" icon="account-multiple-plus" disabled={busy || code.length < 6} onPress={async () => (await joinGroup(code)) && setCode('')} />
        {error ? <Text variant="small" color={th.danger}>{error}</Text> : null}
      </Card>
      {profile?.groupId ? <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>جارٍ تحميل المجموعة…</Text> : null}
    </>
  );
}

function GroupDashboard() {
  const th = useTheme();
  const group = useCloud((s) => s.group);
  const members = useCloud((s) => s.groupMembers);
  const cheers = useCloud((s) => s.groupCheers);
  const busy = useCloud((s) => s.busy);
  const refresh = useCloud((s) => s.refreshCompanion);
  const leaveGroup = useCloud((s) => s.leaveGroup);
  const [period, setPeriod] = useState('today');
  const [cheerTarget, setCheerTarget] = useState(null);
  const [sent, setSent] = useState('');
  const sendCheer = useCloud((s) => s.sendCheer);
  const myId = useCloud((s) => s.session?.userId);

  const ranked = useMemo(() => members.map((m) => ({ ...m, pct: period === 'today' ? m.summary?.todayPct : m.summary?.weekPct }))
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || a.name.localeCompare(b.name, 'ar')), [members, period]);
  const valid = ranked.filter((m) => m.pct != null);
  const average = valid.length ? valid.reduce((sum, m) => sum + m.pct, 0) / valid.length : null;
  const nameById = Object.fromEntries(members.map((m) => [m.id, m.name || 'رفيق']));

  const shareInvite = async () => {
    const inviteUrl = `muhasaba://join?code=${encodeURIComponent(group.inviteCode)}`;
    const message = `انضم إلى مجموعة «${group.name || 'رفاق الخير'}» في تطبيق محاسبة. اضغط الرابط للانضمام تلقائيًا بعد تسجيل الدخول، أو أدخل الرمز ${group.inviteCode} داخل التطبيق:\n${inviteUrl}`;
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(message);
      else await Share.share({ message });
      setSent('تم تجهيز دعوة المجموعة للمشاركة');
    } catch { /* أُغلقت نافذة المشاركة */ }
  };
  const doCheer = async (memberId, message) => {
    if (await sendCheer(memberId, message)) {
      setCheerTarget(null);
      setSent('أُرسلت رسالة التشجيع');
    }
  };

  return (
    <>
      <Card style={{ gap: 12, borderColor: th.primary, borderWidth: 1 }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 10 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: th.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="account-group" size={24} color={th.primary} /></View>
          <View style={{ flex: 1, alignItems: START }}>
            <Text variant="heading">{group.name || 'رفاق الخير'}</Text>
            <Text variant="tiny" color={th.textSoft}>{arNum(members.length)} عضوًا · لا حدّ لعدد الرفاق</Text>
          </View>
          <Pressable onPress={shareInvite} accessibilityRole="button" accessibilityLabel="مشاركة دعوة المجموعة" style={{ padding: 9, borderRadius: 12, backgroundColor: th.primarySoft }}><Icon name="share-variant" color={th.primary} /></Pressable>
        </View>
        <Button title="دعوة رفيق جديد" icon="account-plus-outline" kind="soft" onPress={shareInvite} />
        <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>رمز الدعوة: {group.inviteCode}</Text>
      </Card>

      <Card style={{ gap: 12 }}>
        <Segmented options={[{ value: 'today', label: 'اليوم' }, { value: 'week', label: 'هذا الأسبوع' }]} value={period} onChange={setPeriod} />
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 14 }}>
          <View style={{ width: 80, height: 80, borderRadius: 40, borderWidth: 7, borderColor: th.primary, alignItems: 'center', justifyContent: 'center', backgroundColor: th.primarySoft }}>
            <Text variant="heading" color={th.primary}>{pctText(average)}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="heading">تقدّم المجموعة</Text>
            <Text variant="small" color={th.textSoft}>متوسط إنجاز {arNum(valid.length)} من {arNum(members.length)} رفاق</Text>
            <Bar pct={average || 0} height={9} />
          </View>
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 7 }}>
          <Icon name="trophy-outline" color={th.accent} />
          <Text variant="heading" style={{ flex: 1 }}>الترتيب التنافسي</Text>
          <Text variant="tiny" color={th.textSoft}>{period === 'today' ? 'اليوم' : 'الأسبوع'}</Text>
        </View>
        {ranked.map((member, i) => (
          <View key={member.id} style={{ borderTopWidth: i ? 1 : 0, borderColor: th.border, paddingTop: i ? 10 : 0, gap: 7 }}>
            <View style={{ flexDirection: ROW, alignItems: 'center', gap: 9 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: i < 3 ? th.accentSoft : th.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="small" color={i < 3 ? th.accent : th.textSoft}>{arNum(i + 1)}</Text>
              </View>
              <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>{member.id === myId ? `${member.name || 'أنت'} (أنت)` : member.name || 'رفيق'}</Text>
              <Text variant="heading" color={i === 0 ? th.accent : th.primary}>{pctText(member.pct)}</Text>
              {member.id !== myId ? <Pressable onPress={() => { setCheerTarget(cheerTarget === member.id ? null : member.id); setSent(''); }} accessibilityRole="button" accessibilityLabel={`شجّع ${member.name || 'رفيق'}`} style={{ padding: 7, borderRadius: 10, backgroundColor: th.primarySoft }}><Icon name="heart-plus-outline" size={19} color={th.primary} /></Pressable> : null}
            </View>
            <Bar pct={member.pct || 0} height={7} color={i === 0 ? th.accent : th.primary} />
            {cheerTarget === member.id ? (
              <View style={{ flexDirection: ROW, flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                {CHEERS.map((message) => <Pressable key={message} onPress={() => doCheer(member.id, message)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: th.accentSoft }}><Text variant="tiny" color={th.text}>{message}</Text></Pressable>)}
              </View>
            ) : null}
          </View>
        ))}
        {!ranked.length ? <Text variant="small" color={th.textSoft}>لا يوجد أعضاء بعد.</Text> : null}
      </Card>

      <PracticeProposals />

      {cheers.length ? (
        <Card style={{ gap: 8 }}>
          <Text variant="heading">رسائل تشجيع من الرفاق</Text>
          {cheers.slice(0, 4).map((c) => <Text key={c.id} variant="small" color={th.textSoft}>{nameById[c.from_user] || 'رفيق'} إلى {nameById[c.to_user] || 'رفيق'}: «{c.message}»</Text>)}
        </Card>
      ) : null}
      {sent ? <Text variant="small" color={th.primary} style={{ textAlign: 'center' }}>{sent}</Text> : null}
      <View style={{ flexDirection: ROW, gap: 10 }}>
        <Button title="تحديث" icon="refresh" kind="soft" style={{ flex: 1 }} disabled={busy} onPress={refresh} />
        <Button title="مغادرة المجموعة" icon="logout" kind="soft" style={{ flex: 1 }} disabled={busy} onPress={() => confirmAction('مغادرة المجموعة', 'لن تظهر لك نسب أعضاء المجموعة بعد المغادرة.', 'مغادرة', leaveGroup, true)} />
      </View>
    </>
  );
}

function PracticeProposals() {
  const th = useTheme();
  const group = useCloud((s) => s.group);
  const members = useCloud((s) => s.groupMembers);
  const proposals = group?.practices || [];
  const busy = useCloud((s) => s.busy);
  const propose = useCloud((s) => s.proposePractice);
  const vote = useCloud((s) => s.votePractice);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    const value = title.trim();
    if (!value || value.length > 60) { setError('اكتب اسم العبادة (حتى ٦٠ حرفًا).'); return; }
    setError('');
    if (await propose(value)) setTitle('');
  };
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 7 }}>
        <Icon name="lightbulb-on-outline" color={th.accent} />
        <Text variant="heading">اقتراح عبادة جديدة</Text>
      </View>
      <Text variant="small" color={th.textSoft}>لا تُضاف إلى عبادات المجموعة إلا بعد موافقة كل الأعضاء.</Text>
      <TextInput value={title} onChangeText={(v) => { setTitle(v); setError(''); }} placeholder="اكتب اسم العبادة المقترحة" placeholderTextColor={th.textFaint} maxLength={60} style={{ color: th.text, backgroundColor: th.surfaceAlt, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontFamily: FONT.regular, textAlign: 'right', writingDirection: 'rtl', minHeight: 46 }} accessibilityLabel="اسم العبادة المقترحة" />
      <Button title="إرسال للتصويت" icon="send-outline" kind="soft" disabled={busy || !title.trim()} onPress={submit} />
      {error ? <Text variant="tiny" color={th.danger}>{error}</Text> : null}
      {proposals.map((p) => {
        const decided = p.status !== 'pending';
        const statusText = p.status === 'approved' ? 'وافق الجميع · أُضيفت إلى مهامك' : p.status === 'rejected' ? 'لم تحصل على موافقة الجميع' : `بانتظار موافقة الجميع · ${arNum(p.yes)} من ${arNum(members.length)} وافقوا`;
        return (
          <View key={p.id} style={{ borderTopWidth: 1, borderColor: th.border, paddingTop: 9, gap: 7 }}>
            <Text variant="body">{p.title}</Text>
            <Text variant="tiny" color={p.status === 'approved' ? th.primary : p.status === 'rejected' ? th.danger : th.accent}>{statusText}</Text>
            {!decided && p.myVote == null ? (
              <View style={{ flexDirection: ROW, gap: 8 }}>
                <Button title="أوافق" icon="check" style={{ flex: 1 }} disabled={busy} onPress={() => vote(p.id, true)} />
                <Button title="لا أوافق" icon="close" kind="soft" style={{ flex: 1 }} disabled={busy} onPress={() => vote(p.id, false)} />
              </View>
            ) : null}
            {!decided && p.myVote != null ? <Text variant="tiny" color={th.textSoft}>صوّتَّ {p.myVote ? 'بالموافقة' : 'بعدم الموافقة'}؛ بانتظار بقية الرفاق.</Text> : null}
          </View>
        );
      })}
    </Card>
  );
}
