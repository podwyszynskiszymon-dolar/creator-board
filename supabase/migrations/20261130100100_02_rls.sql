-- =============================================================================
-- 02 ROW-LEVEL SECURITY
--
-- RLS is a filter Postgres adds to every query: "only rows where user_id is the
-- signed-in user". It applies no matter where the query comes from (web app,
-- MCP server, or someone calling the API directly with the public key).
--
-- (select auth.uid()) is wrapped in a sub-select so Postgres evaluates it once
-- per query instead of once per row (Supabase performance recommendation).
-- =============================================================================

-- Visitors who are not signed in (role "anon") get no access to any table.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- ---------------------------------------------------------------------------
-- profiles: read and update your own; created by the sign-up trigger only.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- ---------------------------------------------------------------------------
-- Content tables: read, create and change your own rows, none of anyone else's.
--
-- Boards and cards have NO delete policy: they can only be deleted
-- permanently through public.delete_permanently() (04_activity_undo), which
-- requires them to be archived first, cleans up their history, and refuses
-- Claude. Account deletion still removes them through the cascades.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['boards', 'cards']
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy %I on public.%I for select to authenticated
         using ((select auth.uid()) = user_id)', t || ': read own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check ((select auth.uid()) = user_id)', t || ': insert own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t || ': update own', t);
  end loop;

  foreach t in array array['board_columns', 'tags', 'card_tags', 'checklist_items', 'card_links']
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy %I on public.%I for select to authenticated
         using ((select auth.uid()) = user_id)', t || ': read own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check ((select auth.uid()) = user_id)', t || ': insert own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t || ': update own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
         using ((select auth.uid()) = user_id)', t || ': delete own', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- activity_log: read your own history only. Nobody can insert, change or
-- delete entries through the API; only the audit trigger and the undo /
-- permanent-delete functions (04_activity_undo) write here.
-- ---------------------------------------------------------------------------
alter table public.activity_log enable row level security;

create policy "activity_log: read own" on public.activity_log
  for select to authenticated using ((select auth.uid()) = user_id);

revoke insert, update, delete, truncate on public.activity_log from authenticated;
