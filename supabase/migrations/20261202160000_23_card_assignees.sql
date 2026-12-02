-- =============================================================================
-- 23 CARD ASSIGNEES
--
-- Redesign (Szymon, 2026-12-02): a card on a board can be assigned to people
-- on that board (its owner and members), at most 5. Claude can set them too.
-- * Assigning and unassigning are logged and can be undone, like tags.
-- * Moving a card to another board (or the inbox) removes its assignees, as it
--   already removes its tags (they belong to the old board's people).
-- * When someone leaves a board (or is removed), their assignments there go.
-- =============================================================================

create table public.card_assignees (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid(),   -- the board owner (set by the trigger, like every row)
  card_id     uuid not null,
  board_id    uuid not null,
  assignee_id uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (card_id, assignee_id),
  foreign key (card_id, user_id)  references public.cards (id, user_id)  on delete cascade deferrable initially immediate,
  foreign key (card_id, board_id) references public.cards (id, board_id) on delete cascade deferrable initially immediate
);
create index card_assignees_card_idx on public.card_assignees (card_id);
create index card_assignees_user_idx on public.card_assignees (user_id);
create index card_assignees_assignee_idx on public.card_assignees (assignee_id);
create index card_assignees_board_assignee_idx on public.card_assignees (board_id, assignee_id);
create index card_assignees_card_board_idx on public.card_assignees (card_id, board_id);

create trigger aa_set_row_owner before insert on public.card_assignees
  for each row execute function private.set_row_owner();

alter table public.card_assignees enable row level security;
revoke all on public.card_assignees from anon;
create policy "card_assignees: read shared" on public.card_assignees
  for select to authenticated using (private.card_role(card_id) is not null);
create policy "card_assignees: insert as editor" on public.card_assignees
  for insert to authenticated with check (private.can_edit_card(card_id));
create policy "card_assignees: delete as editor" on public.card_assignees
  for delete to authenticated using (private.can_edit_card(card_id));

-- Only people on the card's board, at most 5 per card. Security definer: it
-- checks membership of people the caller may not be allowed to list directly.
-- Undo puts rows back exactly as logged (the person may have left meanwhile:
-- then the foreign keys and this check still apply, and undo is refused).
create function private.check_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if not exists (select 1 from public.boards b where b.id = new.board_id and b.user_id = new.assignee_id)
     and not exists (select 1 from public.board_members m where m.board_id = new.board_id and m.user_id = new.assignee_id) then
    perform private.raise_limit('CB_NOT_ON_BOARD', 'Only people on this board can be assigned.');
  end if;
  if (select count(*) from public.card_assignees a where a.card_id = new.card_id) >= 5 then
    perform private.raise_limit('CB_LIMIT_ASSIGNEES', 'A card can have at most 5 people assigned.');
  end if;
  return new;
end;
$$;

create trigger check_assignee before insert on public.card_assignees
  for each row execute function private.check_assignee();

-- Leaving a board ends your assignments on it. Not logged: it follows from
-- the membership change, which is not undoable either.
create function private.unassign_former_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.skip_activity', 'on', true);
  delete from public.card_assignees where board_id = old.board_id and assignee_id = old.user_id;
  perform set_config('app.skip_activity', 'off', true);
  return old;
end;
$$;

create trigger unassign_former_member after delete on public.board_members
  for each row execute function private.unassign_former_member();

-- ---------------------------------------------------------------------------
-- Moving a card to another board removes its assignees too (same as 06 plus
-- one line, marked NEW).
-- ---------------------------------------------------------------------------
create or replace function public.move_card(
  p_card_id   uuid,
  p_board_id  uuid,
  p_column_id uuid,
  p_position  double precision
)
returns public.cards
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_card public.cards;
begin
  if (p_board_id is null) <> (p_column_id is null) then
    perform private.raise_limit('CB_INVALID_MOVE', 'Choose both a board and a column, or neither for the inbox.');
  end if;

  select * into v_card from public.cards where id = p_card_id for update;
  if not found then
    perform private.raise_limit('CB_NOT_FOUND', 'Card not found.');
  end if;

  if v_card.board_id is distinct from p_board_id then
    delete from public.card_tags where card_id = p_card_id;
    delete from public.card_assignees where card_id = p_card_id;  -- NEW in 23
  end if;

  update public.cards
     set board_id  = p_board_id,
         column_id = p_column_id,
         position  = p_position
   where id = p_card_id
  returning * into v_card;

  return v_card;
end;
$$;

-- ---------------------------------------------------------------------------
-- Activity log: assignees become a logged kind of row ("card_assignee").
-- Same functions as migrations 21/22 plus the new kind (marked NEW).
-- ---------------------------------------------------------------------------
alter table public.activity_log drop constraint activity_log_entity_type_check;
alter table public.activity_log add constraint activity_log_entity_type_check
  check (entity_type in ('board', 'board_column', 'tag', 'card', 'card_tag',
                         'checklist_item', 'card_link', 'card_comment', 'card_assignee'));

create or replace function private.entity_table(p_entity_type text)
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
    when 'card_comment'   then 'card_comments'
    when 'card_assignee'  then 'card_assignees'  -- NEW in 23
  end;
$$;

create or replace function private.entity_rank(p_entity_type text)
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
    when 'card_comment'   then 8
    when 'card_assignee'  then 8  -- NEW in 23
    else 9
  end;
$$;

create or replace function private.assert_no_dependents(p_entity_type text, p_id uuid)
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
            or exists (select 1 from public.card_tags where card_id = p_id)
            or exists (select 1 from public.card_comments where card_id = p_id)
            or exists (select 1 from public.card_attachments where card_id = p_id)
            or exists (select 1 from public.card_assignees where card_id = p_id);  -- NEW in 23
    else
      v_has := false;
  end case;

  if v_has then
    perform private.raise_limit('CB_UNDO_CONFLICT',
      'Something was added to this item after that change. Undo the newer change first.');
  end if;
end;
$$;

-- Same as migration 22 plus the new table name (NEW).
create or replace function private.log_activity()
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
  if coalesce(current_setting('app.skip_activity', true), '') = 'on' then
    return null;
  end if;

  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;

  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;

  v_row  := coalesce(v_new, v_old);
  v_user := (v_row ->> 'user_id')::uuid;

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
    when 'card_comments'   then 'card_comment'
    when 'card_assignees'  then 'card_assignee'  -- NEW in 23
  end;

  v_actor := private.current_actor();
  if v_actor = 'claude' then
    perform private.assert_claude_rate_limit(coalesce(auth.uid(), v_user));
  end if;

  insert into public.activity_log
    (user_id, actor_id, tx_id, entity_type, entity_id, board_id, card_id,
     actor, action, before, after, undo_of_tx)
  values (
    v_user,
    coalesce(auth.uid(), v_user),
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

create trigger log_activity after insert or update or delete on public.card_assignees
  for each row execute function private.log_activity();
