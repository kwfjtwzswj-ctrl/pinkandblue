-- PINK&BLUE Home Screen widget: a read-only door to the OPEN tasks.
-- Paste into Supabase › SQL Editor › New query, then Run. Safe to run more than once.
--
-- What it opens: the text, pink/blue/anyone and due date of tasks that are not done and are on a
-- list that isn't archived (the first 30 by due date), plus how many such tasks there are in all,
-- to anyone who calls it with the app's public (publishable) key.
-- It cannot change anything, and it shows no done tasks, notes, My Day, list names, people or emails.
--
-- To close the door again, run:  drop function if exists public.widget_tasks();

drop function if exists public.widget_tasks();
create function public.widget_tasks()
returns table (id uuid, text text, who text, due date, total bigint, pink bigint, blue bigint)
language sql stable security definer set search_path = public as $$
  select t.id, t.text, t.who, t.due,
    count(*) over (), count(*) filter (where t.who = 'pink') over (), count(*) filter (where t.who = 'blue') over ()
  from tasks t
  join lists l on l.id = t.list_id
  where not t.done and l.archived_at is null
  order by t.due nulls last, t.created_at
  limit 30
$$;

revoke all on function public.widget_tasks() from public;
grant execute on function public.widget_tasks() to anon, authenticated;
