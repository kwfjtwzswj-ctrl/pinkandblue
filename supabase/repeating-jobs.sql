-- PINK&BLUE: repeating jobs.
-- Paste into Supabase › SQL Editor › New query, then Run. Safe to run more than once.
--
-- Adds four empty columns to jobs. Existing jobs aren't changed: a job with no repeat_unit is an ordinary one.
-- A repeating job is one row whose due date moves on each time it's ticked. The app keeps it off its list
-- until it's due. The jobs table's own rules (who can see and change what) cover these columns too.
--
-- repeat_every + repeat_unit: every 2 weeks, every 1 year...
-- repeat_from: count the next date from the 'due' date, or from the day it's 'done'.
-- repeat_day:  the day of the month it's really meant for, so the 31st survives February.
--
-- Then run widget.sql again, so the Home Screen widget leaves out repeating jobs that aren't due yet.

alter table public.tasks add column if not exists repeat_every smallint check (repeat_every between 1 and 99);
alter table public.tasks add column if not exists repeat_unit text check (repeat_unit in ('day', 'week', 'month', 'year'));
alter table public.tasks add column if not exists repeat_from text check (repeat_from in ('due', 'done'));
alter table public.tasks add column if not exists repeat_day smallint check (repeat_day between 1 and 31);
