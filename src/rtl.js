// الواجهة عربية من اليمين إلى اليسار دائمًا، بغضّ النظر عن لغة الجهاز.
// إن كان الجهاز بالعربية فـ RN يعكس الاتجاه تلقائيًا (isRTL = true)، وإلا نعكسه بأنفسنا.
import { I18nManager } from 'react-native';

export const isRTL = I18nManager.isRTL;

/** صف أول عناصره على اليمين */
export const ROW = isRTL ? 'row' : 'row-reverse';
/** محاذاة إلى اليمين (بداية السطر العربي) */
export const START = isRTL ? 'flex-start' : 'flex-end';
/** محاذاة إلى اليسار */
export const END = isRTL ? 'flex-end' : 'flex-start';

// محاذاة النص: على الجهاز العربي (isRTL=true) يعكس React Native قيمتَي left/right
// فتصير 'left' = بداية السطر (يمين العربية)، أما على الويب أو جهاز بلغة أخرى فتبقى فيزيائية.
// لذلك نحسبها من isRTL بدل كتابة 'right' مباشرة (وهو ما سبّب بدء الأسطر الجديدة من اليسار).
export const TEXT_START = isRTL ? 'left' : 'right'; // بداية السطر العربي = اليمين
export const TEXT_END = isRTL ? 'right' : 'left'; // نهاية السطر = اليسار

export const textRTL = { textAlign: TEXT_START, writingDirection: 'rtl' };
