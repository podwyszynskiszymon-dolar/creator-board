-- =============================================================================
-- 14 CARD TIME ESTIMATE
--
-- A card can say how long it should take, stored as whole minutes
-- (the app shows and accepts it as "1h 30m"). Empty = no estimate.
-- Limit: 1 minute to 999 hours, checked here as well as in the app.
-- =============================================================================

alter table public.cards
  add column estimate_minutes integer
  check (estimate_minutes is null or estimate_minutes between 1 and 59940);

comment on column public.cards.estimate_minutes is
  'Planned effort in minutes (1 to 59940 = 999 h); null = no estimate.';

-- ---------------------------------------------------------------------------
-- Undo compares the row as it is now with the snapshot logged after a change
-- ("has anything changed since?"). Snapshots logged BEFORE this migration have
-- no estimate_minutes key, while today's rows have estimate_minutes = null, so
-- an exact comparison would wrongly say "changed since" for every older change.
-- From now on a missing key and a null value count as the same.
-- (Same behaviour as before otherwise: updated_at and position are ignored.)
-- ---------------------------------------------------------------------------
create or replace function private.same_row(p_a jsonb, p_b jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_a is null and p_b is null then true
    when p_a is null or p_b is null then false
    else jsonb_strip_nulls(p_a - 'updated_at' - 'position')
       = jsonb_strip_nulls(p_b - 'updated_at' - 'position')
  end;
$$;
