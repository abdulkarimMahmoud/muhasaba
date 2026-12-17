import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView, Share, Platform, ActivityIndicator, TextInput } from 'react-native';
import { useStore } from '../store';
import { useCloud } from '../cloud/store';
import { buildDailyRows, summarizeCompanion } from '../cloud/sync';
import { useTheme, FONT } from '../theme';
import { Text, Icon, Card, Button, Segmented, ScreenHeader } from '../components/ui';
import AuthPanel, { LatinInput } from '../components/AuthPanel';
import MessagesCard from '../components/group/MessagesCard';
import SuggestionsCard from '../components/group/SuggestionsCard';
import MembersCard from '../components/group/MembersCard';
import Sheet from '../components/Sheet';
import { ROW, START, textRTL } from '../rtl';
import { arNum } from '../lib/dates';
import { ago } from '../lib/ago';
import { MAX_MEMBERS, ROLE_LABEL, pendingParts } from '../lib/groups';
import { confirmAction } from '../lib/confirm';

export default function CompanionScreen({ today }) {
  const th = useTheme();
  const mode = useCloud((s) => s.mode);
  const status = useCloud((s) => s.status);
  const pendingChoice = useCloud((s) => s.pendingChoice);
  const group = useCloud((s) => s.group);
  const refreshGroup = useCloud((s) => s.refreshGroup);

  // تحديث دوري أثناء فتح الشاشة (لا Realtime، فنكتفي بالسحب كل دقيقة)
  useEffect(() => {
    if (status !== 'signedIn') return undefined;
    refreshGroup();
    const t = setInterval(refreshGroup, 60000);
    return () => clearInterval(t);
  }, [status, refreshGroup]);

  let body;
  if (mode === 'off') body = <CloudOff />;
  else if (status === 'loading') body = <ActivityIndicator color={th.primary} style={{ marginTop: 40 }} />;
  else if (status === 'signedOut') body = <SignedOut />;
  else if (pendingChoice) body = <ChoiceCard />;
  else if (!group) body = <NoGroup />;
  else body = <GroupView today={today} />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ScreenHeader kicker="سنشدّ عضدك بأخيك" title="الرفقة" />
      {body}
    </ScrollView>
  );
}

function Intro() {
  const th = useTheme();
  return (
    <Card style={{ gap: 6, backgroundColor: th.accentSoft, borderColor: th.accentSoft }}>
      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
        <Icon name="account-heart-outline" size={22} color={th.accent} />
        <Text variant="heading" color={th.accent}>
          رفقة تشدّ عضدك
        </Text>
      </View>
      <Text variant="small">
        ابدأ برفيق واحد أو اجمع رفقة حتى {arNum(MAX_MEMBERS)} شخصًا: إخوة وأخوات، أزواجًا وزوجات، أصدقاء وأقارب. يرى الجميع <Text variant="small" style={{ fontFamily: FONT.bold }}>نسب الإنجاز وأيام الاستمرار فقط</Text>، أما تفاصيل مهامك وأذكارك فتبقى لك وحدك. وتقترحون عبادات جديدة معًا، ولا تُضاف العبادة إلا بإجماع أعضاء الرفقة.
      </Text>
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
        <Text variant="small" color={th.textSoft}>
          التطبيق يعمل محليًا بالكامل. لتفعيل الحساب والرفقة، أنشئ مشروع Supabase مجانيًا واتبع الملف docs/CLOUD_SETUP.md ثم أعد بناء التطبيق.
        </Text>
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
        <Text variant="small" color={th.textSoft}>
          سجّل بحساب Google أو بالبريد. يحفظ لك الحساب نسخة احتياطية من بياناتك ويتيح لك إنشاء رفقة أو الانضمام إلى رفقة.
        </Text>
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
      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
        <Icon name="cloud-sync-outline" size={22} color={th.accent} />
        <Text variant="heading">وجدنا بيانات في حسابك</Text>
      </View>
      <Text variant="small" color={th.textSoft}>
        في هذا الجهاز بيانات، وفي حسابك نسخة محفوظة{updatedAt ? ` (${ago(updatedAt)})` : ''}. أيهما تريد أن يبقى؟
      </Text>
      <Button title="استرجاع النسخة المحفوظة" icon="cloud-download-outline" disabled={busy} onPress={() =>
        confirmAction('استرجاع النسخة المحفوظة', 'ستحلّ نسخة الحساب محل بيانات هذا الجهاز.', 'استرجاع', () => resolveChoice('restore'), true)} />
      <Button title="رفع بيانات هذا الجهاز" kind="soft" icon="cloud-upload-outline" disabled={busy} onPress={() =>
        confirmAction('رفع بيانات هذا الجهاز', 'ستحلّ بيانات هذا الجهاز محل النسخة المحفوظة في حسابك.', 'رفع', () => resolveChoice('upload'), true)} />
    </Card>
  );
}

