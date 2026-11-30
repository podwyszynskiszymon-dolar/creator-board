-- =============================================================================
-- 01 SCHEMA: types, tables, constraints, indexes
--
-- Design rules
-- * Every row has a user_id. Row-level security (02_rls) uses it to show each
--   user only their own data, so the app is ready for more users later.
-- * Consistency is enforced by the database itself with composite foreign keys
--   (two columns pointing at two columns). Even buggy app code cannot, for
--   example, put a tag from board A on a card in board B.
-- * Deleting a user removes all their data through "on delete cascade".
--   Top-level tables (profiles, boards, cards, activity_log) reference
--   auth.users directly; child tables reach the user through their parent.
-- =============================================================================

-- Internal helper functions live in a schema that the public API (PostgREST)
-- does not expose, so they can never be called directly from the browser or by
-- Claude. Signed-in users get USAGE only so triggers can run these functions
-- inside their own requests.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.priority as enum ('none', 'low', 'medium', 'high');
create type public.theme_mode as enum ('light', 'dark', 'system');
create type public.actor as enum ('user', 'claude');

-- A "domain" is a reusable type with a built-in rule: only these 10 color names.
create domain public.palette_color as text
  check (value in ('slate', 'red', 'orange', 'amber', 'green',
                   'teal', 'blue', 'indigo', 'violet', 'pink'));

-- ---------------------------------------------------------------------------
-- updated_at: set automatically on every update
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per user (theme preferences)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  theme_mode   public.theme_mode    not null default 'system',
  accent_color public.palette_color not null default 'indigo',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- boards
-- ---------------------------------------------------------------------------
create table public.boards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  color       public.palette_color not null default 'indigo',
  -- Icon name from the app's curated lucide list; the app validates the name.
  icon        text not null default 'layout-grid' check (char_length(icon) between 1 and 40),
  position    double precision not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Targets for composite foreign keys from child tables.
  unique (id, user_id)
);
create index boards_user_position_idx on public.boards (user_id, position);

-- ---------------------------------------------------------------------------
-- board_columns ("columns" would be confusing next to SQL columns)
-- ---------------------------------------------------------------------------
create table public.board_columns (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid(),
  board_id   uuid not null,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  position   double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, board_id),
  -- The column belongs to the same user as its board.
  foreign key (board_id, user_id) references public.boards (id, user_id) on delete cascade
);
create index board_columns_board_position_idx on public.board_columns (board_id, position);
create index board_columns_user_idx on public.board_columns (user_id);

-- ---------------------------------------------------------------------------
-- tags (managed per board)
-- ---------------------------------------------------------------------------
create table public.tags (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid(),
  board_id   uuid not null,
  name       text not null check (char_length(btrim(name)) between 1 and 30),
  color      public.palette_color not null default 'slate',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, board_id),
  foreign key (board_id, user_id) references public.boards (id, user_id) on delete cascade
);
-- Tag names are unique per board, ignoring upper/lower case.
create unique index tags_board_name_uq on public.tags (board_id, lower(name));
create index tags_user_idx on public.tags (user_id);

-- ---------------------------------------------------------------------------
-- cards (board_id and column_id both empty = the card is in the inbox)
-- ---------------------------------------------------------------------------
create table public.cards (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  board_id       uuid,
  column_id      uuid,
  title          text not null check (char_length(btrim(title)) between 1 and 200),
  description    text not null default '' check (char_length(description) <= 10000),
  priority       public.priority not null default 'none',
  position       double precision not null default 0,
  due_date       date,
  blocked_reason text check (blocked_reason is null
                             or char_length(btrim(blocked_reason)) between 1 and 500),
  archived_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id),
  unique (id, board_id),
  -- Either in the inbox (both empty) or on a board in one of its columns (both set).
  constraint cards_inbox_or_column check ((board_id is null) = (column_id is null)),
  -- The board belongs to the same user.
  foreign key (board_id, user_id) references public.boards (id, user_id) on delete cascade,
  -- The column belongs to the card's board.
  foreign key (column_id, board_id) references public.board_columns (id, board_id) on delete cascade
);
create index cards_user_idx on public.cards (user_id);
create index cards_board_column_position_idx on public.cards (board_id, column_id, position);
create index cards_column_idx on public.cards (column_id);
create index cards_inbox_idx on public.cards (user_id, position) where board_id is null;

