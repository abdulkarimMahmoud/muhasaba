import { Alert, Platform } from 'react-native';

/** تأكيد يعمل على الجوال والمتصفح */
export function confirmAction(title, message, okLabel, onOk, danger = false) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined' && window.confirm(`${title}\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'إلغاء', style: 'cancel' },
    { text: okLabel, style: danger ? 'destructive' : 'default', onPress: onOk },
  ]);
}