function NoGroup() {
  const th = useTheme();
  const createGroup = useCloud((s) => s.createGroup);
  const joinGroup = useCloud((s) => s.joinGroup);
  const busy = useCloud((s) => s.busy);
  const error = useCloud((s) => s.error);
  const clearError = useCloud((s) => s.clearError);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');

  return (
    <>
      <Intro />
      <Card style={{ gap: 10 }}>
        <Text variant="heading">عندي رمز رفقة</Text>
        <Text variant="small" color={th.textSoft}>
          اطلب الرمز من مدير الرفقة أو من أي عضو فيها.
        </Text>
        <LatinInput
          value={code}
          onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
          placeholder="ABCD2345"
          maxLength={8}
          style={{ letterSpacing: 4, textAlign: 'center', fontSize: 20 }}
          onSubmitEditing={() => code.length >= 6 && joinGroup(code)}
          accessibilityLabel="رمز الرفقة"
        />
        <Button title="انضم إلى الرفقة" icon="account-plus-outline" disabled={busy || code.length < 6} onPress={async () => (await joinGroup(code)) && setCode('')} />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="heading">أنشئ رفقة جديدة</Text>
        <Text variant="small" color={th.textSoft}>
          تصير مديرها، وتدعو إليها من تشاء برمز الدعوة (حتى {arNum(MAX_MEMBERS)} شخصًا)، وتعيّن لك نائبًا.
        </Text>
        <TextInput
          value={name}
          onChangeText={(v) => {
            clearError();
            setName(v);
          }}
          placeholder="اسم الرفقة، مثل: رفقة الفجر"
          placeholderTextColor={th.textFaint}
          maxLength={40}
          accessibilityLabel="اسم الرفقة"
          style={[
            textRTL,
            {
              fontFamily: FONT.regular,
              fontSize: 16,
              color: th.text,
              backgroundColor: th.surface,
              borderWidth: 1,
              borderColor: th.border,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 10,
            },
          ]}
        />
        <Button title="إنشاء الرفقة" icon="account-group-outline" kind="soft" disabled={busy || !name.trim()} onPress={async () => (await createGroup(name.trim())) && setName('')} />
      </Card>
      {error ? (
        <Text variant="small" color={th.danger}>
          {error}
        </Text>
      ) : null}
    </>
  );
}

function InviteCard({ group, canRegen }) {
  const th = useTheme();
  const regenInvite = useCloud((s) => s.regenInvite);
  const busy = useCloud((s) => s.busy);
  const [copied, setCopied] = useState(false);
  const code = group.inviteCode;

  const share = async () => {
    const inviteUrl = `muhasaba://join?code=${encodeURIComponent(code)}`;
    const message = `انضم إلى رفقتنا «${group.name}» في تطبيق «محاسبة». افتح الرابط للانضمام تلقائيًا بعد تسجيل الدخول، أو أدخل الرمز ${code}:\n${inviteUrl}`;
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(message);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        /* لا شيء */
      }
      return;
    }
    try {
      await Share.share({ message });
    } catch {
      /* أُغلقت نافذة المشاركة */
    }
  };

  return (
    <Card style={{ gap: 10 }}>
      <Text variant="heading">رمز الدعوة</Text>
      <View style={{ backgroundColor: th.primarySoft, borderRadius: 14, paddingVertical: 12, alignItems: 'center' }}>
        <Text variant="display" color={th.primary} selectable style={{ letterSpacing: 6, textAlign: 'center', writingDirection: 'ltr' }} accessibilityLabel={`رمز الرفقة ${code.split('').join(' ')}`}>
          {code}
        </Text>
      </View>
      <View style={{ flexDirection: ROW, gap: 10 }}>
        <Button title={copied ? 'تم النسخ' : Platform.OS === 'web' ? 'نسخ دعوة' : 'مشاركة الرمز'} icon={copied ? 'check' : 'share-variant'} kind="soft" style={{ flex: 1 }} onPress={share} />
        {canRegen ? (
          <Button
            title="رمز جديد"
            icon="refresh"
            kind="soft"
            style={{ flex: 1 }}
            disabled={busy}
            onPress={() => confirmAction('رمز دعوة جديد', 'يبطل الرمز القديم ولا ينضم به أحد بعد الآن. الأعضاء الحاليون لا يتأثرون.', 'تجديد', regenInvite)}
          />
        ) : null}
      </View>
    </Card>
  );
}

