-- =============================================================================
-- 04 ACTIVITY LOG, UNDO, PERMANENT DELETE, CLAUDE WRITE LIMIT
--
-- * Every insert/update/delete on a content table is recorded by one trigger,
--   with the full row before and after the change.
-- * Changes made in the same database transaction share a tx_id. One app or
--   MCP action = one transaction = one undoable entry.
-- * Who made the change: tokens issued through the OAuth sign-in used by the
--   MCP server carry a "client_id" claim (Supabase OAuth 2.1 server docs);
--   normal browser sessions do not. So: client_id present -> 'claude'.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.current_actor()
returns public.actor
language sql
stable
set search_path = ''
as $$
  select case
    when nullif(auth.jwt() ->> 'client_id', '') is not null then 'claude'::public.actor
    else 'user'::public.actor
  end;
$$;

create function private.entity_table(p_entity_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_entity_type
    when 'board'          then 'boards'
    when 'board_column'   then 'board_columns'
    when 'tag'            then 'tags'
    when 'card'           then 'cards'
    when 'card_tag'       then 'card_tags'
    when 'checklist_item' then 'checklist_items'
    when 'card_link'      then 'card_links'
  end;
$$;

-- Two row snapshots are "the same" if they match ignoring updated_at and
-- position. Position is ignored because renumbering (06) silently tidies
-- positions; it only affects order, never content.
create function private.same_row(p_a jsonb, p_b jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_a is null and p_b is null then true
    when p_a is null or p_b is null then false
    else (p_a - 'updated_at' - 'position') = (p_b - 'updated_at' - 'position')
  end;
$$;

-- ---------------------------------------------------------------------------
-- Claude write limit: at most 30 operations (transactions) per 60 seconds.
-- Security definer: reads activity_log regardless of the caller.
-- ---------------------------------------------------------------------------
create function private.assert_claude_rate_limit(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ops integer;
begin
  select count(distinct tx_id) into v_ops
    from public.activity_log
   where user_id = p_user_id
     and actor = 'claude'
     and created_at > now() - interval '60 seconds'
     and tx_id <> txid_current();
  if v_ops >= 30 then
    perform private.raise_limit('CB_RATE_LIMIT', 'Claude can make at most 30 changes per minute. Try again shortly.');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Audit trigger. Security definer because users have no insert rights on
-- activity_log; the function only ever writes a row about the row that
-- triggered it, owned by that row's user.
-- ---------------------------------------------------------------------------
create function private.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old    jsonb;
  v_new    jsonb;
  v_row    jsonb;
  v_user   uuid;
  v_entity text;
  v_actor  public.actor;
begin
  -- Set by system operations (new-user setup, permanent delete, renumbering).
  if coalesce(current_setting('app.skip_activity', true), '') = 'on' then
    return null;
  end if;

  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;

  -- An update that changed nothing (except updated_at) is not worth logging.
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;

  v_row  := coalesce(v_new, v_old);
  v_user := (v_row ->> 'user_id')::uuid;

  -- During account deletion the user is already gone: nothing to log.
  if not exists (select 1 from auth.users where id = v_user) then
    return null;
  end if;

  v_entity := case tg_table_name
    when 'boards'          then 'board'
    when 'board_columns'   then 'board_column'
    when 'tags'            then 'tag'
    when 'cards'           then 'card'
    when 'card_tags'       then 'card_tag'
    when 'checklist_items' then 'checklist_item'
    when 'card_links'      then 'card_link'
  end;

  v_actor := private.current_actor();
  if v_actor = 'claude' then
    perform private.assert_claude_rate_limit(v_user);
  end if;

  insert into public.activity_log
    (user_id, tx_id, entity_type, entity_id, board_id, card_id,
     actor, action, before, after, undo_of_tx)
  values (
    v_user,
    txid_current(),
    v_entity,
    (v_row ->> 'id')::uuid,
    case when v_entity = 'board' then (v_row ->> 'id')::uuid else (v_row ->> 'board_id')::uuid end,
    case when v_entity = 'card'  then (v_row ->> 'id')::uuid else (v_row ->> 'card_id')::uuid end,
    v_actor,
    lower(tg_op),
    v_old,
    v_new,
    nullif(current_setting('app.undo_of_tx', true), '')::bigint
  );

  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['boards', 'board_columns', 'tags', 'cards',
                           'card_tags', 'checklist_items', 'card_links']
  loop
    execute format(
      'create trigger log_activity after insert or update or delete on public.%I
         for each row execute function private.log_activity()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Undo needs to delete a row it re-created only if nothing newer hangs off it,
-- otherwise the delete would cascade into later work.
-- ---------------------------------------------------------------------------
create function private.assert_no_dependents(p_entity_type text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_has boolean := false;
begin
  case p_entity_type
    when 'board' then
      v_has := exists (select 1 from public.board_columns where board_id = p_id)
            or exists (select 1 from public.tags where board_id = p_id)
            or exists (select 1 from public.cards where board_id = p_id);
    when 'board_column' then
      v_has := exists (select 1 from public.cards where column_id = p_id);
    when 'tag' then
      v_has := exists (select 1 from public.card_tags where tag_id = p_id);
    when 'card' then
      v_has := exists (select 1 from public.checklist_items where card_id = p_id)
            or exists (select 1 from public.card_links where card_id = p_id)
            or exists (select 1 from public.card_tags where card_id = p_id);
    else
      v_has := false;
  end case;

  if v_has then
    perform private.raise_limit('CB_UNDO_CONFLICT',
      'Something was added to this item after that change. Undo the newer change first.');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- undo_operation(tx_id): reverse one logged action.
--
-- Security definer: it must mark log entries as undone (users cannot write
-- the log). Safety: it only touches rows named in the CALLER's own log
-- entries, and the restored rows carry that same user_id.
-- ---------------------------------------------------------------------------
create function public.undo_operation(p_tx_id bigint)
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

  -- Same lock as the limit triggers: one change at a time per user.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  if not exists (select 1 from public.activity_log where tx_id = p_tx_id and user_id = v_user) then
    perform private.raise_limit('CB_NOT_FOUND', 'That change no longer exists in your history.');
  end if;

  if exists (select 1 from public.activity_log
              where tx_id = p_tx_id and user_id = v_user and undone_at is not null) then
    perform private.raise_limit('CB_ALREADY_UNDONE', 'That change was already undone.');
  end if;

  -- Not undoable: an undo itself, and permanent deletes (no content kept).
  if exists (select 1 from public.activity_log
              where tx_id = p_tx_id and user_id = v_user
                and (undo_of_tx is not null or (action = 'delete' and before is null))) then
    perform private.raise_limit('CB_UNDO_NOT_ALLOWED', 'This change cannot be undone.');
  end if;

  -- 1. Conflict check: every item must still look exactly as this change left it.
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

  -- 2. Apply the reverse of each step, newest step first.
  perform set_config('app.undo_of_tx', p_tx_id::text, true);

  for e in
    select * from public.activity_log
     where tx_id = p_tx_id and user_id = v_user
     order by id desc
  loop
    v_table := private.entity_table(e.entity_type);

    if e.action = 'insert' then
      perform private.assert_no_dependents(e.entity_type, e.entity_id);
      execute format('delete from public.%I where id = $1', v_table) using e.entity_id;

    elsif e.action = 'update' then
      -- Restore every column except identity and timestamps.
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

-- ---------------------------------------------------------------------------
-- delete_permanently('card' | 'board', id): only for archived items, never by
-- Claude. Removes the item (boards take their columns, tags and cards with
-- them) and its history, then leaves one entry without any content.
-- ---------------------------------------------------------------------------
create function public.delete_permanently(p_entity_type text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  v_archived timestamptz;
begin
  if v_user is null then
    perform private.raise_limit('CB_NOT_AUTHENTICATED', 'Please sign in again.');
  end if;

  if private.current_actor() = 'claude' then
    perform private.raise_limit('CB_FORBIDDEN', 'Claude cannot delete anything.');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  if p_entity_type = 'card' then
    select archived_at into v_archived from public.cards where id = p_id and user_id = v_user;
  elsif p_entity_type = 'board' then
    select archived_at into v_archived from public.boards where id = p_id and user_id = v_user;
  else
    perform private.raise_limit('CB_INVALID', 'Only cards and boards can be deleted permanently.');
  end if;

  if not found then
    perform private.raise_limit('CB_NOT_FOUND', 'Not found.');
  end if;
  if v_archived is null then
    perform private.raise_limit('CB_NOT_ARCHIVED', 'Archive it first; permanent delete is only possible from the archive.');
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

-- ---------------------------------------------------------------------------
-- Who may call what. Postgres lets everyone execute new functions by default,
-- so that is switched off and granted back only where intended.
-- ---------------------------------------------------------------------------
revoke execute on function public.undo_operation(bigint) from public, anon;
revoke execute on function public.delete_permanently(text, uuid) from public, anon;
grant execute on function public.undo_operation(bigint) to authenticated;
grant execute on function public.delete_permanently(text, uuid) to authenticated;
