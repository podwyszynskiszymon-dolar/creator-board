-- =============================================================================
-- 11 HARD DELETE, COLUMN DELETE WITH CARD MOVE, ORDER-PROOF UNDO
--
-- 1. All foreign keys become DEFERRABLE (still checked immediately by default).
--    Undo switches them to "check at the end of the transaction", so the order
--    in which it restores rows can never trip a foreign key again (see 09).
-- 2. delete_permanently no longer requires archiving first (Szymon,
--    2026-12-01: "Delete permanently" next to Archive). Still never by Claude,
--    still erases the item's history, still not undoable.
-- 3. delete_column_moving_cards: move a column's cards to another column of
--    the same board, then delete the column, as ONE undoable step.
-- =============================================================================

-- 1. Deferrable foreign keys -------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select c.conname, c.conrelid::regclass as tbl
      from pg_catalog.pg_constraint c
     where c.contype = 'f'
       and c.connamespace = 'public'::regnamespace
       and not c.condeferrable
  loop
    execute format('alter table %s alter constraint %I deferrable initially immediate', r.tbl, r.conname);
  end loop;
end;
$$;

-- 2. Undo with deferred foreign key checks (same as 09 plus one line) -------
create or replace function public.undo_operation(p_tx_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := auth.uid();
  e         record;
  v_table   text;
  v_current jsonb;
  v_cols    text;
  v_vals    text;
begin
  if v_user is null then
    perform private.raise_limit('CB_NOT_AUTHENTICATED', 'Please sign in again.');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  -- Check foreign keys at the end, so restore order cannot break them.
  set constraints all deferred;

  if not exists (select 1 from public.activity_log where tx_id = p_tx_id and user_id = v_user) then
    perform private.raise_limit('CB_NOT_FOUND', 'That change no longer exists in your history.');
  end if;

  if exists (select 1 from public.activity_log
              where tx_id = p_tx_id and user_id = v_user and undone_at is not null) then
    perform private.raise_limit('CB_ALREADY_UNDONE', 'That change was already undone.');
  end if;

  if exists (select 1 from public.activity_log
              where tx_id = p_tx_id and user_id = v_user
                and (undo_of_tx is not null or (action = 'delete' and before is null))) then
    perform private.raise_limit('CB_UNDO_NOT_ALLOWED', 'This change cannot be undone.');
  end if;

  -- Conflict check: every item must still look exactly as this change left it.
  for e in
    select distinct on (entity_type, entity_id) *
      from public.activity_log
     where tx_id = p_tx_id and user_id = v_user
     order by entity_type, entity_id, id desc
  loop
    v_table := private.entity_table(e.entity_type);
    execute format('select to_jsonb(t) from public.%I t where t.id = $1', v_table)
      into v_current using e.entity_id;
    if not private.same_row(v_current, e.after) then
      perform private.raise_limit('CB_UNDO_CONFLICT',
        'This item changed after that change. Undo the newer change first.');
    end if;
  end loop;

  perform set_config('app.undo_of_tx', p_tx_id::text, true);

  for e in
    select * from public.activity_log
     where tx_id = p_tx_id and user_id = v_user
     order by
       -- phase 1: inserts and updates (newest first); phase 2: deletes
       case when action = 'delete' then 1 else 0 end,
       -- phase 2 order: parents before children, then oldest first
       case when action = 'delete' then private.entity_rank(entity_type) end,
       case when action = 'delete' then id end asc,
       id desc
  loop
    v_table := private.entity_table(e.entity_type);

    if e.action = 'insert' then
      perform private.assert_no_dependents(e.entity_type, e.entity_id);
      execute format('delete from public.%I where id = $1', v_table) using e.entity_id;

    elsif e.action = 'update' then
      select string_agg(format('%I', a.attname), ', ' order by a.attnum),
             string_agg(format('r.%I', a.attname), ', ' order by a.attnum)
        into v_cols, v_vals
        from pg_catalog.pg_attribute a
       where a.attrelid = format('public.%I', v_table)::regclass
         and a.attnum > 0
         and not a.attisdropped
         and a.attname not in ('id', 'user_id', 'created_at', 'updated_at');
      execute format(
        'update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) r)
          where t.id = $2',
        v_table, v_cols, v_vals, v_table)
        using e.before, e.entity_id;

    elsif e.action = 'delete' then
      execute format(
        'insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)',
        v_table, v_table)
        using e.before;
    end if;
  end loop;

  update public.activity_log
     set undone_at = now()
   where tx_id = p_tx_id and user_id = v_user;

  perform set_config('app.undo_of_tx', '', true);
end;
$$;

revoke execute on function public.undo_operation(bigint) from public, anon;
grant execute on function public.undo_operation(bigint) to authenticated;

-- 3. Hard delete without archiving first -------------------------------------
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
  insert into public.activity_log (user_id, tx_id, entity_type, entity_id, actor, action, before, after)
  values (v_user, txid_current(), p_entity_type, p_id, 'user', 'delete', null, null);
end;
$$;

revoke execute on function public.delete_permanently(text, uuid) from public, anon;
grant execute on function public.delete_permanently(text, uuid) to authenticated;

-- 4. Delete a column, moving its cards first ---------------------------------
-- Runs as the caller (row-level security and the column rules apply).
-- Moved cards keep their order and go to the end of the target column.
create function public.delete_column_moving_cards(p_column_id uuid, p_target_column_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_board  uuid;
  v_target uuid;
  v_last   double precision;
begin
  select board_id into v_board from public.board_columns where id = p_column_id;
  if not found then
    perform private.raise_limit('CB_NOT_FOUND', 'Column not found.');
  end if;

  select board_id into v_target from public.board_columns where id = p_target_column_id;
  if not found or v_target <> v_board or p_target_column_id = p_column_id then
    perform private.raise_limit('CB_INVALID_MOVE', 'Pick another column on the same board.');
  end if;

  select coalesce(max(position), 0) into v_last from public.cards where column_id = p_target_column_id;

  update public.cards c
     set column_id = p_target_column_id,
         position  = v_last + r.rn * 1000
    from (select id, row_number() over (order by position, created_at, id) as rn
            from public.cards where column_id = p_column_id) r
   where c.id = r.id;

  delete from public.board_columns where id = p_column_id;
end;
$$;

revoke execute on function public.delete_column_moving_cards(uuid, uuid) from public, anon;
grant execute on function public.delete_column_moving_cards(uuid, uuid) to authenticated;
