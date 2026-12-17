# إعداد الحساب والرفقة (Supabase)

يعمل التطبيق محليًا دون خادم. لتفعيل الدخول السحابي والنسخ الاحتياطي والرفقة، أنشئ مشروع Supabase ثم نفّذ ملف `supabase/schema.sql` كاملًا من **SQL Editor → New query → Run**. المخطط يحافظ على بيانات مخطط الرفيق السابق وينقل مجموعاته واقتراحاته وتصويتاته ورسائله إلى الجداول الحالية، ويمكن إعادة تشغيله بأمان.

## إعداد تسجيل الدخول

### البريد (خيار احتياطي)
1. فعّل **Authentication → Providers → Email**.
2. أضف `muhasaba://login` إلى **Authentication → URL Configuration → Redirect URLs**.
3. يعمل تسجيل الدخول برابط البريد؛ رمز OTP يتطلب إعداد SMTP خاصًا وقالبًا يحتوي `{{ .Token }}`.

### Google (دخول بنقرة واحدة)
1. فعّل Google من **Authentication → Sign In / Providers** في Supabase.
2. أنشئ OAuth Client من نوع Web في Google Cloud، وأضف Supabase callback URI إلى **Authorized redirect URIs**.
3. ضع Client ID وClient Secret في إعدادات مزوّد Google في Supabase.
4. أضف `muhasaba://login` إلى قائمة Redirect URLs في Supabase.

## إعداد التطبيق

من **Project Settings → API** استخدم:
- Project URL → `EXPO_PUBLIC_SUPABASE_URL`
- المفتاح العام anon/publishable → `EXPO_PUBLIC_SUPABASE_ANON_KEY`

لا تضع `service_role` أو مفاتيح الإدارة في التطبيق. للتجربة المحلية انسخ `.env.example` إلى `.env`. لبناء GitHub Actions أضف المتغيرين كـ **Repository secrets**.

## الخصوصية والإجماع

تعرض الرفقة نسب الإنجاز والترتيب دون تفاصيل العبادات. ولا تُفعّل العبادة المقترحة إلا بعد موافقة كل عضو؛ يتأكد الخادم من ذلك ولا يعتمد على الواجهة وحدها. رابط الدعوة يربط المستخدم بالرفقة بعد إتمام المصادقة.

## تجربة الواجهة بلا خادم

`EXPO_PUBLIC_CLOUD_DEMO=1` يشغّل خادمًا وهميًا ببيانات مؤقتة داخل التطبيق.
