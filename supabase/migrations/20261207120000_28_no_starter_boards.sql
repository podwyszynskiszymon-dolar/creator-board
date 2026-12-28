-- =============================================================================
-- 28 NO STARTER BOARDS
--
-- Szymon, 2026-12-07: a new account starts empty. Instead of the Game, Video
-- and Music boards, the person sees one "New board" button (it already exists:
-- the Dashboard's Boards panel and the sidebar link to /boards/new).
-- Same function as migration 05 without the boards: only the profile row.
-- People who already have the starter boards keep them.
-- Security definer (unchanged): it runs inside Supabase Auth's own request,
-- before the person has a session. search_path is empty.
-- =============================================================================

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