function GroupView({ today }) {
  const th = useTheme();
  const tasks = useStore((s) => s.tasks);
  const log = useStore((s) => s.log);
  const msgSeenAt = useStore((s) => s.group.msgSeenAt);
  const markMessagesSeen = useStore((s) => s.markMessagesSeen);
  const group = useCloud((s) => s.group);
  const members = useCloud((s) => s.members);
  const messages = useCloud((s) => s.messages);
  const profile = useCloud((s) => s.profile);
  const busy = useCloud((s) => s.busy);
  const error = useCloud((s) => s.error);
  const refreshGroup = useCloud((s) => s.refreshGroup);
  const refreshedAt = useCloud((s) => s.refreshedAt);
  const { leaveGroup, deleteGroup, renameGroup } = useCloud.getState();
  const suggestions = useCloud((s) => s.suggestions);
  const votes = useCloud((s) => s.votes);
  const [section, setSection] = useState('members');
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');

  const myId = profile.id;
  const me = members.find((m) => m.id === myId);
  const myRole = me ? me.role : 'member';
  const viewer = useMemo(() => ({ id: myId, role: myRole }), [myId, myRole]);
  const mine = useMemo(() => summarizeCompanion(buildDailyRows(tasks, log, today), today), [tasks, log, today]);

  // الرسائل تُعلَّم مقروءة حين يفتح المستخدم قسمها فقط. وتبقى علامة «جديدة» ظاهرة طوال بقائه فيه
  const seenAtVisit = useRef(msgSeenAt);
  useEffect(() => {
    if (section !== 'messages') return undefined;
    const latest = messages.reduce((a, m) => (m.createdAt > a ? m.createdAt : a), '');
    if (!latest || (msgSeenAt && latest <= msgSeenAt)) return undefined;
    const t = setTimeout(() => markMessagesSeen(latest), 2500);
    return () => clearTimeout(t);
  }, [section, messages, msgSeenAt, markMessagesSeen]);
  const pick = (v) => {
    if (section === 'messages' && v !== 'messages') seenAtVisit.current = useStore.getState().group.msgSeenAt;
    setSection(v);
  };
  const parts = pendingParts({ suggestions, votes, messages, myId, msgSeenAt });
  const badge = (n) => (n > 0 ? arNum(n) : null);

  return (
    <>
      <Card style={{ gap: 6, backgroundColor: th.primarySoft, borderColor: th.primarySoft }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 10 }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: th.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="account-group" size={26} color={th.primary} />
          </View>
          <View style={{ flex: 1, alignItems: START }}>
            <Text variant="title">{group.name}</Text>
            <Text variant="small" color={th.textSoft}>
              {arNum(members.length)} من {arNum(MAX_MEMBERS)} عضوًا، دورك: {ROLE_LABEL[myRole]}
            </Text>
          </View>
        </View>
      </Card>

      <Segmented
        value={section}
        onChange={pick}
        options={[
          { value: 'members', label: 'الأعضاء', icon: 'account-group-outline' },
          { value: 'suggestions', label: 'الاقتراحات', icon: 'playlist-plus', badge: badge(parts.open) },
          { value: 'messages', label: 'الرسائل', icon: 'message-text-outline', badge: badge(parts.unread) },
        ]}
      />

      {section === 'suggestions' ? <SuggestionsCard myId={myId} myRole={myRole} /> : null}
      {section === 'messages' ? <MessagesCard myId={myId} myRole={myRole} seenAt={seenAtVisit.current} /> : null}
      {section === 'members' ? (
        <>
          <MembersCard today={today} viewer={viewer} mineSummary={mine} />
          <InviteCard group={group} canRegen={myRole === 'owner'} />
        </>
      ) : null}

      {error ? (
        <Text variant="small" color={th.danger}>
          {error}
        </Text>
      ) : null}

      {section === 'members' ? (
        <>
      <View style={{ flexDirection: ROW, gap: 10 }}>
        <Button title="تحديث" icon="refresh" kind="soft" style={{ flex: 1 }} disabled={busy} onPress={refreshGroup} />
        {myRole === 'owner' ? (
          <Button
            title="تغيير الاسم"
            icon="pencil-outline"
            kind="soft"
            style={{ flex: 1 }}
            disabled={busy}
            onPress={() => {
              setNewName(group.name);
              setRenaming(true);
            }}
          />
        ) : null}
      </View>
      {myRole === 'owner' ? (
        <Button
          title="حذف الرفقة"
          icon="delete-outline"
          kind="soft"
          disabled={busy}
          onPress={() => confirmAction('حذف الرفقة', 'تُحذف الرفقة وكل اقتراحاتها ورسائلها، ويخرج الجميع منها. لا تُحذف بيانات أحد الشخصية.', 'حذف', deleteGroup, true)}
        />
      ) : (
        <Button
          title="الخروج من الرفقة"
          icon="exit-run"
          kind="soft"
          disabled={busy}
          onPress={() => confirmAction('الخروج من الرفقة', 'لا ترى نسب الأعضاء ولا يرون نسبك. وما فُعّل لك من عباداتها يبقى عندك مهمة خاصة.', 'خروج', leaveGroup, true)}
        />
      )}
        </>
      ) : null}
      {refreshedAt ? (
        <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>
          حُدّثت الشاشة {ago(refreshedAt)}
        </Text>
      ) : null}

      <Sheet visible={renaming} onClose={() => setRenaming(false)} title="اسم الرفقة">
        <TextInput
          value={newName}
          onChangeText={setNewName}
          maxLength={40}
          accessibilityLabel="اسم الرفقة"
          style={[textRTL, { fontFamily: FONT.regular, fontSize: 16, color: th.text, backgroundColor: th.surface, borderWidth: 1, borderColor: th.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 }]}
        />
        <Button
          title="حفظ"
          icon="check"
          disabled={busy || !newName.trim()}
          onPress={async () => {
            if (await renameGroup(newName.trim())) setRenaming(false);
          }}
        />
      </Sheet>
    </>
  );
}
