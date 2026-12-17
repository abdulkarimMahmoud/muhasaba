import React, { useEffect, useRef } from 'react';
import { View, Pressable, Modal, ScrollView, Keyboard, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, RADIUS } from '../theme';
import { Text, Icon } from './ui';
import { ROW } from '../rtl';

/** نافذة سفلية بعنوان وزر إغلاق. المحتوى قابل للتمرير ويتكيّف مع لوحة المفاتيح. */
export default function Sheet({ visible, onClose, title, children }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);

  // عند ظهور لوحة المفاتيح أظهر الجزء السفلي من النموذج، حيث يوجد حقل الكتابة وزر الإرسال.
  useEffect(() => {
    if (!visible) return undefined;
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    });
    return () => sub.remove();
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        enabled={visible}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: th.bg,
              borderTopLeftRadius: RADIUS.lg,
              borderTopRightRadius: RADIUS.lg,
              padding: 18,
              paddingBottom: 18 + insets.bottom,
              gap: 14,
              maxHeight: '94%',
              flexShrink: 1,
            }}
          >
            <View style={{ flexDirection: ROW, alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="title">{title}</Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="إغلاق">
                <Icon name="close" size={24} />
              </Pressable>
            </View>
            <ScrollView
              ref={scrollRef}
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ gap: 14, paddingBottom: 8 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
