-- محاسبة — مخطط قاعدة البيانات (Supabase / PostgreSQL)
-- الصقه كاملًا في: Supabase Dashboard → SQL Editor → New query → Run
-- آمن لإعادة التشغيل (idempotent).

-- ───────────── الجداول ─────────────

-- الملف الشخصي: صف لكل مستخدم، يُنشأ تلقائيًا عند التسجيل
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  name         text not null default '' check (char_length(name) <= 40),
  invite_code  text not null unique,
  companion_id uuid unique references public.profiles(id) on delete set null,
  paired_at    timestamptz,
  created_at   timestamptz not null default now(),
  constraint not_self_companion check (companion_id is null or companion_id <> id)
);

-- نسخة احتياطية كاملة لبيانات المستخدم (خاصة به وحده)
create table if not exists public.backups (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- نسب الإنجاز اليومية فقط (هذا ما يراه الرفيق، لا تفاصيل المهام)
create table if not exists public.daily_scores (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  done    integer not null check (done >= 0),
  total   integer not null check (total >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- ───────────── دوال مساعدة ─────────────

-- رمز دعوة قصير سهل القراءة (بلا حروف ملتبسة)
create or replace function public.gen_invite_code()
returns text
language plpgsql
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where invite_code = code);
  end loop;
  return code;
end;
$$;

-- معرّف رفيقي. security definer لتفادي التكرار اللانهائي في سياسات RLS
create or replace function public.my_companion_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select companion_id from public.profiles where id = auth.uid();
$$;

-- إنشاء الملف الشخصي عند تسجيل مستخدم جديد
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, invite_code)
  values (new.id, public.gen_invite_code())
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── الربط وفكّه ─────────────
-- أخطاء بمعرّفات ثابتة يترجمها التطبيق:
-- not_authenticated, code_not_found, own_code, already_paired, companion_taken

create or replace function public.pair_with_code(p_code text)
returns table (out_id uuid, out_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  other_id uuid;
  a uuid;
  b uuid;
  me_row public.profiles;
  other_row public.profiles;
begin
  if me is null then
    raise exception 'not_authenticated';
  end if;

  select id into other_id
  from public.profiles
  where invite_code = upper(btrim(p_code));
  if other_id is null then
    raise exception 'code_not_found';
  end if;
  if other_id = me then
    raise exception 'own_code';
  end if;

  -- قفل الصفين بترتيب ثابت لمنع التعارض عند الربط المتزامن
  a := least(me, other_id);
  b := greatest(me, other_id);
  perform 1 from public.profiles where id = a for update;
  perform 1 from public.profiles where id = b for update;

  select * into me_row from public.profiles where id = me;
  select * into other_row from public.profiles where id = other_id;

  if me_row.companion_id is not null then
    raise exception 'already_paired';
  end if;
  if other_row.companion_id is not null then
    raise exception 'companion_taken';
  end if;

  update public.profiles
     set companion_id = other_id, paired_at = now(), invite_code = public.gen_invite_code()
   where id = me;
  update public.profiles
     set companion_id = me, paired_at = now(), invite_code = public.gen_invite_code()
   where id = other_id;

  return query select other_row.id, other_row.name;
end;
$$;

create or replace function public.unpair()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  other_id uuid;
begin
  if me is null then
    raise exception 'not_authenticated';
  end if;
  select companion_id into other_id from public.profiles where id = me for update;
  if other_id is null then
    return;
  end if;
  perform 1 from public.profiles where id = other_id for update;
  update public.profiles set companion_id = null, paired_at = null where id in (me, other_id);
end;
$$;

-- ───────────── الأمان على مستوى الصف (RLS) ─────────────
alter table public.profiles     enable row level security;
alter table public.backups      enable row level security;
alter table public.daily_scores enable row level security;

-- profiles: أرى ملفي وملف رفيقي فقط. لا إدراج ولا حذف من العميل
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or id = public.my_companion_id());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- backups: خاصة بصاحبها تمامًا
drop policy if exists backups_own on public.backups;
create policy backups_own on public.backups
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- daily_scores: أقرأ نسبي ونسب رفيقي، وأكتب نسبي فقط
drop policy if exists scores_select on public.daily_scores;
create policy scores_select on public.daily_scores
  for select to authenticated
  using (user_id = auth.uid() or user_id = public.my_companion_id());

drop policy if exists scores_insert_own on public.daily_scores;
create policy scores_insert_own on public.daily_scores
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists scores_update_own on public.daily_scores;
create policy scores_update_own on public.daily_scores
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists scores_delete_own on public.daily_scores;
create policy scores_delete_own on public.daily_scores
  for delete to authenticated
  using (user_id = auth.uid());

-- ───────────── الصلاحيات على مستوى العمود ─────────────
-- التعديل المباشر على profiles مقصور على الاسم فقط؛ الربط يتم عبر الدوال حصرًا
revoke all on public.profiles     from anon, authenticated;
revoke all on public.backups      from anon, authenticated;
revoke all on public.daily_scores from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;
grant select, insert, update, delete on public.backups to authenticated;
grant select, insert, update, delete on public.daily_scores to authenticated;

revoke all on function public.pair_with_code(text) from public, anon;
revoke all on function public.unpair()             from public, anon;
revoke all on function public.my_companion_id()    from public, anon;
revoke all on function public.gen_invite_code()    from public, anon, authenticated;
grant execute on function public.pair_with_code(text) to authenticated;
grant execute on function public.unpair()             to authenticated;
grant execute on function public.my_companion_id()    to authenticated;
