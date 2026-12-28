-- PINK&BLUE: notes on jobs, and each person's own My Day.
-- Paste into Supabase › SQL Editor › New query, then Run. Safe to run more than once.
--
-- Notes:  extra text on a job. Everyone on the list can read and change it, like the job itself.
-- My Day: which jobs each person has put in their My Day, and their top 3. Only you can see yours.
--         `day` is the day a job was added for (days turn over at 1am). The app clears older days
--         unless "roll over" is ticked, which is saved on your profile.
-- Until this is run, the app keeps notes and My Day on each device, then moves them here by itself.

alter table public.tasks add column if not exists notes text check (length(notes) <= 5000);
alter table public.profiles add column if not exists my_day_rollover boolean not null default false;

create table if not exists public.my_day (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid not null references public.tasks on delete cascade,
  day date not null,
  top smallint check (top between 1 and 3),
  primary key (user_id, task_id)
);
alter table public.my_day enable row level security;
drop policy if exists my_day_read on public.my_day;
drop policy if exists my_day_insert on public.my_day;
drop policy if exists my_day_update on public.my_day;
drop policy if exists my_day_delete on public.my_day;
create policy my_day_read on public.my_day for select using (user_id = auth.uid());
-- You can only add jobs you can see (the tasks table's own rules apply inside this check).
create policy my_day_insert on public.my_day for insert
  with check (user_id = auth.uid() and exists (select 1 from public.tasks t where t.id = task_id));
create policy my_day_update on public.my_day for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy my_day_delete on public.my_day for delete using (user_id = auth.uid());

-- Live updates across your own devices.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'my_day') then
    alter publication supabase_realtime add table public.my_day;
  end if;
end $$;
