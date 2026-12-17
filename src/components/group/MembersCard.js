import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import { useCloud } from '../../cloud/store';
import { useTheme } from '../../theme';
import { Text, Icon, Card, Button, Bar, Chip } from '../ui';
import Sheet from '../Sheet';
import ComposeSheet from './ComposeSheet';
import { HeatRow, Stat } from './HeatRow';
import { ROW, START } from '../../rtl';
import { ROLE_LABEL, isLeader, sortMembers, groupAverage, needEncouragement, MAX_MEMBERS } from '../../lib/groups';
import { pctText, streakWord } from '../../lib/labels';
import { arNum, formatShort } from '../../lib/dates';
import { ago } from '../../lib/ago';
import { confirmAction } from '../../lib/confirm';

function MemberRow({ m, s, isMe, onPress }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${m.name || 'عضو'}، هذا الأسبوع ${pctText(s && s.weekPct)}`}
      style={({ pressed }) => ({
        flexDirection: ROW,
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: th.border,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: isMe ? th.primarySoft : th.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
        <Text variant="heading" color={isMe ? th.primary : th.textSoft} style={{ textAlign: 'center' }}>
          {(m.name || '؟').trim().charAt(0)}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 4, alignItems: START }}>
        <View style={{ flexDirection: ROW, alignItems: 'center', gap: 6 }}>
          <Text variant="body" numberOfLines={1} style={{ flexShrink: 1 }}>
            {m.name || 'عضو'}
          </Text>
          {isMe ? (
            <Text variant="tiny" color={th.textFaint}>
              (أنت)
            </Text>
          ) : null}
          {m.role !== 'member' ? (
            <View style={{ backgroundColor: th.accentSoft, borderRadius: 999, paddingHorizontal: 8 }}>
              <Text variant="tiny" color={th.accent}>
                {ROLE_LABEL[m.role]}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ width: '100%' }}>
          <Bar pct={(s && s.weekPct) || 0} height={7} color={isMe ? th.primary : th.accent} />
        </View>
      </View>
      <View style={{ alignItems: 'center', minWidth: 52 }}>
        <Text variant="heading" color={isMe ? th.primary : th.accent} style={{ textAlign: 'center' }}>
          {pctText(s && s.weekPct)}
        </Text>
        <Text variant="tiny" color={th.textFaint} style={{ textAlign: 'center' }}>
          الأسبوع
        </Text>
      </View>
    </Pressable>
  );
}

function MemberSheet({ m, s, today, onClose, viewer }) {
  const th = useTheme();
  const busy = useCloud((st) => st.busy);
  const { removeMember, setDeputy } = useCloud.getState();
  const [compose, setCompose] = useState(false);
  if (!m) return null;
  const isMe = m.id === viewer.id;
  const leader = isLeader(viewer.role);
  const owner = viewer.role === 'owner';
  const lastSeen = s && s.hasData ? ago(s.lastUpdate) : null;
  const act = (fn) => async () => {
    await fn();
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={m.name || 'عضو'}>
      <Text variant="small" color={th.textSoft}>
        {ROLE_LABEL[m.role]}{isMe ? '، أنت' : ''}
        {s && s.hasData ? `، آخر تحديث: ${lastSeen || '—'}` : '، لم يبدأ التسجيل بعد'}
      </Text>
      {s ? (
        <>
          <HeatRow summary={s} today={today} />
          <View style={{ flexDirection: ROW, gap: 10 }}>
            <Stat icon="calendar-today" value={pctText(s.todayPct)} label="اليوم" color={th.primary} />
            <Stat icon="fire" value={streakWord(s.streak)} label="أيام متتالية" />
            <Stat icon="star-outline" value={s.bestDay ? pctText(s.bestDay.pct) : '—'} label={s.bestDay ? `أفضل يوم، ${arNum(formatShort(s.bestDay.key))}` : 'أفضل يوم'} />
          </View>
        </>
      ) : null}
      {leader && !isMe ? <Button title="أرسل تشجيعًا له" icon="message-text-outline" onPress={() => setCompose(true)} /> : null}
      {owner && !isMe ? (
        <>
          <Button
            kind="soft"
            icon={m.role === 'deputy' ? 'account-minus-outline' : 'account-star-outline'}
            title={m.role === 'deputy' ? 'إلغاء النيابة' : 'تعيينه نائبًا للمدير'}
            disabled={busy}
            onPress={() =>
              m.role === 'deputy'
                ? act(() => setDeputy(null))()
                : confirmAction('تعيين نائب', `يصبح ${m.name || 'العضو'} نائبًا يرسل التشجيع ويحسم الاقتراحات. وأي نائب سابق يعود عضوًا.`, 'تعيين', act(() => setDeputy(m.id)))
            }
          />
          <Button
            kind="danger"
            icon="account-remove-outline"
            title="إخراجه من الرفقة"
            disabled={busy}
            onPress={() => confirmAction('إخراج عضو', `يخرج ${m.name || 'العضو'} من الرفقة ولا يرى أحدكما نسب الآخر.`, 'إخراج', act(() => removeMember(m.id)), true)}
          />
        </>
      ) : null}
      <ComposeSheet visible={compose} onClose={() => { setCompose(false); onClose(); }} to={m} />
    </Sheet>
  );
}

/** قائمة الأعضاء بنسبهم هذا الأسبوع. ترتيب ثابت لا بالنسب حتى لا تصير العبادة سباقًا */
export default function MembersCard({ today, viewer, mineSummary }) {
  const th = useTheme();
  const members = useCloud((s) => s.members);
  const summariesRaw = useCloud((s) => s.summaries);
  const [open, setOpen] = useState(null);
  const [onlyNeed, setOnlyNeed] = useState(false);
  const summaries = { ...summariesRaw, [viewer.id]: mineSummary || summariesRaw[viewer.id] };
  const avg = groupAverage(Object.values(summaries));
  const leader = isLeader(viewer.role);
  const need = leader ? needEncouragement(members.filter((m) => m.id !== viewer.id), summaries, today) : [];
  const needIds = new Set(need.map((m) => m.id));
  const list = sortMembers(members).filter((m) => !onlyNeed || needIds.has(m.id));
  const current = members.find((m) => m.id === open);

  return (
    <Card style={{ gap: 4 }}>
      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
        <Icon name="account-group-outline" size={22} color={th.primary} />
        <Text variant="heading" style={{ flex: 1 }}>
          الأعضاء ({arNum(members.length)} من {arNum(MAX_MEMBERS)})
        </Text>
      </View>
      <View style={{ gap: 4, paddingVertical: 6 }}>
        <View style={{ flexDirection: ROW, alignItems: 'center' }}>
          <Text variant="small" color={th.textSoft} style={{ flex: 1 }}>
            متوسط الرفقة هذا الأسبوع
          </Text>
          <Text variant="heading" color={th.primary}>
            {pctText(avg)}
          </Text>
        </View>
        <Bar pct={avg || 0} height={10} color={th.primary} />
      </View>
      {leader && need.length ? (
        <View style={{ flexDirection: ROW, flexWrap: 'wrap', gap: 8, paddingVertical: 4 }}>
          <Chip label={onlyNeed ? 'عرض الجميع' : `يحتاجون تشجيعًا (${arNum(need.length)})`} active={onlyNeed} onPress={() => setOnlyNeed((v) => !v)} />
        </View>
      ) : null}
      {list.map((m) => (
        <MemberRow key={m.id} m={m} s={summaries[m.id]} isMe={m.id === viewer.id} onPress={() => setOpen(m.id)} />
      ))}
      <Text variant="tiny" color={th.textFaint} style={{ paddingTop: 6 }}>
        لا يظهر للأعضاء إلا نسب الإنجاز وأيام الاستمرار، أما تفاصيل مهامك وأذكارك فتبقى لك وحدك.
      </Text>
      {current ? <MemberSheet m={current} s={summaries[current.id]} today={today} onClose={() => setOpen(null)} viewer={viewer} /> : null}
    </Card>
  );
}