-- ---------------------------------------------------------------------------
-- card_tags: which tags are on which card
-- board_id is stored here so both foreign keys below can check that the card
-- and the tag are on the same board.
-- ---------------------------------------------------------------------------
create table public.card_tags (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid(),
  card_id    uuid not null,
  tag_id     uuid not null,
  board_id   uuid not null,
  created_at timestamptz not null default now(),
  unique (card_id, tag_id),
  foreign key (card_id, user_id)  references public.cards (id, user_id)  on delete cascade,
  foreign key (card_id, board_id) references public.cards (id, board_id) on delete cascade,
  foreign key (tag_id, board_id)  references public.tags (id, board_id)  on delete cascade
);
create index card_tags_tag_idx on public.card_tags (tag_id);
create index card_tags_user_idx on public.card_tags (user_id);
create index card_tags_card_board_idx on public.card_tags (card_id, board_id);

-- ---------------------------------------------------------------------------
-- checklist_items
-- ---------------------------------------------------------------------------
create table public.checklist_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid(),
  card_id    uuid not null,
  text       text not null check (char_length(btrim(text)) between 1 and 300),
  done       boolean not null default false,
  position   double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.cards (id, user_id) on delete cascade
);
create index checklist_items_card_position_idx on public.checklist_items (card_id, position);
create index checklist_items_user_idx on public.checklist_items (user_id);

-- ---------------------------------------------------------------------------
-- card_links (only http/https URLs; blocks javascript: and data: links)
-- ---------------------------------------------------------------------------
create table public.card_links (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid(),
  card_id    uuid not null,
  url        text not null check (char_length(url) <= 2000 and url ~* '^https?://[^[:space:]]+$'),
  label      text check (label is null or char_length(btrim(label)) between 1 and 100),
  position   double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.cards (id, user_id) on delete cascade
);
create index card_links_card_idx on public.card_links (card_id, position);
create index card_links_user_idx on public.card_links (user_id);

-- ---------------------------------------------------------------------------
-- activity_log: every change, with before/after values, for history and undo.
-- Rows are written only by the audit trigger (04_activity_undo).
-- ---------------------------------------------------------------------------
create table public.activity_log (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  -- All row changes made in one database transaction share a tx_id, so a
  -- multi-step action (e.g. move card + remove its tags) is one undoable entry.
  tx_id       bigint not null,
  entity_type text not null check (entity_type in ('board', 'board_column', 'tag', 'card',
                                                   'card_tag', 'checklist_item', 'card_link')),
  entity_id   uuid not null,
  -- Context, so permanently deleting a board or card can also remove its history.
  board_id    uuid,
  card_id     uuid,
  actor       public.actor not null,
  action      text not null check (action in ('insert', 'update', 'delete')),
  before      jsonb,
  after       jsonb,
  -- Set on the entries an undo creates: which transaction they reversed.
  undo_of_tx  bigint,
  created_at  timestamptz not null default now(),
  undone_at   timestamptz
);
create index activity_log_user_created_idx on public.activity_log (user_id, created_at desc);
create index activity_log_user_tx_idx on public.activity_log (user_id, tx_id);
create index activity_log_entity_idx on public.activity_log (entity_type, entity_id);
create index activity_log_board_idx on public.activity_log (board_id);
create index activity_log_card_idx on public.activity_log (card_id);
create index activity_log_created_idx on public.activity_log (created_at);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.boards
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.board_columns
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.tags
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.cards
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.checklist_items
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.card_links
  for each row execute function private.set_updated_at();
