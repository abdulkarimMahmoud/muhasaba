import React, { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, Pressable, Share, Platform, ActivityIndicator } from 'react-native';
import { useStore } from '../store';
import { useCloud } from '../cloud/store';
import { buildDailyRows, summarizeCompanion } from '../cloud/sync';
import { useTheme, FONT } from '../theme';
import { Text, Icon, Card, Button, Bar, ScreenHeader } from '../components/ui';
import AuthPanel, { LatinInput } from '../components/AuthPanel';
import { ROW, START } from '../rtl';
import { DAY_SHORT, dow, arNum, formatShort } from '../lib/dates';
import { confirmAction } from '../lib/confirm';

const pctText = (p) => (p == null ? "—" : `${arNum(Math.round(p * 100))}٪`);

function heatIndex(p) {
  if (p == null) return 0;
  if (p < 0.25) return 1;
  if (p < 0.5) return 2;
  if (p < 0.75) return 3;
  return 4;
}

function ago(iso) {
  if (!iso) return null;
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 2) return 'الآن';
  if (mins < 60) return `قبل ${arNum(mins)} دقيقة`;
  const h = Math.round(mins / 60);
  if (h < 24) return `قبل ${arNum(h)} ساعة`;
  const d = Math.round(h / 24);
  return d === 1 ? 'أمس' : `قبل ${arNum(d)} أيام`;
}

