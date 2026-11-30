-- =============================================================================
-- 08 CREATE BOARD: a board and its default columns in one transaction
--
-- One transaction = one activity-log entry, so "undo" removes the new board
-- and its columns together (undo deletes the columns first, then the board).
-- Runs as the caller (security invoker): row-level security and the limit
-- triggers apply exactly as for any other insert.
-- =============================================================================

create function public.create_board(
  p_name  text,
  p_color public.palette_color,
  p_icon  text
)
returns public.boards
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_board    public.boards;
  v_position double precision;
begin
  -- New boards go to the end of the list.
  select coalesce(max(position), 0) + 1000 into v_position
    from public.boards
   where user_id = (select auth.uid());

  insert into public.boards (name, color, icon, position)
  values (p_name, p_color, p_icon, v_position)
  returning * into v_board;

  insert into public.board_columns (board_id, name, position)
  select v_board.id, c.name, c.ord * 1000
    from unnest(array['Idea', 'To do', 'In progress', 'Review', 'Done'])
         with ordinality as c(name, ord);

  return v_board;
end;
$$;

revoke execute on function public.create_board(text, public.palette_color, text) from public, anon;
grant execute on function public.create_board(text, public.palette_color, text) to authenticated;
