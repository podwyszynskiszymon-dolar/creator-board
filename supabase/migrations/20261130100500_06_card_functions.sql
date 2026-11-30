-- =============================================================================
-- 06 CARD FUNCTIONS: moving cards and tidying positions
--
-- These run as the caller ("security invoker"), so row-level security still
-- applies: you can only move or renumber your own cards.
-- Each call is one transaction, so a move is one undoable activity entry.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- move_card: change a card's board, column and/or position.
-- Pass board and column both empty to move the card to the inbox.
-- Tags belong to a board, so moving to another board removes the card's tags
-- first (undo puts them back).
-- ---------------------------------------------------------------------------
create function public.move_card(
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
-- renumber_cards: when the gap between two neighbours gets too small to find
-- a midpoint, reset positions in a column (or the inbox, if p_column_id is
-- empty) to 1000, 2000, 3000... keeping the same order. Not logged: it only
-- changes order numbers, never what the user sees.
-- ---------------------------------------------------------------------------
create function public.renumber_cards(p_column_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform set_config('app.skip_activity', 'on', true);

  update public.cards c
     set position = r.rn * 1000
    from (select id, row_number() over (order by position, created_at, id) as rn
            from public.cards
           where (p_column_id is not null and column_id = p_column_id)
              or (p_column_id is null and board_id is null and user_id = (select auth.uid()))
         ) r
   where c.id = r.id;

  perform set_config('app.skip_activity', 'off', true);
end;
$$;

revoke execute on function public.move_card(uuid, uuid, uuid, double precision) from public, anon;
revoke execute on function public.renumber_cards(uuid) from public, anon;
grant execute on function public.move_card(uuid, uuid, uuid, double precision) to authenticated;
grant execute on function public.renumber_cards(uuid) to authenticated;
