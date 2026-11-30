-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- One row per teacher holds their whole planner. Row-level security means
-- each signed-in user can only ever read or change their own row.

create table if not exists public.planner_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.planner_state enable row level security;

-- Newer projects don't give signed-in users access to new tables automatically.
-- Row-level security below still limits each user to their own row.
grant select, insert, update, delete on table public.planner_state to authenticated;

drop policy if exists "Read own planner" on public.planner_state;
create policy "Read own planner" on public.planner_state
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Create own planner" on public.planner_state;
create policy "Create own planner" on public.planner_state
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Update own planner" on public.planner_state;
create policy "Update own planner" on public.planner_state
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Delete own planner" on public.planner_state;
create policy "Delete own planner" on public.planner_state
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Make the API notice the new table straight away.
notify pgrst, 'reload schema';

-- ---------- Projector board live relay (added with the board sizes) ----------
-- Lets a teacher's own signed-in devices pass board changes to each other on a
-- private broadcast channel named "board:<their user id>". Broadcast messages
-- are relayed, not stored. Safe to run again.
drop policy if exists "Board relay: listen to own channel" on realtime.messages;
create policy "Board relay: listen to own channel" on realtime.messages
  for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'board:' || (select auth.uid())::text);

drop policy if exists "Board relay: send on own channel" on realtime.messages;
create policy "Board relay: send on own channel" on realtime.messages
  for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'board:' || (select auth.uid())::text);
