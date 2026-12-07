// بيانات المهام: منقولة حرفيًا من جدول «المحاسبة الأسبوعية».
// أيام الأسبوع بترقيم JavaScript: الأحد = 0 ... السبت = 6
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const NOT_FRIDAY = [0, 1, 2, 3, 4, 6];
export const MON_THU = [1, 4];
export const FRIDAY_ONLY = [5];

export const SECTIONS = [
  { id: 'fajr', title: 'الفجر', icon: 'weather-sunset-up' },
  { id: 'dhuhr', title: 'الظهر', icon: 'white-balance-sunny' },
  { id: 'asr', title: 'العصر', icon: 'weather-sunny' },
  { id: 'maghrib', title: 'المغرب', icon: 'weather-sunset-down' },
  { id: 'isha', title: 'العشاء', icon: 'weather-night' },
  { id: 'qiyam', title: 'قيام الليل والوتر', icon: 'moon-waning-crescent' },
  { id: 'quran', title: 'القرآن والصيام', icon: 'book-open-page-variant' },
  { id: 'adhkar', title: 'أذكار متنوعة', icon: 'hand-heart' },
  { id: 'jumuah', title: 'أعمال الجمعة', icon: 'mosque' },
];

// t(id, section, title, weight, days, extra)
// fixed  = لا يمكن إيقافها (الصلوات الخمس على وقتها)
// light  = تُفعَّل في البداية الخفيفة
// dhikr  = معرّف نص الذكر الذي يُعرض داخل التطبيق
const t = (id, section, title, weight, days, extra = {}) => ({
  id,
  section,
  title,
  weight,
  days,
  fixed: false,
  light: false,
  dhikr: null,
  fasting: false, // مهام الصيام: يُرسل لها تذكير مساء اليوم السابق
  hijriDays: null, // أيام الشهر الهجري (مثل [13,14,15]) إضافة لقاعدة أيام الأسبوع
  ...extra,
});

