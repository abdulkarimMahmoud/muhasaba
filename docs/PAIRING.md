# خطة الربط برفيق (المرحلة التالية)

**القاعدة:** كل شخص له رفيق واحد فقط، ويبقى التطبيق يعمل محليًا بلا إنترنت، والمزامنة تُضاف فوقه.

## ما هو جاهز في الكود اليوم

| في التطبيق | يقابله في الخادم |
|---|---|
| `profile.id` (معرّف ثابت) | `profiles.id` (= `auth.users.id` بعد تسجيل الدخول) |
| `tasks[].id` ثابت + `periods` + `days` + `weight` | جدول `tasks` الخاص بكل مستخدم |
| `log['YYYY-MM-DD'][taskId] = true` | جدول `completions` (صف لكل مهمة منجزة في يوم) |
| `companion: null` في الـ store | يُملأ بعد قبول الدعوة |

## قاعدة البيانات (Supabase / PostgreSQL)

```sql
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  companion_id uuid unique references profiles(id),   -- رفيق واحد فقط
  invite_code text unique default substr(md5(random()::text), 1, 8)
);

create table tasks (
  user_id uuid references profiles(id) on delete cascade,
  id text,                       -- نفس id التطبيق (fajr_jamaa, custom_...)
  section text, title text, weight int, days int[],
  periods jsonb not null default '[]',
  fixed boolean default false, custom boolean default false,
  primary key (user_id, id)
);

create table completions (
  user_id uuid references profiles(id) on delete cascade,
  task_id text, day date,
  primary key (user_id, task_id, day)
);

create table task_proposals (    -- «المهام المتفق عليها» بين الرفيقين
  id uuid primary key default gen_random_uuid(),
  from_user uuid references profiles(id), to_user uuid references profiles(id),
  task jsonb not null, status text default 'pending'   -- pending | accepted | declined
);
```

الأمان (RLS): كل مستخدم يكتب بياناته فقط، ويقرأ بياناته وبيانات رفيقه **ملخصًا** (النسبة اليومية والأسبوعية) عبر View، لا تفاصيل العبادات، إلا إن اختار مشاركتها.

## الخطوات

1. **الحساب:** تسجيل دخول Supabase (بريد/رابط سحري)، ورفع `profile` و`tasks` و`log` المحلية مرة واحدة عند أول دخول.
2. **المزامنة:** كتابة محلية أولًا ثم رفع في الخلفية. التعارض: آخر كتابة تفوز لكل (مستخدم، مهمة، يوم)، وهو آمن لأن الإنجاز قيمة منطقية.
3. **الدعوة:** كل مستخدم يملك `invite_code`؛ إدخاله عند الآخر يربط الطرفين (`companion_id` في الاتجاهين)، وبعدها لا يمكن قبول رفيق ثانٍ حتى تُفكّ الصحبة.
4. **شاشة «الرفيق»:** نسبته اليوم وأسبوعه، وزر «شدّ العضد» (رسالة تشجيع قصيرة + إشعار)، ومقارنة الأسبوع.
5. **المهام المشتركة:** اقتراح مهمة ← قبول الرفيق ← تُضاف عند الاثنين. الصلوات الخمس تبقى ثابتة.
6. **قرارات تُحسم قبل البناء:** هل يرى الرفيق التفاصيل أم الملخص فقط؟ وهل يُسمح بتعديل أيام ماضية بعد رفعها؟
