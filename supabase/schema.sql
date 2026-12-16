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


-- Multi-member companion groups, group cheers, and unanimous practice proposals.
-- Safe to rerun; preserves existing one-to-one companion links by migrating each pair.

create table if not exists public.companion_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'رفاق الخير' check (char_length(name) between 1 and 40),
  invite_code text not null unique,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.companion_group_members (
  group_id uuid not null references public.companion_groups(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create or replace function public.gen_group_invite_code()
returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  loop
    code := public.gen_invite_code();
    exit when not exists (select 1 from public.companion_groups where invite_code = code);
  end loop;
  return code;
end;
$$;

-- Migrate previously paired accounts into groups, using a deterministic UUID per pair.
insert into public.companion_groups (id, name, invite_code, created_by)
select md5(least(p.id::text, p.companion_id::text) || ':' || greatest(p.id::text, p.companion_id::text))::uuid,
       'رفاق الخير', public.gen_group_invite_code(), least(p.id, p.companion_id)
from public.profiles p
where p.companion_id is not null and p.id < p.companion_id
on conflict (id) do nothing;

insert into public.companion_group_members (group_id, user_id)
select md5(least(p.id::text, p.companion_id::text) || ':' || greatest(p.id::text, p.companion_id::text))::uuid, p.id
from public.profiles p
where p.companion_id is not null
on conflict do nothing;

create or replace function public.is_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.companion_group_members where group_id = p_group_id and user_id = auth.uid());
$$;

create or replace function public.shares_companion_group(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.companion_group_members mine
    join public.companion_group_members theirs using (group_id)
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  );
$$;

create table if not exists public.companion_group_cheers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.companion_groups(id) on delete cascade,
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  message text not null check (message in ('أحسنت!', 'واصل التقدم', 'معًا نكمل')),
  created_at timestamptz not null default now(),
  constraint no_self_cheer check (from_user <> to_user)
);
create index if not exists companion_group_cheers_recent on public.companion_group_cheers(group_id, created_at desc);