export const DEFAULT_TASKS = [
  // الفجر
  t('fajr_wake', 'fajr', 'أذكار الاستيقاظ', 2, ALL_DAYS, { dhikr: 'wake' }),
  t('fajr_before', 'fajr', 'السنة القبلية', 2, ALL_DAYS),
  t('fajr_jamaa', 'fajr', 'الصلاة على وقتها', 2, ALL_DAYS, { fixed: true, light: true }),
  t('fajr_after', 'fajr', 'أذكار بعد الصلاة', 2, ALL_DAYS, { dhikr: 'afterSalah' }),
  t('fajr_morning', 'fajr', 'أذكار الصباح', 2, ALL_DAYS, { dhikr: 'morning', light: true }),
  t('fajr_duha', 'fajr', 'الضحى ٤ ركعات', 2, ALL_DAYS),

  // الظهر (لا سنة قبلية ٤ ركعات يوم الجمعة)
  t('dhuhr_before', 'dhuhr', 'السنة القبلية ٤ ركعات', 2, NOT_FRIDAY),
  t('dhuhr_jamaa', 'dhuhr', 'الصلاة على وقتها', 2, ALL_DAYS, { fixed: true, light: true }),
  t('dhuhr_after', 'dhuhr', 'أذكار بعد الصلاة', 2, ALL_DAYS, { dhikr: 'afterSalah' }),
  t('dhuhr_sunnah', 'dhuhr', 'السنة البعدية', 2, ALL_DAYS),

  // العصر
  t('asr_jamaa', 'asr', 'الصلاة على وقتها', 2, ALL_DAYS, { fixed: true, light: true }),
  t('asr_after', 'asr', 'أذكار بعد الصلاة', 2, ALL_DAYS, { dhikr: 'afterSalah' }),
  t('asr_evening', 'asr', 'أذكار المساء', 2, ALL_DAYS, { dhikr: 'evening', light: true }),

  // المغرب
  t('maghrib_jamaa', 'maghrib', 'الصلاة على وقتها', 2, ALL_DAYS, { fixed: true, light: true }),
  t('maghrib_after', 'maghrib', 'أذكار بعد الصلاة', 2, ALL_DAYS, { dhikr: 'afterSalah' }),
  t('maghrib_sunnah', 'maghrib', 'السنة البعدية', 2, ALL_DAYS),

  // العشاء
  t('isha_jamaa', 'isha', 'الصلاة على وقتها', 2, ALL_DAYS, { fixed: true, light: true }),
  t('isha_after', 'isha', 'أذكار بعد الصلاة', 2, ALL_DAYS, { dhikr: 'afterSalah' }),
  t('isha_sunnah', 'isha', 'السنة البعدية', 2, ALL_DAYS),

  // قيام الليل والوتر
  t('qiyam_2', 'qiyam', 'ركعتان قيام ليل', 4, ALL_DAYS, { dhikr: 'lastThird' }),
  t('qiyam_wird', 'qiyam', 'الورد (ربعين)', 4, ALL_DAYS),
  t('qiyam_witr', 'qiyam', 'الوتر', 1, ALL_DAYS),

  // القرآن والصيام
  t('quran_hifz', 'quran', 'حفظ نصف صفحة', 2, ALL_DAYS),
  t('quran_read', 'quran', 'قراءة ستة أرباع', 2, ALL_DAYS),
  t('quran_fast', 'quran', 'الصيام (الاثنين والخميس)', 5, MON_THU, { fasting: true }),
  t('quran_white', 'quran', 'صيام الأيام البيض (١٣ و١٤ و١٥)', 5, ALL_DAYS, {
    fasting: true,
    hijriDays: [13, 14, 15],
  }),

  // أذكار متنوعة
  t('adhkar_khala', 'adhkar', 'الخلاء', 2, ALL_DAYS, { dhikr: 'khala' }),
  t('adhkar_clothes', 'adhkar', 'لبس الثوب وخلعه', 2, ALL_DAYS, { dhikr: 'clothes' }),
  t('adhkar_wudu', 'adhkar', 'الوضوء', 2, ALL_DAYS, { dhikr: 'wudu' }),
  t('adhkar_home', 'adhkar', 'دخول المنزل والخروج', 2, ALL_DAYS, { dhikr: 'home' }),
  t('adhkar_masjid', 'adhkar', 'المسجد دخول وخروج', 2, ALL_DAYS, { dhikr: 'masjid' }),
  t('adhkar_walk', 'adhkar', 'المشي إلى المسجد', 2, ALL_DAYS, { dhikr: 'walk' }),
  t('adhkar_food', 'adhkar', 'الأكل والشرب', 2, ALL_DAYS, { dhikr: 'food' }),
  t('adhkar_ride', 'adhkar', 'الركوب', 2, ALL_DAYS, { dhikr: 'ride' }),
  t('adhkar_sleep', 'adhkar', 'قبل النوم', 2, ALL_DAYS, { dhikr: 'sleep' }),

  // أعمال الجمعة (يوم الجمعة فقط)
  t('jumuah_fitra', 'jumuah', 'معاهدة سنن الفطرة', 1, FRIDAY_ONLY),
  t('jumuah_ghusl', 'jumuah', 'غسل الجمعة', 1, FRIDAY_ONLY),
  t('jumuah_tib', 'jumuah', 'الطيب', 1, FRIDAY_ONLY),
  t('jumuah_siwak', 'jumuah', 'السواك', 1, FRIDAY_ONLY),
  t('jumuah_early', 'jumuah', 'التبكير للمسجد', 1, FRIDAY_ONLY),
  t('jumuah_kahf', 'jumuah', 'سورة الكهف', 1, FRIDAY_ONLY),
  t('jumuah_salawat', 'jumuah', 'الصلاة على النبي ﷺ ١٠٠ مرة', 1, FRIDAY_ONLY),
];
