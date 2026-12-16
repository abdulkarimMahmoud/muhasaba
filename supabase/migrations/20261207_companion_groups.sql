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
