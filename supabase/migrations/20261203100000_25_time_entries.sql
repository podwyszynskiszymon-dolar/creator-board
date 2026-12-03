-- =============================================================================
-- 25 TIME TRACKING
--
-- Szymon, 2026-12-03: people can track time on a card, with a start / stop
-- timer or by adding time by hand, and see the history of entries.
-- * One row per entry: who tracked it (created_by), when it started and
--   ended (ended_at is empty while the timer runs), an optional note, and
--   whether it came from the timer or was added by hand.
-- * One running timer per person. start_timer stops the old one first, so
--   starting on card B stops card A.
-- * An entry lasts at most 24 hours (a forgotten timer is stopped at 24 h),
--   never starts in the future, and a card holds at most 1,000 entries.
-- * A timer stopped within a minute is dropped (an accidental click).
-- * Who can do what: everyone who can see the card sees its entries; people
--   who can edit the card add time; each person edits and deletes only their
--   own entries. Claude can read them (get_card) but never write them.
-- * Not in the activity log: entries are a personal record you change
--   directly, and every start and stop would flood Activity and Undo.
-- * user_id is the card owner (like every content row), so deleting the card
--   or the owner's account removes its entries. If the person who tracked the
--   time deletes their account, their entries on other people's cards stay
--   without a name.
-- =============================================================================

create table public.time_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid(),
  card_id    uuid not null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  source     text not null check (source in ('timer', 'manual')),
  started_at timestamptz not null default now(),
  ended_at   timestamptz,
  note       text check (note is null or char_length(btrim(note)) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint time_entries_ends_after_start check (ended_at is null or ended_at > started_at),
  constraint time_entries_max_24h check (ended_at is null or ended_at <= started_at + interval '24 hours'),
  constraint time_entries_manual_has_end check (source = 'timer' or ended_at is not null),
  foreign key (card_id, user_id) references public.cards (id, user_id)
    on delete cascade deferrable initially immediate
);
create index time_entries_card_started_idx on public.time_entries (card_id, started_at);
create index time_entries_user_idx on public.time_entries (user_id);
create index time_entries_created_by_idx on public.time_entries (created_by);
-- One running timer per person.
create unique index time_entries_one_running_uq on public.time_entries (created_by) where ended_at is null;

create trigger set_updated_at before update on public.time_entries
  for each row execute function private.set_updated_at();

-- The owner comes from the card (same function as the other card rows, migration 22).
create trigger aa_set_row_owner before insert on public.time_entries
  for each row execute function private.set_row_owner();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.time_entries enable row level security;
revoke all on public.time_entries from anon;

create policy "time_entries: read shared" on public.time_entries
  for select to authenticated using (private.card_role(card_id) is not null);
create policy "time_entries: insert as editor" on public.time_entries
  for insert to authenticated
  with check ((select auth.uid()) = created_by
              and (select private.current_actor()) = 'user'
              and private.can_edit_card(card_id));
-- Your own entries, while you are still on the board (stopping your own
-- timer keeps working even if your role changed to viewer meanwhile).
create policy "time_entries: update own" on public.time_entries
  for update to authenticated
  using ((select auth.uid()) = created_by
         and (select private.current_actor()) = 'user'
         and private.card_role(card_id) is not null)
  with check ((select auth.uid()) = created_by);
create policy "time_entries: delete own" on public.time_entries
  for delete to authenticated
  using ((select auth.uid()) = created_by
         and (select private.current_actor()) = 'user'
         and private.card_role(card_id) is not null);

-- ---------------------------------------------------------------------------
-- Who, source and the creation time come from the database, not the request.
-- Timer entries start "now"; nothing may start or end in the future.
-- At most 1,000 entries per card.
-- ---------------------------------------------------------------------------
create function private.prepare_time_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.card_id::text, 0));
    if (select count(*) from public.time_entries where card_id = new.card_id) >= 1000 then
      perform private.raise_limit('CB_LIMIT_TIME_ENTRIES', 'A card can have at most 1,000 time entries.');
    end if;
    new.created_by := auth.uid();
    new.created_at := now();
    if new.source = 'timer' then
      new.started_at := now();
      new.ended_at   := null;
    end if;
  else
    new.card_id    := old.card_id;
    new.created_by := old.created_by;
    new.source     := old.source;
    new.created_at := old.created_at;
  end if;

  -- One minute of slack for clocks that are slightly ahead.
  if new.started_at > now() + interval '1 minute'
     or new.ended_at > now() + interval '1 minute' then
    perform private.raise_limit('CB_TIME_IN_FUTURE', 'Time can only be added for the past.');
  end if;
  return new;
end;
$$;

create trigger prepare_time_entry before insert or update on public.time_entries
  for each row execute function private.prepare_time_entry();

-- ---------------------------------------------------------------------------
-- stop_timer: stops the caller's running timer (at most 24 hours long).
-- Returns the seconds it recorded: 0 when it ran under a minute (dropped as
-- an accidental click), null when no timer was running.
-- ---------------------------------------------------------------------------
create function public.stop_timer()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entry public.time_entries;
  v_end   timestamptz;
begin
  select * into v_entry
    from public.time_entries
   where created_by = (select auth.uid()) and ended_at is null
   for update;
  if not found then
    return null;
  end if;

  v_end := least(now(), v_entry.started_at + interval '24 hours');
  if v_end - v_entry.started_at < interval '1 minute' then
    delete from public.time_entries where id = v_entry.id;
    return 0;
  end if;

  update public.time_entries set ended_at = v_end where id = v_entry.id;
  return extract(epoch from v_end - v_entry.started_at)::integer;
end;
$$;

-- ---------------------------------------------------------------------------
-- start_timer: stops the caller's running timer (if any), then starts one on
-- this card. Returns the new entry's id.
-- ---------------------------------------------------------------------------
create function public.start_timer(p_card_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.can_edit_card(p_card_id) then
    perform private.raise_limit('CB_FORBIDDEN', 'You can only view this board.');
  end if;
  perform public.stop_timer();
  insert into public.time_entries (card_id, source) values (p_card_id, 'timer')
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.stop_timer() from public, anon;
revoke execute on function public.start_timer(uuid) from public, anon;
grant execute on function public.stop_timer() to authenticated;
grant execute on function public.start_timer(uuid) to authenticated;
