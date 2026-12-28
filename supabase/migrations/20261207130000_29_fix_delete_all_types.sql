-- =============================================================================
-- 29 FIX DELETE ALL ARCHIVED: value types in its history rows
--
-- Found by tests/db/archive.test.ts (2026-12-07): delete_all_archived()
-- (migration 26) failed with 'column "actor" is of type public.actor but
-- expression is of type text', so "Delete all" in the Archive never worked.
--
-- Why: its last insert joins two SELECTs with UNION ALL. In a UNION, Postgres
-- must pick one type for each output column before it knows where the rows
-- go, and a bare literal like 'user' (or null) becomes plain text. Text is
-- not automatically turned into the actor enum or jsonb. (A single
-- VALUES (...) row, as in delete_permanently, is typed from the target
-- columns, which is why that function works.)
--
-- Fix: the same function as migration 26, with every literal in that insert
-- given its column's type (marked NEW). Everything else is unchanged; its
-- grants and comment stay as they are.
-- =============================================================================

create or replace function public.delete_all_archived()
returns table (deleted_boards integer, deleted_cards integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user      uuid := auth.uid();
  v_board_ids uuid[];
  v_card_ids  uuid[];
begin
  if v_user is null then
    perform private.raise_limit('CB_NOT_AUTHENTICATED', 'Please sign in again.');
  end if;

  if private.current_actor() = 'claude' then
    perform private.raise_limit('CB_FORBIDDEN', 'Claude cannot delete anything.');
  end if;

  -- The person's own lock (the same one the limit triggers and single deletes take).
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select coalesce(array_agg(b.id), '{}')
    into v_board_ids
    from public.boards b
   where b.user_id = v_user
     and b.archived_at is not null;

  -- Cards on an archived board go with the board, so they are not counted twice.
  select coalesce(array_agg(c.id), '{}')
    into v_card_ids
    from public.cards c
   where c.user_id = v_user
     and c.archived_at is not null
     and (c.board_id is null or not (c.board_id = any (v_board_ids)));

  perform set_config('app.skip_activity', 'on', true);

  delete from public.activity_log l
   where l.user_id = v_user
     and (l.board_id = any (v_board_ids)
          or l.card_id = any (v_card_ids)
          or l.card_id in (select c.id from public.cards c where c.board_id = any (v_board_ids)));

  delete from public.cards c where c.id = any (v_card_ids) and c.user_id = v_user;
  -- Columns, tags and cards of these boards go too (foreign keys: on delete cascade).
  delete from public.boards b where b.id = any (v_board_ids) and b.user_id = v_user;

  perform set_config('app.skip_activity', 'off', true);

  -- Minimal record that something was deleted (no title, no content), one per item.
  -- NEW: typed literals (see the header).
  insert into public.activity_log (user_id, actor_id, tx_id, entity_type, entity_id, actor, action, before, after)
  select v_user, v_user, txid_current(), 'board'::text, d.id, 'user'::public.actor, 'delete'::text, null::jsonb, null::jsonb
    from unnest(v_board_ids) as d(id)
  union all
  select v_user, v_user, txid_current(), 'card'::text, d.id, 'user'::public.actor, 'delete'::text, null::jsonb, null::jsonb
    from unnest(v_card_ids) as d(id);

  return query select cardinality(v_board_ids), cardinality(v_card_ids);
end;
$$;
