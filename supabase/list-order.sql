-- PINK&BLUE: your own list order and main list.
-- Paste into Supabase › SQL Editor › New query, then Run. Safe to run more than once.
--
-- Each person keeps their own order for the Lists screen and picks their own main list
-- (where "Add a job" on the Lists screen puts new jobs). They're saved on your profile,
-- so they follow you onto every device. Until this is run, the app keeps them on each device.

alter table public.profiles add column if not exists list_order uuid[] not null default '{}';
alter table public.profiles add column if not exists main_list uuid references public.lists on delete set null;
