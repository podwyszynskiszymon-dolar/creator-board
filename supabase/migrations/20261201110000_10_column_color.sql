-- =============================================================================
-- 10 COLUMN COLOR
--
-- Optional color per column (shown as a colored top edge and dot on the board).
-- Empty (null) = no color. Same 10-color palette as boards and tags.
-- Changes are logged and undoable like every other column change.
-- =============================================================================

alter table public.board_columns
  add column color public.palette_color;
