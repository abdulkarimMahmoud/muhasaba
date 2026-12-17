-- محاسبة — مخطط قاعدة البيانات (Supabase / PostgreSQL)
-- الصقه كاملًا في: Supabase Dashboard → SQL Editor → New query → Run
-- آمن لإعادة التشغيل (idempotent)، ويرقّي المخطط القديم إلى نظام الرفقة متعددة الأعضاء مع الحفاظ على بيانات الربط القديمة.
--
-- النموذج: «رفقة» (مجموعة) من شخصين إلى ٥٠ شخصًا. لكل شخص رفقة واحدة.
--   مدير (owner) واحد، ونائب (deputy) واحد اختياري، والباقون أعضاء.
--   يرى الأعضاء نسب إنجاز بعضهم وأيام استمرارهم فقط، لا تفاصيل المهام.
--   اقتراح عبادة: يقترحها أي عضو، ولا تُفعّل العبادة إلا إذا وافق جميع الأعضاء بالإجماع.
--   رسائل التشجيع: يرسلها المدير أو نائبه فقط.

-- ───────────── ترقية المخطط القديم (الرفيق الواحد) ─────────────
-- ───────────── الجداول ─────────────

-- الملف الشخصي: صف لكل مستخدم، يُنشأ تلقائيًا عند التسجيل
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text not null default '' check (char_length(name) <= 40),
  created_at timestamptz not null default now()
);

-- نسخة احتياطية كاملة لبيانات المستخدم (خاصة به وحده)
-- أبقِ أعمدة نظام الرفيق القديم للتوافق، لكن اجعل رمز الدعوة القديم اختياريًا.
alter table public.profiles add column if not exists invite_code text;
alter table public.profiles alter column invite_code drop not null;

