-- =============================================================================
-- 24 DUPLICATE CARD
--
-- Szymon, 2026-12-03: a card can be duplicated. The copy gets the content
-- only: title (with a " (copy)" suffix chosen by the app, in the app's
-- language), description, priority, due date, estimate, tags, the checklist
-- (every item unticked) and links. Not copied: comments, attachments,
-- assignees, the blocked reason and (later) tracked time.
--
-- * One function call = one transaction = one tx_id in the activity log, so a
--   single Undo removes the copy with everything that came with it.
-- * SECURITY INVOKER: it runs as the caller, so row-level security, the card
--   number trigger and every limit (cards per board, inbox size, checklist,
--   links) apply exactly as for a card added by hand.
-- * The copy goes right under the original, in the same column (or inbox).
-- =============================================================================

create function public.duplicate_card(p_card_id uuid, p_title text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_card public.cards;
  v_next double precision;
  v_new  uuid;
begin
  select * into v_card from public.cards where id = p_card_id;
  if not found then
    perform private.raise_limit('CB_NOT_FOUND', 'Card not found.');
  end if;
  if v_card.archived_at is not null then
    perform private.raise_limit('CB_CARD_ARCHIVED', 'Restore the card before duplicating it.');
  end if;
  -- Viewers of a shared board can see the card but not add one (a clear
  -- message instead of a row-level security error).
  if not private.can_edit_card(p_card_id) then
    perform private.raise_limit('CB_FORBIDDEN', 'You can only view this board.');
  end if;

  -- The place right under the original: halfway to the next card, or 1000
  -- further when it is the last one. When the gap is too small, number the
  -- list 1000, 2000, ... first (renumber_cards keeps the order).
  for i in 1..2 loop
    select min(c.position) into v_next
      from public.cards c
     where c.position > v_card.position
       and ((v_card.column_id is not null and c.column_id = v_card.column_id)
         or (v_card.column_id is null and c.board_id is null and c.user_id = v_card.user_id));
    exit when v_next is null or v_next - v_card.position > 0.001 or i = 2;
    perform public.renumber_cards(v_card.column_id);
    select * into v_card from public.cards where id = p_card_id;
  end loop;

  insert into public.cards (board_id, column_id, title, description, priority, due_date,
                            estimate_minutes, position)
  values (v_card.board_id, v_card.column_id, left(btrim(p_title), 200), v_card.description,
          v_card.priority, v_card.due_date, v_card.estimate_minutes,
          coalesce((v_card.position + v_next) / 2, v_card.position + 1000))
  returning id into v_new;

  insert into public.card_tags (card_id, tag_id, board_id)
  select v_new, t.tag_id, t.board_id
    from public.card_tags t
   where t.card_id = p_card_id;

  insert into public.checklist_items (card_id, text, done, position)
  select v_new, i.text, false, i.position
    from public.checklist_items i
   where i.card_id = p_card_id;

  insert into public.card_links (card_id, url, label, position)
  select v_new, l.url, l.label, l.position
    from public.card_links l
   where l.card_id = p_card_id;

  return v_new;
end;
$$;

revoke execute on function public.duplicate_card(uuid, text) from public, anon;
grant execute on function public.duplicate_card(uuid, text) to authenticated;
