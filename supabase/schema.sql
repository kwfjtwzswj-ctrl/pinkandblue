-- PINK&BLUE database. Paste into Supabase › SQL Editor › New query, then Run. Safe to run once on a fresh project.
-- Then run archive-hide-lock.sql the same way (it adds archived, hidden and locked lists).

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 40),
  colour text not null check (colour in ('pink', 'blue')),
  created_at timestamptz not null default now()
);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table public.list_members (
  list_id uuid not null references public.lists on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (list_id, user_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists on delete cascade,
  text text not null check (length(text) between 1 and 500),
  who text check (who in ('pink', 'blue')),
  due date,
  done boolean not null default false,
  done_at timestamptz,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index tasks_list_id on public.tasks (list_id);

create table public.invites (
  code text primary key,
  list_id uuid not null references public.lists on delete cascade,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);

-- Is the signed-in person on this list?
create function public.is_member(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from list_members where list_id = l and user_id = auth.uid())
$$;

-- Whoever creates a list is its first member.
create function public.add_owner_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into list_members (list_id, user_id) values (new.id, new.owner) on conflict do nothing;
  return new;
end $$;
create trigger lists_add_owner after insert on public.lists
  for each row execute function public.add_owner_member();

-- Join a list with an invite code.
create function public.accept_invite(c text) returns uuid
language plpgsql security definer set search_path = public as $$
declare l uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select list_id into l from invites where code = upper(c) and expires_at > now();
  if l is null then raise exception 'That invite code is wrong or has expired'; end if;
  insert into list_members (list_id, user_id) values (l, auth.uid()) on conflict do nothing;
  return l;
end $$;

alter table public.profiles enable row level security;
alter table public.lists enable row level security;
alter table public.list_members enable row level security;
alter table public.tasks enable row level security;
alter table public.invites enable row level security;

-- Profiles: you see yourself and anyone you share a list with.
create policy profiles_read on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from list_members a join list_members b on a.list_id = b.list_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy profiles_insert on public.profiles for insert with check (id = auth.uid());
create policy profiles_update on public.profiles for update using (id = auth.uid());

-- Lists: members see and rename; only the owner deletes.
create policy lists_read on public.lists for select using (owner = auth.uid() or is_member(id));
create policy lists_insert on public.lists for insert with check (owner = auth.uid());
create policy lists_update on public.lists for update using (is_member(id));
create policy lists_delete on public.lists for delete using (owner = auth.uid());

-- Members: visible to fellow members; you can leave, the owner can remove people.
create policy members_read on public.list_members for select using (is_member(list_id));
create policy members_delete on public.list_members for delete using (
  user_id = auth.uid() or exists (select 1 from lists where id = list_id and owner = auth.uid()));

-- Tasks: any member can do anything.
create policy tasks_all on public.tasks for all using (is_member(list_id)) with check (is_member(list_id));

-- Invites: members create them; joining goes through accept_invite().
create policy invites_insert on public.invites for insert with check (is_member(list_id));
create policy invites_read on public.invites for select using (is_member(list_id));

-- Live updates.
alter publication supabase_realtime add table public.profiles, public.lists, public.list_members, public.tasks;
