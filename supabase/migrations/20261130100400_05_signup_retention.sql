-- =============================================================================
-- 05 NEW-USER SETUP and 90-DAY HISTORY CLEAN-UP
-- =============================================================================

-- ---------------------------------------------------------------------------
-- When a user account is created (by invite now, sign-up later), create their
-- profile and three starter boards with the five default columns.
-- Security definer: it runs inside Supabase Auth's own request, before the
-- user has a session. search_path is empty so every name is fully qualified.
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_board_id uuid;
  b          record;
begin
  insert into public.profiles (id) values (new.id);

  -- Starter content is not "activity" the user did, so don't log it.
  perform set_config('app.skip_activity', 'on', true);

  for b in
    select *
      from (values ('Game', 'violet', 'gamepad-2', 1000),
                   ('Video', 'red', 'clapperboard', 2000),
                   ('Music', 'teal', 'music', 3000)) as t(name, color, icon, position)
  loop
    insert into public.boards (user_id, name, color, icon, position)
    values (new.id, b.name, b.color, b.icon, b.position)
    returning id into v_board_id;

    insert into public.board_columns (user_id, board_id, name, position)
    select new.id, v_board_id, c.name, c.ord * 1000
      from unnest(array['Idea', 'To do', 'In progress', 'Review', 'Done'])
           with ordinality as c(name, ord);
  end loop;

  perform set_config('app.skip_activity', 'off', true);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Privacy: history older than 90 days is deleted every night at 03:17 UTC.
-- pg_cron is Supabase's built-in job scheduler (Supabase Cron docs).
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

select cron.schedule(
  'purge-activity-log-90-days',
  '17 3 * * *',
  $job$ delete from public.activity_log where created_at < now() - interval '90 days' $job$
);
