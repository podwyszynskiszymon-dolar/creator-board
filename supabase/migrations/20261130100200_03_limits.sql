-- =============================================================================
-- 03 LIMITS (anti-spam) and column-removal rules
--
-- Checked in the database so no path (app, MCP, direct API call) can skip them.
-- Errors use a short code in the message (e.g. CB_LIMIT_BOARDS) that the app
-- turns into a friendly sentence; the detail explains it for humans.
--
-- Counts filter on user_id / board_id / card_id explicitly, so they are correct
-- whether or not row-level security is active for the caller.
-- =============================================================================

create function private.raise_limit(p_code text, p_detail text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using message = p_code, detail = p_detail, errcode = 'P0001';
end;
$$;

-- ---------------------------------------------------------------------------
-- One trigger function for all tables. It runs BEFORE INSERT (and for cards
-- also BEFORE UPDATE when a card moves to another board or to the inbox).
-- ---------------------------------------------------------------------------
create function private.enforce_limits()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  -- Two requests at the same moment could both see "19 boards" and both insert.
  -- This lock makes requests from the same user wait for each other until the
  -- end of their transaction, so the count is always accurate.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

  case tg_table_name
    when 'boards' then
      select count(*) into v_count from public.boards where user_id = new.user_id;
      if v_count >= 20 then
        perform private.raise_limit('CB_LIMIT_BOARDS', 'You can have at most 20 boards (archived ones count too).');
      end if;

    when 'board_columns' then
      select count(*) into v_count from public.board_columns where board_id = new.board_id;
      if v_count >= 12 then
        perform private.raise_limit('CB_LIMIT_COLUMNS', 'A board can have at most 12 columns.');
      end if;

    when 'tags' then
      select count(*) into v_count from public.tags where board_id = new.board_id;
      if v_count >= 30 then
        perform private.raise_limit('CB_LIMIT_TAGS', 'A board can have at most 30 tags.');
      end if;

    when 'cards' then
      -- On update, only check when the card changes board (or goes to/from the inbox).
      if tg_op = 'UPDATE' and new.board_id is not distinct from old.board_id then
        return new;
      end if;
      if new.board_id is null then
        select count(*) into v_count from public.cards
          where user_id = new.user_id and board_id is null;
        if v_count >= 200 then
          perform private.raise_limit('CB_LIMIT_INBOX', 'The inbox can hold at most 200 cards.');
        end if;
      else
        select count(*) into v_count from public.cards where board_id = new.board_id;
        if v_count >= 500 then
          perform private.raise_limit('CB_LIMIT_CARDS', 'A board can have at most 500 cards (archived ones count too).');
        end if;
      end if;

    when 'checklist_items' then
      select count(*) into v_count from public.checklist_items where card_id = new.card_id;
      if v_count >= 20 then
        perform private.raise_limit('CB_LIMIT_CHECKLIST', 'A card can have at most 20 checklist items.');
      end if;

    when 'card_links' then
      select count(*) into v_count from public.card_links where card_id = new.card_id;
      if v_count >= 10 then
        perform private.raise_limit('CB_LIMIT_LINKS', 'A card can have at most 10 links.');
      end if;

    else
      null;
  end case;

  return new;
end;
$$;

create trigger enforce_limits before insert on public.boards
  for each row execute function private.enforce_limits();
create trigger enforce_limits before insert on public.board_columns
  for each row execute function private.enforce_limits();
create trigger enforce_limits before insert on public.tags
  for each row execute function private.enforce_limits();
create trigger enforce_limits before insert or update of board_id on public.cards
  for each row execute function private.enforce_limits();
create trigger enforce_limits before insert on public.checklist_items
  for each row execute function private.enforce_limits();
create trigger enforce_limits before insert on public.card_links
  for each row execute function private.enforce_limits();

-- ---------------------------------------------------------------------------
-- Removing a column: only when it is empty (archived cards included) and the
-- board keeps at least 2 columns. Skipped when the whole board is being
-- deleted, because then its columns and cards go together.
-- ---------------------------------------------------------------------------
create function private.guard_column_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_remaining integer;
begin
  -- During a board deletion the board row is already gone at this point.
  if not exists (select 1 from public.boards where id = old.board_id) then
    return old;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(old.user_id::text, 0));

  if exists (select 1 from public.cards where column_id = old.id) then
    perform private.raise_limit('CB_COLUMN_NOT_EMPTY',
      'Move or delete all cards in this column (archived ones too) before removing it.');
  end if;

  -- Skipped while undoing (04_activity_undo): undoing "create board" removes
  -- its columns first and then the board itself.
  if coalesce(current_setting('app.undo_of_tx', true), '') = '' then
    select count(*) into v_remaining from public.board_columns
      where board_id = old.board_id and id <> old.id;
    if v_remaining < 2 then
      perform private.raise_limit('CB_MIN_COLUMNS', 'A board needs at least 2 columns.');
    end if;
  end if;

  return old;
end;
$$;

create trigger guard_column_delete before delete on public.board_columns
  for each row execute function private.guard_column_delete();
