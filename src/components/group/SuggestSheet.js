import React, { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import { useStore } from '../../store';
import { useCloud } from '../../cloud/store';
import { useTheme } from '../../theme';
import { Text, Icon, Card, Button, Segmented } from '../ui';
import Sheet from '../Sheet';
import TaskForm, { EMPTY_TASK, taskFormValid } from '../TaskForm';
import { ROW, START } from '../../rtl';
import { SECTIONS } from '../../data/tasks';
import { catalogCandidates } from '../../lib/groups';
import { arNum } from '../../lib/dates';

const secTitle = (id) => (SECTIONS.find((s) => s.id === id) || {}).title || '';

/** اقتراح عبادة على الرفقة: من جدول التطبيق بنقرة، أو عبادة جديدة بتفاصيلها */
export default function SuggestSheet({ visible, onClose }) {
  const th = useTheme();
  const tasks = useStore((s) => s.tasks);
  const suggestions = useCloud((s) => s.suggestions);
  const propose = useCloud((s) => s.propose);
  const busy = useCloud((s) => s.busy);
  const error = useCloud((s) => s.error);
  const clearError = useCloud((s) => s.clearError);
  const [mode, setMode] = useState('catalog');
  const [form, setForm] = useState(EMPTY_TASK);

  const taken = useMemo(() => suggestions.filter((x) => x.status !== 'rejected' && x.taskRef).map((x) => x.taskRef), [suggestions]);
  const list = useMemo(() => catalogCandidates(tasks, taken), [tasks, taken]);

  const close = () => {
    clearError();
    onClose();
  };
  const send = async (payload) => {
    if (await propose(payload)) {
      setForm(EMPTY_TASK);
      onClose();
    }
  };

  return (
    <Sheet visible={visible} onClose={close} title="اقتراح عبادة على الرفقة">
      <Text variant="small" color={th.textSoft}>
        تصل العبادة إلى جميع الأعضاء للتصويت، ولا تُفعّل عند أحد إلا بعد موافقة كل عضو في الرفقة.
      </Text>
      <Segmented
        options={[
          { value: 'catalog', label: 'من جدول التطبيق' },
          { value: 'custom', label: 'عبادة جديدة' },
        ]}
        value={mode}
        onChange={(v) => {
          clearError();
          setMode(v);
        }}
      />
      {mode === 'catalog' ? (
        list.length ? (
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {list.map((t, i) => (
              <Pressable
                key={t.id}
                disabled={busy}
                onPress={() => send({ title: t.title, weight: t.weight, section: t.section, days: t.days, taskRef: t.id })}
                accessibilityRole="button"
                accessibilityLabel={`اقترح ${t.title}`}
                style={({ pressed }) => ({
                  flexDirection: ROW,
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: th.border,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <View style={{ flex: 1, alignItems: START }}>
                  <Text variant="body">{t.title}</Text>
                  <Text variant="tiny" color={th.textFaint}>
                    {secTitle(t.section)}، {arNum(t.weight)} {t.weight <= 2 ? 'نقطة' : 'نقاط'}
                  </Text>
                </View>
                <Icon name="send-outline" size={20} color={th.primary} />
              </Pressable>
            ))}
          </Card>
        ) : (
          <Text variant="small" color={th.textSoft}>
            كل عبادات الجدول مفعّلة عندك أو مقترحة بالفعل. جرّب «عبادة جديدة».
          </Text>
        )
      ) : (
        <>
          <TaskForm value={form} onChange={setForm} placeholder="مثال: صلة رحم" />
          <Button
            title="اقترحها على الرفقة"
            icon="send"
            disabled={busy || !taskFormValid(form)}
            onPress={() => send({ title: form.title, weight: form.weight, section: form.section, days: form.days, taskRef: null })}
          />
        </>
      )}
      {error ? (
        <Text variant="small" color={th.danger}>
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}
