-- PINK&BLUE: archive, hide and lock lists.
-- Paste into Supabase › SQL Editor › New query, then Run. Safe to run more than once.
--
-- Archive: a list is put away for everyone on it. It leaves the Lists screen and the
--          All pink / All blue jobs views, and nobody can change its tasks until it's unarchived.
-- Hide:    a list leaves only YOUR Lists screen and job views. It's kept in hidden_lists,
--          which only you can read, so your partner never sees that you hid it.
-- Lock:    only the person who made the list can lock or unlock it. While it's locked nobody
--          (them included) can add, tick, edit or delete tasks, rename it or delete it.

alter table public.lists add column if not exists archived_at timestamptz;
alter table public.lists add column if not exists locked boolean not null default false;

create table if not exists public.hidden_lists (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  list_id uuid not null references public.lists on delete cascade,
  primary key (user_id, list_id)
);
alter table public.hidden_lists enable row level security;
drop policy if exists hidden_read on public.hidden_lists;
drop policy if exists hidden_insert on public.hidden_lists;
drop policy if exists hidden_delete on public.hidden_lists;
create policy hidden_read on public.hidden_lists for select using (user_id = auth.uid());
create policy hidden_insert on public.hidden_lists for insert with check (user_id = auth.uid() and is_member(list_id));
create policy hidden_delete on public.hidden_lists for delete using (user_id = auth.uid());

-- Can the signed-in person change this list's tasks?
create or replace function public.can_edit_list(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from lists x join list_members m on m.list_id = x.id
    where x.id = l and m.user_id = auth.uid() and not x.locked and x.archived_at is null)
$$;

-- Guard list changes: only the creator locks or unlocks, and a locked list can't be renamed.
create or replace function public.guard_list_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner is distinct from old.owner then raise exception 'A list''s creator can''t be changed'; end if;
  if new.locked is distinct from old.locked and auth.uid() is distinct from old.owner then
    raise exception 'Only the person who made this list can lock or unlock it';
  end if;
  if old.locked and new.locked and new.name is distinct from old.name then
    raise exception 'This list is locked';
  end if;
  return new;
end $$;
drop trigger if exists lists_guard_update on public.lists;
create trigger lists_guard_update before update on public.lists
  for each row execute function public.guard_list_update();

-- Only the creator deletes, and not while it's locked.
drop policy if exists lists_delete on public.lists;
create policy lists_delete on public.lists for delete using (owner = auth.uid() and not locked);

-- Tasks: members read; members change them unless the list is locked or archived.
drop policy if exists tasks_all on public.tasks;
drop policy if exists tasks_read on public.tasks;
drop policy if exists tasks_insert on public.tasks;
drop policy if exists tasks_update on public.tasks;
drop policy if exists tasks_delete on public.tasks;
create policy tasks_read on public.tasks for select using (is_member(list_id));
create policy tasks_insert on public.tasks for insert with check (can_edit_list(list_id));
create policy tasks_update on public.tasks for update using (can_edit_list(list_id)) with check (can_edit_list(list_id));
create policy tasks_delete on public.tasks for delete using (can_edit_list(list_id));

-- Live updates for hide/unhide across your own devices.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'hidden_lists') then
    alter publication supabase_realtime add table public.hidden_lists;
  end if;
end $$;
