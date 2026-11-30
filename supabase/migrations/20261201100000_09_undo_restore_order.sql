-- =============================================================================
-- 09 UNDO: restore deleted rows parents-first
--
-- Bug found by tests/db/rules.test.ts ("removing a tag"): deleting a tag also
-- deletes its card_tags rows (cascade), and those were logged BEFORE the tag
-- itself. Undo replayed in reverse log order, so it tried to put the tag back
-- on a card before the tag existed -> foreign key error.
--
-- Fix: undo now runs in two phases.
--   1. Reverse inserts and updates, newest first (as before).
--   2. Re-create deleted rows parent-first: boards, columns, tags, cards, then
--      the rows that hang off them (card tags, checklist items, links).
-- Only the order changed; all checks are the same as in 04_activity_undo.
-- =============================================================================

create function private.entity_rank(p_entity_type text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_entity_type
    when 'board'          then 1
    when 'board_column'   then 2
    when 'tag'            then 3
    when 'card'           then 4
    when 'card_tag'       then 5
    when 'checklist_item' then 6
    when 'card_link'      then 7
    else 9
  end;
$$;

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

-- "create or replace" keeps the existing grants; repeated here to be explicit.
revoke execute on function public.undo_operation(bigint) from public, anon;
grant execute on function public.undo_operation(bigint) to authenticated;
