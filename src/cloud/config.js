// إعداد السحابة. المتغيرات تُقرأ وقت البناء (EXPO_PUBLIC_*).
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
const DEMO = process.env.EXPO_PUBLIC_CLOUD_DEMO === '1';

/** 'demo' خادم وهمي داخل التطبيق، 'supabase' حقيقي، 'off' لا حساب (التطبيق محلي فقط) */
export const CLOUD_MODE = DEMO ? 'demo' : SUPABASE_URL && SUPABASE_ANON_KEY ? 'supabase' : 'off';