create table if not exists public.backups (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- نسب الإنجاز اليومية فقط (هذا ما يراه أعضاء الرفقة، لا تفاصيل المهام)
create table if not exists public.daily_scores (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  done    integer not null check (done >= 0),
  total   integer not null check (total >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  invite_code text not null unique,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- user_id مفتاح أساسي: كل شخص في رفقة واحدة فقط
create table if not exists public.group_members (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  group_id  uuid not null references public.groups(id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'deputy', 'member')),
  joined_at timestamptz not null default now()
);
create index if not exists group_members_group_idx on public.group_members(group_id);
create unique index if not exists one_owner_per_group  on public.group_members(group_id) where role = 'owner';
create unique index if not exists one_deputy_per_group on public.group_members(group_id) where role = 'deputy';

-- اقتراحات العبادات
create table if not exists public.suggestions (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups(id) on delete cascade,
  proposer_id uuid not null references auth.users(id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 80),
  weight      integer not null check (weight between 1 and 5),
  section     text not null check (char_length(section) between 1 and 20),
  days        integer[] not null check (cardinality(days) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]),
  task_ref    text check (task_ref is null or char_length(task_ref) <= 40), -- معرّف مهمة من جدول التطبيق الأصلي إن كان الاقتراح منه
  status      text not null default 'open' check (status in ('open', 'approved', 'rejected')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists suggestions_group_idx on public.suggestions(group_id, created_at desc);

create table if not exists public.suggestion_votes (
  suggestion_id uuid not null references public.suggestions(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  yes           boolean not null,
  voted_at      timestamptz not null default now(),
  primary key (suggestion_id, user_id)
);

-- رسائل التشجيع (to_user فارغ = لجميع الأعضاء)
create table if not exists public.messages (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  sender_id  uuid not null references auth.users(id) on delete cascade,
  to_user    uuid references auth.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists messages_group_idx on public.messages(group_id, created_at desc);

-- ترحيل بيانات إصدار companion_groups السابق إلى الجداول الحالية دون إسقاط الجداول القديمة.
-- يتكرر بأمان: يحافظ على المعرّفات والرسائل والتصويتات، ويُنفّذ قبل تحويل الروابط الثنائية القديمة.
do $$
begin
  if to_regclass('public.companion_groups') is null then return; end if;
  execute $copy$
    insert into public.groups (id, name, invite_code, owner_id, created_at)
    select id, name, invite_code, created_by, created_at
      from public.companion_groups
    on conflict (id) do nothing;

    insert into public.group_members (user_id, group_id, role, joined_at)
    select m.user_id, m.group_id,
           case when m.user_id = g.created_by then 'owner' else 'member' end,
           m.joined_at
      from public.companion_group_members m
      join public.companion_groups g on g.id = m.group_id
    on conflict (user_id) do nothing;

    insert into public.suggestions
      (id, group_id, proposer_id, title, weight, section, days, task_ref, status, created_at, resolved_at)
    select p.id, p.group_id, p.proposed_by, p.title, 1, 'adhkar', array[0,1,2,3,4,5,6], null,
           case when p.status = 'pending' then 'open' else p.status end,
           p.created_at, p.decided_at
      from public.companion_group_practices p
    on conflict (id) do nothing;

    insert into public.suggestion_votes (suggestion_id, user_id, yes, voted_at)
    select v.practice_id, v.user_id, v.approved, v.updated_at
      from public.companion_practice_votes v
    on conflict (suggestion_id, user_id) do nothing;

    insert into public.messages (id, group_id, sender_id, to_user, body, created_at)
    select c.id, c.group_id, c.from_user, c.to_user, c.message, c.created_at
      from public.companion_group_cheers c
    on conflict (id) do nothing;
  $copy$;
end;
$$;

-- ───────────── دوال مساعدة ─────────────

create or replace function public.group_max_members()
returns integer
language sql
immutable
as $$ select 50; $$;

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
    exit when not exists (select 1 from public.groups where invite_code = code);
  end loop;
  return code;
end;
$$;

-- ترحيل آمن للارتباطات القديمة: كل رفيقين مرتبطين يصبحان مجموعة من عضوين.
-- لا يُحذف سجل الربط القديم ولا يُكرر الترحيل عند إعادة تشغيل الملف.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'companion_id'
  ) then
    execute $migrate$
      with pairs as (
        select p.id as owner_id, p.companion_id as member_id
        from public.profiles p
        join public.profiles other on other.id = p.companion_id and other.companion_id = p.id
        where p.id < p.companion_id
          and not exists (select 1 from public.group_members gm where gm.user_id in (p.id, p.companion_id))
      ), created as (
        insert into public.groups (name, invite_code, owner_id)
        select 'رفقة الأصدقاء', public.gen_invite_code(), owner_id from pairs
        returning id, owner_id
      )
      insert into public.group_members (user_id, group_id, role)
      select c.owner_id, c.id, 'owner' from created c
      union all
      select p.member_id, c.id, 'member' from created c join pairs p using (owner_id)
    $migrate$;
  end if;
end;
$$;

-- معرّف رفقتي ودوري فيها. security definer لتفادي التكرار اللانهائي في سياسات RLS
create or replace function public.my_group_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select group_id from public.group_members where user_id = auth.uid();
$$;

create or replace function public.my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.group_members where user_id = auth.uid();
$$;

-- هل هذا المستخدم أنا أو من رفقتي؟
create or replace function public.in_my_group(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user = auth.uid()
      or exists (
        select 1 from public.group_members m
        where m.user_id = p_user and m.group_id = public.my_group_id()
      );
$$;

-- إنشاء الملف الشخصي عند تسجيل مستخدم جديد
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── منطق الاقتراحات (داخلي، لا يُستدعى من التطبيق) ─────────────
-- لا تُعتمد العبادة إلا بموافقة كل عضو؛ ويُغلق الاقتراح بالرفض عند أول صوت «لا».
-- (الأصوات تُحسب من الأعضاء الحاليين فقط)
create or replace function public._resolve_suggestion(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.suggestions;
  n int;
  y int;
  r int;
begin
  select * into s from public.suggestions where id = p_id for update;
  if not found or s.status <> 'open' then
    return;
  end if;
  select count(*) into n from public.group_members where group_id = s.group_id;
  select count(*) filter (where v.yes), count(*) filter (where not v.yes)
    into y, r
    from public.suggestion_votes v
    join public.group_members m on m.user_id = v.user_id and m.group_id = s.group_id
   where v.suggestion_id = p_id;
  if n > 0 and y = n then
    update public.suggestions set status = 'approved', resolved_at = now() where id = p_id;
  elsif r > 0 then
    update public.suggestions set status = 'rejected', resolved_at = now() where id = p_id;
  end if;
end;
$$;

-- أعِد تقييم الاقتراحات المفتوحة بعد نقل العضويات والتصويتات القديمة.
do $$
declare sid uuid;
begin
  for sid in select id from public.suggestions where status = 'open' loop
    perform public._resolve_suggestion(sid);
  end loop;
end;
$$;

-- يخرج عضوًا من رفقته: يحذف أصواته واقتراحاته المفتوحة ثم يعيد حساب ما بقي مفتوحًا
create or replace function public._remove_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g uuid;
  sid uuid;
begin
  select group_id into g from public.group_members where user_id = p_user;
  if g is null then
    return;
  end if;
  delete from public.suggestion_votes v
   using public.suggestions s
   where v.suggestion_id = s.id and s.group_id = g and s.status = 'open' and v.user_id = p_user;
  delete from public.suggestions where group_id = g and proposer_id = p_user and status = 'open';
  delete from public.group_members where user_id = p_user;
  for sid in select id from public.suggestions where group_id = g and status = 'open' loop
    perform public._resolve_suggestion(sid);
  end loop;
end;
$$;

-- ───────────── الرفقة: إنشاء وانضمام ومغادرة وإدارة ─────────────
-- أخطاء بمعرّفات ثابتة يترجمها التطبيق:
-- not_authenticated, already_in_group, not_in_group, code_not_found, group_full,
-- owner_cannot_leave, not_allowed, not_a_member, invalid_input,
-- suggestion_closed, too_many_open, already_suggested, too_many_messages

create or replace function public.create_group(p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'invalid_input'; end if;
  if exists (select 1 from public.group_members where user_id = me) then raise exception 'already_in_group'; end if;
  insert into public.groups (name, invite_code, owner_id)
  values (btrim(p_name), public.gen_invite_code(), me)
  returning id into gid;
  insert into public.group_members (user_id, group_id, role) values (me, gid, 'owner');
end;
$$;

create or replace function public.join_group(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.group_members where user_id = me) then raise exception 'already_in_group'; end if;
  select id into gid from public.groups where invite_code = upper(btrim(coalesce(p_code, ''))) for update;
  if gid is null then raise exception 'code_not_found'; end if;
  if (select count(*) from public.group_members where group_id = gid) >= public.group_max_members() then
    raise exception 'group_full';
  end if;
  insert into public.group_members (user_id, group_id, role) values (me, gid, 'member');
  -- بعد الانضمام نعيد التحقق من إجماع الأعضاء على الاقتراحات المفتوحة
  perform public._resolve_suggestion(id) from public.suggestions where group_id = gid and status = 'open';
end;
$$;

create or replace function public.leave_group()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  r text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select role into r from public.group_members where user_id = me;
  if r is null then return; end if;
  if r = 'owner' then raise exception 'owner_cannot_leave'; end if;
  perform public._remove_member(me);
end;
$$;

create or replace function public.delete_group()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(public.my_role(), '') <> 'owner' then raise exception 'not_allowed'; end if;
  delete from public.groups where id = public.my_group_id();
end;
$$;

create or replace function public.rename_group(p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(public.my_role(), '') <> 'owner' then raise exception 'not_allowed'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'invalid_input'; end if;
  update public.groups set name = btrim(p_name) where id = public.my_group_id();
end;
$$;

create or replace function public.regen_invite()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(public.my_role(), '') <> 'owner' then raise exception 'not_allowed'; end if;
  update public.groups set invite_code = public.gen_invite_code() where id = public.my_group_id();
end;
$$;

create or replace function public.remove_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if coalesce(public.my_role(), '') <> 'owner' then raise exception 'not_allowed'; end if;
  if p_user = me then raise exception 'owner_cannot_leave'; end if;
  if not exists (select 1 from public.group_members where user_id = p_user and group_id = public.my_group_id()) then
    raise exception 'not_a_member';
  end if;
  perform public._remove_member(p_user);
end;
$$;

-- p_user فارغ = إلغاء النائب
create or replace function public.set_deputy(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g uuid := public.my_group_id();
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(public.my_role(), '') <> 'owner' then raise exception 'not_allowed'; end if;
  update public.group_members set role = 'member' where group_id = g and role = 'deputy';
  if p_user is not null then
    if not exists (select 1 from public.group_members where user_id = p_user and group_id = g and role = 'member') then
      raise exception 'not_a_member';
    end if;
    update public.group_members set role = 'deputy' where user_id = p_user and group_id = g;
  end if;
end;
$$;

-- ───────────── الاقتراحات والتصويت ─────────────

create or replace function public.propose_suggestion(
  p_title text, p_weight int, p_section text, p_days int[], p_task_ref text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  g uuid := public.my_group_id();
  sid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if g is null then raise exception 'not_in_group'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80
     or p_weight not between 1 and 5
     or coalesce(cardinality(p_days), 0) not between 1 and 7
     or not (p_days <@ array[0,1,2,3,4,5,6]) then
    raise exception 'invalid_input';
  end if;
  if (select count(*) from public.suggestions where group_id = g and proposer_id = me and status = 'open') >= 3 then
    raise exception 'too_many_open';
  end if;
  if exists (
    select 1 from public.suggestions
     where group_id = g and status in ('open', 'approved')
       and ((p_task_ref is not null and task_ref = p_task_ref) or lower(btrim(title)) = lower(btrim(p_title)))
  ) then
    raise exception 'already_suggested';
  end if;
  insert into public.suggestions (group_id, proposer_id, title, weight, section, days, task_ref)
  values (g, me, btrim(p_title), p_weight, p_section, p_days, p_task_ref)
  returning id into sid;
  insert into public.suggestion_votes (suggestion_id, user_id, yes) values (sid, me, true);
  perform public._resolve_suggestion(sid);
  return sid;
end;
$$;

create or replace function public.vote_suggestion(p_id uuid, p_yes boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s public.suggestions;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into s from public.suggestions where id = p_id and group_id = public.my_group_id();
  if not found then raise exception 'not_allowed'; end if;
  if s.status <> 'open' then raise exception 'suggestion_closed'; end if;
  insert into public.suggestion_votes (suggestion_id, user_id, yes) values (p_id, me, p_yes)
  on conflict (suggestion_id, user_id) do update set yes = excluded.yes, voted_at = now();
  perform public._resolve_suggestion(p_id);
end;
$$;

-- المدير أو نائبه يحسم الاقتراح مباشرة
create or replace function public.decide_suggestion(p_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.suggestions;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(public.my_role(), '') not in ('owner', 'deputy') then raise exception 'not_allowed'; end if;
  select * into s from public.suggestions where id = p_id and group_id = public.my_group_id();
  if not found then raise exception 'not_allowed'; end if;
  if s.status <> 'open' then raise exception 'suggestion_closed'; end if;
  if p_approve and (
    (select count(*) from public.group_members where group_id = s.group_id) <>
    (select count(*) from public.suggestion_votes v join public.group_members m on m.user_id = v.user_id and m.group_id = s.group_id where v.suggestion_id = p_id and v.yes)
  ) then raise exception 'not_unanimous'; end if;
  update public.suggestions
     set status = case when p_approve then 'approved' else 'rejected' end, resolved_at = now()
   where id = p_id;
end;
$$;

-- صاحب الاقتراح أو المدير يسحب اقتراحًا مفتوحًا
create or replace function public.withdraw_suggestion(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s public.suggestions;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into s from public.suggestions where id = p_id and group_id = public.my_group_id();
  if not found then raise exception 'not_allowed'; end if;
  if s.status <> 'open' then raise exception 'suggestion_closed'; end if;
  if s.proposer_id <> me and coalesce(public.my_role(), '') <> 'owner' then raise exception 'not_allowed'; end if;
  delete from public.suggestions where id = p_id;
end;
$$;

-- ───────────── رسائل التشجيع (المدير والنائب فقط) ─────────────

create or replace function public.send_message(p_to uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  g uuid := public.my_group_id();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if coalesce(public.my_role(), '') not in ('owner', 'deputy') then raise exception 'not_allowed'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 300 then raise exception 'invalid_input'; end if;
  if p_to is not null and not exists (select 1 from public.group_members where user_id = p_to and group_id = g) then
    raise exception 'not_a_member';
  end if;
  if (select count(*) from public.messages where sender_id = me and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'too_many_messages';
  end if;
  insert into public.messages (group_id, sender_id, to_user, body) values (g, me, p_to, btrim(p_body));
end;
$$;

create or replace function public.delete_message(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  delete from public.messages
   where id = p_id and group_id = public.my_group_id()
     and (sender_id = auth.uid() or coalesce(public.my_role(), '') = 'owner');
end;
$$;

-- ───────────── الأمان على مستوى الصف (RLS) ─────────────
alter table public.profiles         enable row level security;
alter table public.backups          enable row level security;
alter table public.daily_scores     enable row level security;
alter table public.groups           enable row level security;
alter table public.group_members    enable row level security;
alter table public.suggestions      enable row level security;
alter table public.suggestion_votes enable row level security;
alter table public.messages         enable row level security;

-- profiles: أرى ملفي وملفات أعضاء رفقتي فقط. لا إدراج ولا حذف من العميل
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (public.in_my_group(id));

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

-- daily_scores: أقرأ نسبي ونسب رفقتي، وأكتب نسبي فقط
drop policy if exists scores_select on public.daily_scores;
create policy scores_select on public.daily_scores
  for select to authenticated
  using (public.in_my_group(user_id));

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

-- الرفقة وأعضاؤها واقتراحاتها: قراءة لأعضاء الرفقة فقط، والكتابة عبر الدوال حصرًا
drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups
  for select to authenticated
  using (id = public.my_group_id());

drop policy if exists members_select on public.group_members;
create policy members_select on public.group_members
  for select to authenticated
  using (group_id = public.my_group_id());

drop policy if exists suggestions_select on public.suggestions;
create policy suggestions_select on public.suggestions
  for select to authenticated
  using (group_id = public.my_group_id());

drop policy if exists votes_select on public.suggestion_votes;
create policy votes_select on public.suggestion_votes
  for select to authenticated
  using (exists (
    select 1 from public.suggestions s
    where s.id = suggestion_votes.suggestion_id and s.group_id = public.my_group_id()
  ));

-- الرسالة تصل إلى الجميع أو إليّ وحدي، ويراها مرسلها
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages
  for select to authenticated
  using (
    group_id = public.my_group_id()
    and (to_user is null or to_user = auth.uid() or sender_id = auth.uid())
  );

-- ───────────── الصلاحيات ─────────────
revoke all on public.profiles, public.backups, public.daily_scores, public.groups,
              public.group_members, public.suggestions, public.suggestion_votes, public.messages
  from anon, authenticated;

grant select on public.profiles, public.groups, public.group_members,
                public.suggestions, public.suggestion_votes, public.messages to authenticated;
grant update (name) on public.profiles to authenticated;
grant select, insert, update, delete on public.backups to authenticated;
grant select, insert, update, delete on public.daily_scores to authenticated;

-- كل الدوال مغلقة افتراضيًا ثم نفتح ما يستدعيه التطبيق فقط
revoke all on function
  public.group_max_members(), public.gen_invite_code(),
  public.my_group_id(), public.my_role(), public.in_my_group(uuid),
  public._resolve_suggestion(uuid), public._remove_member(uuid),
  public.create_group(text), public.join_group(text), public.leave_group(), public.delete_group(),
  public.rename_group(text), public.regen_invite(), public.remove_member(uuid), public.set_deputy(uuid),
  public.propose_suggestion(text, int, text, int[], text), public.vote_suggestion(uuid, boolean),
  public.decide_suggestion(uuid, boolean), public.withdraw_suggestion(uuid),
  public.send_message(uuid, text), public.delete_message(uuid)
  from public, anon, authenticated;

-- سياسات RLS تستدعي هذه الدوال بصلاحية المستخدم، فلا بد من منحها
grant execute on function public.my_group_id(), public.my_role(), public.in_my_group(uuid) to authenticated;

grant execute on function
  public.create_group(text), public.join_group(text), public.leave_group(), public.delete_group(),
  public.rename_group(text), public.regen_invite(), public.remove_member(uuid), public.set_deputy(uuid),
  public.propose_suggestion(text, int, text, int[], text), public.vote_suggestion(uuid, boolean),
  public.decide_suggestion(uuid, boolean), public.withdraw_suggestion(uuid),
  public.send_message(uuid, text), public.delete_message(uuid)
  to authenticated;