create table if not exists public.companion_group_practices (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.companion_groups(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  proposed_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists companion_group_practices_recent on public.companion_group_practices(group_id, created_at desc);

create table if not exists public.companion_practice_votes (
  practice_id uuid not null references public.companion_group_practices(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  approved boolean not null,
  updated_at timestamptz not null default now(),
  primary key (practice_id, user_id)
);

alter table public.companion_groups enable row level security;
alter table public.companion_group_members enable row level security;
alter table public.companion_group_cheers enable row level security;
alter table public.companion_group_practices enable row level security;
alter table public.companion_practice_votes enable row level security;

-- Helper uses SECURITY DEFINER to prevent policy recursion and expose only same-group data.
drop policy if exists companion_groups_member_read on public.companion_groups;
create policy companion_groups_member_read on public.companion_groups for select to authenticated using (public.is_group_member(id));
drop policy if exists companion_cheers_same_group_read on public.companion_group_cheers;
create policy companion_cheers_same_group_read on public.companion_group_cheers for select to authenticated using (public.is_group_member(group_id));
drop policy if exists companion_practices_same_group_read on public.companion_group_practices;
create policy companion_practices_same_group_read on public.companion_group_practices for select to authenticated using (public.is_group_member(group_id));
drop policy if exists companion_votes_same_group_read on public.companion_practice_votes;
create policy companion_votes_same_group_read on public.companion_practice_votes for select to authenticated using (
  exists (select 1 from public.companion_group_practices p where p.id = practice_id and public.is_group_member(p.group_id))
);

-- Return only the group ID and member IDs/names through guarded RPCs; do not broaden
-- direct profile access (which could expose invitation codes to other members).
create or replace function public.my_companion_group()
returns table(group_id uuid)
language sql stable security definer set search_path = public as $$
  select m.group_id from public.companion_group_members m where m.user_id = auth.uid() limit 1;
$$;

create or replace function public.get_companion_group_members(p_group_id uuid)
returns table(user_id uuid, name text, joined_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_group_member(p_group_id) then raise exception 'not_group_member'; end if;
  return query
    select m.user_id, p.name, m.joined_at
    from public.companion_group_members m join public.profiles p on p.id = m.user_id
    where m.group_id = p_group_id order by m.joined_at;
end;
$$;

-- Share only daily aggregate scores with group members (legacy pair access remains during transition).
drop policy if exists scores_select on public.daily_scores;
create policy scores_select on public.daily_scores for select to authenticated using (
  user_id = auth.uid() or public.shares_companion_group(user_id) or user_id = public.my_companion_id()
);

revoke all on function public.gen_group_invite_code() from public, anon, authenticated;
grant execute on function public.gen_group_invite_code() to service_role;

create or replace function public.create_companion_group(p_name text default 'رفاق الخير')
returns table(out_id uuid, out_name text, out_invite_code text)
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gid uuid := gen_random_uuid(); code text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if exists(select 1 from public.companion_group_members where user_id = me) then raise exception 'already_in_group'; end if;
  code := public.gen_group_invite_code();
  insert into public.companion_groups(id, name, invite_code, created_by) values(gid, coalesce(nullif(btrim(p_name), ''), 'رفاق الخير'), code, me);
  insert into public.companion_group_members(group_id, user_id) values(gid, me);
  return query select gid, coalesce(nullif(btrim(p_name), ''), 'رفاق الخير'), code;
end;
$$;

create or replace function public.join_companion_group(p_code text)
returns table(out_id uuid, out_name text, out_invite_code text)
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g public.companion_groups%rowtype;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if exists(select 1 from public.companion_group_members where user_id = me) then raise exception 'already_in_group'; end if;
  select * into g from public.companion_groups where invite_code = upper(btrim(p_code)) for update;
  if g.id is null then raise exception 'code_not_found'; end if;
  insert into public.companion_group_members(group_id, user_id) values(g.id, me);
  return query select g.id, g.name, g.invite_code;
end;
$$;

create or replace function public.leave_companion_group()
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gid uuid; next_user uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select group_id into gid from public.companion_group_members where user_id = me;
  if gid is null then return; end if;
  perform 1 from public.companion_groups where id = gid for update;
  select user_id into next_user from public.companion_group_members where group_id = gid and user_id <> me order by joined_at limit 1;
  if next_user is null then
    delete from public.companion_groups where id = gid;
  else
    update public.companion_groups set created_by = next_user where id = gid;
    delete from public.companion_group_members where group_id = gid and user_id = me;
  end if;
end;
$$;

create or replace function public.send_companion_cheer(p_group_id uuid, p_to_user uuid, p_message text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_message not in ('أحسنت!', 'واصل التقدم', 'معًا نكمل') then raise exception 'invalid_cheer'; end if;
  if p_to_user = me or not public.is_group_member(p_group_id) or not exists(select 1 from public.companion_group_members where group_id = p_group_id and user_id = p_to_user) then raise exception 'not_group_member'; end if;
  insert into public.companion_group_cheers(group_id, from_user, to_user, message) values(p_group_id, me, p_to_user, p_message);
end;
$$;

create or replace function public.propose_companion_practice(p_group_id uuid, p_title text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid; member_count integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if length(btrim(coalesce(p_title, ''))) not between 1 and 60 then raise exception 'invalid_title'; end if;
  perform 1 from public.companion_groups where id = p_group_id for update;
  if not public.is_group_member(p_group_id) then raise exception 'not_group_member'; end if;
  insert into public.companion_group_practices(group_id, title, proposed_by) values(p_group_id, btrim(p_title), me) returning id into pid;
  insert into public.companion_practice_votes(practice_id, user_id, approved) values(pid, me, true);
  select count(*) into member_count from public.companion_group_members where group_id = p_group_id;
  if member_count = 1 then update public.companion_group_practices set status = 'approved', decided_at = now() where id = pid; end if;
  return pid;
end;
$$;

create or replace function public.vote_companion_practice(p_practice_id uuid, p_approved boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gid uuid; member_count integer; yes_count integer; no_count integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select group_id into gid from public.companion_group_practices where id = p_practice_id;
  if gid is null then raise exception 'proposal_not_found'; end if;
  perform 1 from public.companion_groups where id = gid for update;
  perform 1 from public.companion_group_practices where id = p_practice_id and status = 'pending' for update;
  if not found then raise exception 'proposal_closed'; end if;
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  insert into public.companion_practice_votes(practice_id, user_id, approved) values(p_practice_id, me, p_approved)
    on conflict (practice_id, user_id) do update set approved = excluded.approved, updated_at = now();
  select count(*) into member_count from public.companion_group_members where group_id = gid;
  select count(*) filter (where approved), count(*) filter (where not approved) into yes_count, no_count from public.companion_practice_votes where practice_id = p_practice_id;
  if no_count > 0 then
    update public.companion_group_practices set status = 'rejected', decided_at = now() where id = p_practice_id;
  elsif yes_count = member_count then
    update public.companion_group_practices set status = 'approved', decided_at = now() where id = p_practice_id;
  end if;
end;
$$;

revoke all on function public.is_group_member(uuid), public.shares_companion_group(uuid), public.my_companion_group(), public.get_companion_group_members(uuid) from public, anon;
grant execute on function public.is_group_member(uuid), public.shares_companion_group(uuid), public.my_companion_group(), public.get_companion_group_members(uuid) to authenticated;

-- Only read-safe tables are selectable; membership IDs/names are returned by guarded RPCs.
revoke all on public.companion_groups, public.companion_group_members, public.companion_group_cheers, public.companion_group_practices, public.companion_practice_votes from anon, authenticated;
grant select on public.companion_groups, public.companion_group_cheers, public.companion_group_practices, public.companion_practice_votes to authenticated;
revoke all on function public.create_companion_group(text), public.join_companion_group(text), public.leave_companion_group(), public.send_companion_cheer(uuid,uuid,text), public.propose_companion_practice(uuid,text), public.vote_companion_practice(uuid,boolean) from public, anon;
grant execute on function public.create_companion_group(text), public.join_companion_group(text), public.leave_companion_group(), public.send_companion_cheer(uuid,uuid,text), public.propose_companion_practice(uuid,text), public.vote_companion_practice(uuid,boolean) to authenticated;