export default function CompanionScreen({ today }) {
  const th = useTheme();
  const mode = useCloud((s) => s.mode);
  const status = useCloud((s) => s.status);
  const pendingChoice = useCloud((s) => s.pendingChoice);
  const companion = useCloud((s) => s.companion);
  const refreshCompanion = useCloud((s) => s.refreshCompanion);

  // تحديث دوري أثناء فتح الشاشة (لا Realtime، فنكتفي بالسحب كل دقيقة)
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
  else if (!companion) body = <NoCompanion />;
  else body = <Dashboard today={today} />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ScreenHeader kicker="سنشدّ عضدك بأخيك" title="الرفيق" />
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
          رفيق واحد يشدّ عضدك
        </Text>
      </View>
      <Text variant="small">
        اختر أخًا واحدًا يتابع معك. يرى كل منكما <Text variant="small" style={{ fontFamily: FONT.bold }}>نسب الإنجاز وأيام الاستمرار فقط</Text>، أما تفاصيل مهامك وأذكارك فتبقى لك وحدك.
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
          التطبيق يعمل محليًا بالكامل. لتفعيل الحساب وربط الرفيق، أنشئ مشروع Supabase مجانيًا واتبع الملف docs/CLOUD_SETUP.md ثم أعد بناء التطبيق.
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
          بالبريد فقط، بلا كلمة سر. يحفظ لك الحساب نسخة احتياطية من بياناتك ويتيح الربط برفيقك.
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

function NoCompanion() {
  const th = useTheme();
  const profile = useCloud((s) => s.profile);
  const pair = useCloud((s) => s.pair);
  const busy = useCloud((s) => s.busy);
  const error = useCloud((s) => s.error);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const mine = profile?.inviteCode || '';

  const share = async () => {
    const message = `ارتبط بي في تطبيق «محاسبة» لنشدّ عضد بعضنا. رمز الدعوة: ${mine}`;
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
    <>
      <Intro />
      <Card style={{ gap: 10 }}>
        <Text variant="heading">رمز دعوتك</Text>
        <Text variant="small" color={th.textSoft}>
          أعطه لرفيقك ليدخله عنده. يتجدّد الرمز بعد كل ارتباط.
        </Text>
        <View style={{ backgroundColor: th.primarySoft, borderRadius: 14, paddingVertical: 14, alignItems: 'center' }}>
          <Text variant="display" color={th.primary} selectable style={{ letterSpacing: 6, textAlign: 'center', writingDirection: 'ltr' }} accessibilityLabel={`رمز الدعوة ${mine.split('').join(' ')}`}>
            {mine}
          </Text>
        </View>
        <Button title={copied ? 'تم النسخ' : Platform.OS === 'web' ? 'نسخ دعوة' : 'مشاركة الرمز'} icon={copied ? 'check' : 'share-variant'} kind="soft" onPress={share} />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="heading">عندي رمز رفيقي</Text>
        <LatinInput
          value={code}
          onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
          placeholder="ABCD2345"
          maxLength={8}
          style={{ letterSpacing: 4, textAlign: 'center', fontSize: 20 }}
          onSubmitEditing={() => code.length >= 6 && pair(code)}
          accessibilityLabel="رمز الرفيق"
        />
        <Button title="اربطني به" icon="link-variant" disabled={busy || code.length < 6} onPress={async () => (await pair(code)) && setCode('')} />
        {error ? (
          <Text variant="small" color={th.danger}>
            {error}
          </Text>
        ) : null}
      </Card>
    </>
  );
}

function HeatRow({ summary, today }) {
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

function Stat({ icon, value, label, color }) {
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

function Dashboard({ today }) {
  const th = useTheme();
  const tasks = useStore((s) => s.tasks);
  const log = useStore((s) => s.log);
  const myName = useStore((s) => s.profile.name) || 'أنت';
  const companion = useCloud((s) => s.companion);
  const theirs = useCloud((s) => s.theirs);
  const refreshedAt = useCloud((s) => s.refreshedAt);
  const busy = useCloud((s) => s.busy);
  const unpair = useCloud((s) => s.unpair);
  const refreshCompanion = useCloud((s) => s.refreshCompanion);

  // نسبي أحسبها محليًا فتظهر فورًا دون انتظار الرفع
  const mine = useMemo(() => summarizeCompanion(buildDailyRows(tasks, log, today), today), [tasks, log, today]);
  const name = companion.name || 'رفيقك';

  if (!theirs) return <ActivityIndicator color={th.primary} style={{ marginTop: 40 }} />;

  const lastSeen = ago(theirs.lastUpdate);
  const maxWeek = Math.max(0.01, ...mine.weeks.map((w) => w.pct || 0), ...theirs.weeks.map((w) => w.pct || 0));

  return (
    <>
      <Card style={{ gap: 6 }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 10 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: th.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="account-heart" size={24} color={th.primary} />
          </View>
          <View style={{ flex: 1, alignItems: START }}>
            <Text variant="heading">{name}</Text>
            <Text variant="tiny" color={th.textSoft}>
              {theirs.hasData ? `آخر تحديث منه: ${lastSeen || '—'}` : 'لم يبدأ التسجيل بعد'}
            </Text>
          </View>
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <Text variant="heading">هذا الأسبوع</Text>
        {[{ n: myName, s: mine, c: th.primary }, { n: name, s: theirs, c: th.accent }].map((r) => (
          <View key={r.n + r.c} style={{ gap: 4 }}>
            <View style={{ flexDirection: ROW, alignItems: 'center' }}>
              <Text variant="body" style={{ flex: 1 }}>
                {r.n}
              </Text>
              <Text variant="heading" color={r.c}>
                {pctText(r.s.weekPct)}
              </Text>
            </View>
            <Bar pct={r.s.weekPct || 0} height={12} color={r.c} />
          </View>
        ))}
      </Card>

      <Card style={{ gap: 12 }}>
        <Text variant="heading">اليوم</Text>
        <View style={{ flexDirection: ROW, gap: 10 }}>
          <Stat icon="account-outline" value={pctText(mine.todayPct)} label={myName} color={th.primary} />
          <Stat icon="account-heart-outline" value={pctText(theirs.todayPct)} label={name} />
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <Text variant="heading">أيام {name} هذا الأسبوع</Text>
        <HeatRow summary={theirs} today={today} />
        <View style={{ flexDirection: ROW, gap: 10 }}>
          <Stat icon="fire" value={`${arNum(theirs.streak)} ${theirs.streak === 1 ? 'يوم' : theirs.streak >= 3 && theirs.streak <= 10 ? 'أيام' : 'يومًا'}`} label="أيام متتالية" />
          <Stat
            icon="star-outline"
            value={theirs.bestDay ? pctText(theirs.bestDay.pct) : '—'}
            label={theirs.bestDay ? `أفضل يوم، ${arNum(formatShort(theirs.bestDay.key))}` : 'أفضل يوم'}
          />
        </View>
        <Text variant="tiny" color={th.textFaint}>
          الأيام المتتالية: كل يوم بلغ ٥٠٪ فأكثر.
        </Text>
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="heading">آخر ستة أسابيع</Text>
        <View style={{ flexDirection: ROW, alignItems: 'flex-end', gap: 8, height: 110 }}>
          {mine.weeks.map((w, i) => {
            const tw = theirs.weeks[i];
            return (
              <View key={w.start} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <View style={{ flexDirection: ROW, alignItems: 'flex-end', gap: 3, height: 90 }}>
                  <View style={{ width: 11, height: Math.max(3, 90 * ((w.pct || 0) / maxWeek)), borderRadius: 4, backgroundColor: th.primary }} />
                  <View style={{ width: 11, height: Math.max(3, 90 * ((tw?.pct || 0) / maxWeek)), borderRadius: 4, backgroundColor: th.accent }} />
                </View>
                <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>
                  {arNum(formatShort(w.start))}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: ROW, gap: 14 }}>
          {[{ c: th.primary, n: myName }, { c: th.accent, n: name }].map((l) => (
            <View key={l.n} style={{ flexDirection: ROW, alignItems: 'center', gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: l.c }} />
              <Text variant="tiny" color={th.textSoft}>
                {l.n}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      <View style={{ flexDirection: ROW, gap: 10 }}>
        <Button title="تحديث" icon="refresh" kind="soft" style={{ flex: 1 }} disabled={busy} onPress={refreshCompanion} />
        <Button
          title="فكّ الارتباط"
          icon="link-variant-off"
          kind="soft"
          style={{ flex: 1 }}
          disabled={busy}
          onPress={() => confirmAction('فكّ الارتباط', `ينقطع اطلاعكما على نسب بعضكما، ويمكنكما الارتباط بغيركما لاحقًا.`, 'فكّ الارتباط', unpair, true)}
        />
      </View>
      {refreshedAt ? (
        <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>
          حُدّثت الشاشة {ago(refreshedAt)}
        </Text>
      ) : null}
    </>
  );
}
