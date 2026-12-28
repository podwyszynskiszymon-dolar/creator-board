-- =============================================================================
-- 26 DELETE ALL ARCHIVED
--
-- Szymon, 2026-12-07: a "Delete all" button in the Archive, with a confirm
-- dialog. It deletes, for good, everything in the archive that belongs to the
-- signed-in person:
--   * their archived boards (with the boards' columns, tags and cards), and
--   * their archived cards that are not on one of those boards (on their
--     active boards or in their inbox).
-- Archived items on boards other people own are never touched.
--
-- Same rules as delete_permanently (migration 11), for many items at once:
-- * One function call = one transaction: everything goes, or nothing does.
-- * Never by Claude (no delete tool exists, and this refuses Claude anyway).
-- * The deleted items' history is erased (their contents must not stay behind
--   in activity_log); only a minimal "something was deleted" row per item
--   is kept, with no title or content. Not undoable.
-- * SECURITY DEFINER because it removes activity_log rows, which nobody may
--   delete directly (no delete policy). search_path is empty; every name is
--   schema-qualified. It only ever touches rows where user_id = auth.uid().
-- Photo and PDF files in storage are removed by the app after this succeeds
-- (src/server/services/archive.ts), like the single delete.
--
-- Also fixes delete_permanently: its record now says who deleted (see the end).
-- =============================================================================

create function public.delete_all_archived()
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
  insert into public.activity_log (user_id, actor_id, tx_id, entity_type, entity_id, actor, action, before, after)
  select v_user, v_user, txid_current(), 'board', d.id, 'user', 'delete', null, null
    from unnest(v_board_ids) as d(id)
  union all
  select v_user, v_user, txid_current(), 'card', d.id, 'user', 'delete', null, null
    from unnest(v_card_ids) as d(id);

  return query select cardinality(v_board_ids), cardinality(v_card_ids);
end;
$$;

comment on function public.delete_all_archived() is
  'Deletes, for good, the signed-in person''s archived boards and archived cards (not other people''s). Erases their history. Not by Claude, not undoable.';

revoke execute on function public.delete_all_archived() from public, anon;
grant execute on function public.delete_all_archived() to authenticated;

-- -----------------------------------------------------------------------------
-- Fix: the "something was deleted" record of delete_permanently (migration 11)
-- never said WHO deleted. actor_id came in migration 22 and was not added
-- there, so the Activity page showed your own deletes as "Someone" and the
-- "Yours" filter (migration 27) would miss them. Same function as migration 11
-- with actor_id added (marked NEW); its grants stay as they are. Then the old
-- records are filled in: only the owner can delete for good, so the person who
-- deleted is the row's user_id.
-- -----------------------------------------------------------------------------
create or replace function public.delete_permanently(p_entity_type text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    perform private.raise_limit('CB_NOT_AUTHENTICATED', 'Please sign in again.');
  end if;

  if private.current_actor() = 'claude' then
    perform private.raise_limit('CB_FORBIDDEN', 'Claude cannot delete anything.');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  if p_entity_type = 'card' then
    if not exists (select 1 from public.cards where id = p_id and user_id = v_user) then
      perform private.raise_limit('CB_NOT_FOUND', 'Not found.');
    end if;
  elsif p_entity_type = 'board' then
    if not exists (select 1 from public.boards where id = p_id and user_id = v_user) then
      perform private.raise_limit('CB_NOT_FOUND', 'Not found.');
    end if;
  else
    perform private.raise_limit('CB_INVALID', 'Only cards and boards can be deleted permanently.');
  end if;

  perform set_config('app.skip_activity', 'on', true);

  if p_entity_type = 'card' then
    delete from public.activity_log where user_id = v_user and card_id = p_id;
    delete from public.cards where id = p_id and user_id = v_user;
  else
    delete from public.activity_log
     where user_id = v_user
       and (board_id = p_id
            or card_id in (select id from public.cards where board_id = p_id));
    delete from public.boards where id = p_id and user_id = v_user;
  end if;

  perform set_config('app.skip_activity', 'off', true);

  -- Minimal record that something was deleted (no title, no content).
  insert into public.activity_log (user_id, actor_id, tx_id, entity_type, entity_id, actor, action, before, after)
  values (v_user, v_user, txid_current(), p_entity_type, p_id, 'user', 'delete', null, null);  -- NEW: actor_id
end;
$$;

-- Fill in the old records (the same kind of row the function above writes).
select set_config('app.skip_activity', 'on', false);
update public.activity_log
   set actor_id = user_id
 where actor_id is null
   and action = 'delete'
   and actor = 'user'
   and before is null
   and after is null;
select set_config('app.skip_activity', 'off', false);
