-- PINK&BLUE: put the jobs on a list in your own order.
-- Paste into Supabase › SQL Editor › New query, then Run. Safe to run more than once.
--
-- The order belongs to the list, so everyone on a shared list sees the jobs in the same order.
-- Until this is run, the app keeps each list's job order on each device.

alter table public.lists add column if not exists task_order uuid[] not null default '{}';

-- A locked or archived list's job order can't be changed either.
create or replace function public.guard_task_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.task_order is distinct from old.task_order and (old.locked or old.archived_at is not null) then
    raise exception 'This list is locked or archived';
  end if;
  return new;
end $$;
drop trigger if exists lists_guard_task_order on public.lists;
create trigger lists_guard_task_order before update on public.lists
  for each row execute function public.guard_task_order();
