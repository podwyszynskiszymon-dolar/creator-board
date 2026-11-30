-- =============================================================================
-- 07 INDEXES FOR COMPOSITE FOREIGN KEYS
--
-- Found by the Supabase performance advisor. Postgres does not index the
-- referencing side of a foreign key automatically. Without these indexes,
-- deleting a board or card (and the cascades) must scan whole child tables.
-- The column order matches each foreign key exactly.
-- =============================================================================

create index board_columns_board_user_idx   on public.board_columns (board_id, user_id);
create index tags_board_user_idx            on public.tags (board_id, user_id);
create index cards_board_user_idx           on public.cards (board_id, user_id);
create index cards_column_board_idx         on public.cards (column_id, board_id);
create index card_tags_card_user_idx        on public.card_tags (card_id, user_id);
create index card_tags_tag_board_idx        on public.card_tags (tag_id, board_id);
create index checklist_items_card_user_idx  on public.checklist_items (card_id, user_id);
create index card_links_card_user_idx       on public.card_links (card_id, user_id);

-- Now covered by the composite indexes above.
drop index public.cards_column_idx;
drop index public.card_tags_tag_idx;
