import React, { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import { useCloud } from '../../cloud/store';
import { useTheme } from '../../theme';
import { Text, Icon, Card, Button, Bar } from '../ui';
import SuggestSheet from './SuggestSheet';
import { ROW, START } from '../../rtl';
import { SECTIONS } from '../../data/tasks';
import { tally } from '../../lib/groups';
import { daysLabel, pointsLabel } from '../../lib/labels';
import { arNum } from '../../lib/dates';
import { ago } from '../../lib/ago';
import { confirmAction } from '../../lib/confirm';

const secTitle = (id) => (SECTIONS.find((s) => s.id === id) || {}).title || '';

function SuggestionRow({ s, myId, myRole }) {
  const th = useTheme();
  const members = useCloud((st) => st.members);
  const votes = useCloud((st) => st.votes);
  const busy = useCloud((st) => st.busy);
  const { vote, withdraw } = useCloud.getState();
  const t = useMemo(
    () =>
      tally(
        votes.filter((v) => v.suggestionId === s.id),
        members.map((m) => m.id),
        myId
      ),
    [votes, members, s.id, myId]
  );
  const proposer = (members.find((m) => m.id === s.proposerId) || {}).name || 'عضو';
  const mine = s.proposerId === myId;
  const canWithdraw = mine || myRole === 'owner';

  return (
    <View style={{ gap: 8, paddingVertical: 12, borderTopWidth: 1, borderTopColor: th.border }}>
      <View style={{ alignItems: START }}>
        <Text variant="heading">{s.title}</Text>
        <Text variant="tiny" color={th.textFaint}>
          اقترحها {mine ? 'أنت' : proposer}، {ago(s.createdAt)}
        </Text>
        <Text variant="tiny" color={th.textSoft}>
          {secTitle(s.section)}، {daysLabel(s)}، {pointsLabel(s.weight)}
        </Text>
      </View>
      <Bar pct={Math.min(1, t.yes / t.need)} height={8} color={th.primary} />
      <Text variant="tiny" color={th.textSoft}>
        {arNum(t.yes)} موافق من {arNum(t.need)} لازمة{t.no ? `، ${arNum(t.no)} رفض` : ''}
        {t.left ? `. بقي ${arNum(t.left)}` : ''}
      </Text>
      <View style={{ flexDirection: ROW, gap: 8 }}>
        <Button title={t.mine === true ? 'وافقتَ' : 'أوافق'} icon="check" kind={t.mine === true ? 'primary' : 'soft'} style={{ flex: 1 }} disabled={busy} onPress={() => vote(s.id, true)} />
        <Button title={t.mine === false ? 'رفضتَ' : 'لا أوافق'} icon="close" kind={t.mine === false ? 'danger' : 'soft'} style={{ flex: 1 }} disabled={busy} onPress={() => vote(s.id, false)} />
      </View>
      {canWithdraw ? (
        <Pressable hitSlop={8} onPress={() => confirmAction('سحب الاقتراح', `حذف اقتراح «${s.title}» وأصواته.`, 'سحب', () => withdraw(s.id), true)}>
          <Text variant="small" color={th.textSoft}>سحب الاقتراح</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** اقتراحات العبادات: تصويت الأعضاء، وما اعتُمد مؤخرًا */
export default function SuggestionsCard({ myId, myRole }) {
  const th = useTheme();
  const suggestions = useCloud((s) => s.suggestions);
  const error = useCloud((s) => s.error);
  const [open, setOpen] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const pending = suggestions.filter((s) => s.status === 'open');
  const done = suggestions.filter((s) => s.status !== 'open').slice(0, 8);

  return (
    <Card style={{ gap: 4 }}>
      <View style={{ flexDirection: ROW, alignItems: 'center', gap: 8 }}>
        <Icon name="playlist-plus" size={22} color={th.accent} />
        <Text variant="heading" style={{ flex: 1 }}>
          اقتراحات العبادات
        </Text>
        <Pressable onPress={() => setOpen(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="اقتراح عبادة">
          <View style={{ flexDirection: ROW, alignItems: 'center', gap: 4, backgroundColor: th.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Icon name="plus" size={16} color={th.primary} />
            <Text variant="small" color={th.primary}>
              اقترح
            </Text>
          </View>
        </Pressable>
      </View>
      <Text variant="small" color={th.textSoft}>
        لا تُضاف العبادة إلى مهام الرفقة إلا إذا وافق عليها جميع الأعضاء بالإجماع.
      </Text>
      {pending.length ? (
        pending.map((s) => <SuggestionRow key={s.id} s={s} myId={myId} myRole={myRole} />)
      ) : (
        <Text variant="small" color={th.textFaint} style={{ paddingVertical: 8 }}>
          لا اقتراحات مفتوحة الآن.
        </Text>
      )}
      {error ? (
        <Text variant="small" color={th.danger}>
          {error}
        </Text>
      ) : null}
      {done.length ? (
        <>
          <Pressable onPress={() => setShowDone((v) => !v)} hitSlop={8} style={{ paddingTop: 6 }}>
            <Text variant="small" color={th.primary}>
              {showDone ? 'إخفاء' : 'عرض'} آخر القرارات ({arNum(done.length)})
            </Text>
          </Pressable>
          {showDone
            ? done.map((s) => (
                <View key={s.id} style={{ flexDirection: ROW, alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                  <Icon name={s.status === 'approved' ? 'check-circle' : 'close-circle-outline'} size={18} color={s.status === 'approved' ? th.primary : th.textFaint} />
                  <Text variant="small" style={{ flex: 1 }}>
                    {s.title}
                  </Text>
                  <Text variant="tiny" color={th.textFaint}>
                    {s.status === 'approved' ? 'اعتُمدت' : 'لم تُعتمد'}
                  </Text>
                </View>
              ))
            : null}
        </>
      ) : null}
      <SuggestSheet visible={open} onClose={() => setOpen(false)} />
    </Card>
  );
}
