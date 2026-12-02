-- =============================================================================
-- 21 CARD COMMENTS
--
-- Redesign (Szymon, 2026-12-02): cards get comments. People write them in the
-- app; Claude can read them and add new ones (never edit or delete).
-- * Plain text, 1-2,000 characters, at most 200 per card.
-- * Who wrote it (author_id) and whether it came through Claude (actor) are
--   set by the database, never taken from the request.
-- * The author can edit (edited_at is set) and delete their own comments.
-- * Comments are content like checklist items: every add, edit and delete is
--   in the activity log and can be undone.
-- * user_id is the card owner (like every content row), so deleting the card
--   or the account removes its comments. If the author's account is deleted,
--   their comments on other people's cards stay without a name (migration 22
--   makes that possible).
-- =============================================================================

create table public.card_comments (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid(),
  card_id    uuid not null,
  author_id  uuid default auth.uid() references auth.users (id) on delete set null,
  actor      public.actor not null default 'user',
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  edited_at  timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.cards (id, user_id)
    on delete cascade deferrable initially immediate
);
create index card_comments_card_created_idx on public.card_comments (card_id, created_at);
create index card_comments_user_idx on public.card_comments (user_id);
create index card_comments_author_idx on public.card_comments (author_id);

create trigger set_updated_at before update on public.card_comments
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security. Reading and adding: your own cards' comments. Editing
-- and deleting: only your own comments, and never through Claude.
-- ---------------------------------------------------------------------------
alter table public.card_comments enable row level security;
revoke all on public.card_comments from anon;

create policy "card_comments: read own" on public.card_comments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "card_comments: insert own" on public.card_comments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "card_comments: update own as author" on public.card_comments
  for update to authenticated
  using ((select auth.uid()) = author_id and (select private.current_actor()) = 'user')
  with check ((select auth.uid()) = author_id);
create policy "card_comments: delete own as author" on public.card_comments
  for delete to authenticated
  using ((select auth.uid()) = author_id and (select private.current_actor()) = 'user');

-- ---------------------------------------------------------------------------
-- Author, actor and the edit time come from the database, not the request.
-- On edit only the text may change. Max 200 comments per card.
-- Undo restores rows exactly as logged, so it is left alone here.
-- ---------------------------------------------------------------------------
create function private.prepare_comment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.undo_of_tx', true), '') <> '' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
    if (select count(*) from public.card_comments where card_id = new.card_id) >= 200 then
      perform private.raise_limit('CB_LIMIT_COMMENTS', 'A card can have at most 200 comments.');
    end if;
    new.author_id := auth.uid();
    new.actor     := private.current_actor();
    new.edited_at := null;
    new.created_at := now();
  else
    new.card_id    := old.card_id;
    new.author_id  := old.author_id;
    new.actor      := old.actor;
    new.created_at := old.created_at;
    if new.body is distinct from old.body then
      new.edited_at := now();
    else
      new.edited_at := old.edited_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger prepare_comment before insert or update on public.card_comments
  for each row execute function private.prepare_comment();

-- ---------------------------------------------------------------------------
-- Activity log: comments become a logged kind of row ("card_comment").
-- The functions below are the same as before plus the new kind (marked NEW).
-- ---------------------------------------------------------------------------
alter table public.activity_log drop constraint activity_log_entity_type_check;
alter table public.activity_log add constraint activity_log_entity_type_check
  check (entity_type in ('board', 'board_column', 'tag', 'card',
                         'card_tag', 'checklist_item', 'card_link', 'card_comment'));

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
    when 'card_comment'   then 'card_comments'  -- NEW in 21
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
    when 'card_comment'   then 8  -- NEW in 21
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
            or exists (select 1 from public.card_comments where card_id = p_id)      -- NEW in 21
            or exists (select 1 from public.card_attachments where card_id = p_id);  -- NEW in 21
    else
      v_has := false;
  end case;

  if v_has then
    perform private.raise_limit('CB_UNDO_CONFLICT',
      'Something was added to this item after that change. Undo the newer change first.');
  end if;
end;
$$;

-- Same as migration 04, plus the new table name (NEW).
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
    when 'card_comments'   then 'card_comment'  -- NEW in 21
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

create trigger log_activity after insert or update or delete on public.card_comments
  for each row execute function private.log_activity();

-- The Activity page leaves long text out of what it returns; comment text too.
-- Same function as migration 18 except 'body' in the two lists (marked NEW).
create or replace function public.activity_feed(
  p_before_id bigint default null,
  p_actor     public.actor default null,
  p_limit     integer default 30,
  p_card_id   uuid default null
)
returns table (
  tx_id          bigint,
  last_id        bigint,
  created_at     timestamptz,
  actor          public.actor,
  row_count      integer,
  undone         boolean,
  is_undo        boolean,
  can_undo       boolean,
  entity_type    text,
  action         text,
  changed_fields text[],
  before         jsonb,
  after          jsonb,
  board_name     text,
  card_title     text,
  tag_name       text,
  from_column    text,
  to_column      text,
  from_board     text,
  to_board       text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with changes as (
    select l.tx_id,
           max(l.id)                                    as last_id,
           max(l.created_at)                            as created_at,
           bool_or(l.actor = 'claude')                  as by_claude,
           count(*)::integer                            as row_count,
           bool_or(l.undone_at is not null)             as undone,
           bool_or(l.undo_of_tx is not null)            as is_undo,
           bool_or(l.action = 'delete' and l.before is null) as erased
      from public.activity_log l
     where l.user_id = (select auth.uid())
       and l.created_at >= now() - interval '30 days'
     group by l.tx_id
    having (p_before_id is null or max(l.id) < p_before_id)
       and (p_actor is null or bool_or(l.actor = p_actor))
       and (p_card_id is null or bool_or(l.card_id = p_card_id))
     order by last_id desc
     limit least(greatest(p_limit, 1), 100)
  )
  select c.tx_id,
         c.last_id,
         c.created_at,
         case when c.by_claude then 'claude'::public.actor else 'user'::public.actor end,
         c.row_count,
         c.undone,
         c.is_undo,
         not (c.undone or c.is_undo or c.erased),
         m.entity_type,
         m.action,
         case when m.action = 'update' then
           array(select k from jsonb_object_keys(m.after) as k
                  where k <> 'updated_at' and m.before -> k is distinct from m.after -> k
                  order by k)
         else '{}'::text[] end,
         m.before - array['description', 'blocked_reason', 'body', 'user_id', 'created_at', 'updated_at'],  -- NEW: body
         m.after  - array['description', 'blocked_reason', 'body', 'user_id', 'created_at', 'updated_at'],  -- NEW: body
         b.name,
         cd.title,
         tg.name,
         fc.name,
         tc.name,
         fb.name,
         tb.name
    from changes c
    cross join lateral (
      select l.*
        from public.activity_log l
       where l.tx_id = c.tx_id
         and l.user_id = (select auth.uid())
       order by case l.entity_type
                  when 'board'        then 1
                  when 'board_column' then 2
                  when 'tag'          then 3
                  when 'card'         then 4
                  else 5
                end,
                l.id
       limit 1
    ) m
    left join public.boards        b  on b.id  = m.board_id
    left join public.cards         cd on cd.id = m.card_id
    left join public.tags          tg on m.entity_type = 'card_tag'
                                     and tg.id = (coalesce(m.after, m.before) ->> 'tag_id')::uuid
    left join public.board_columns fc on fc.id = (m.before ->> 'column_id')::uuid
    left join public.board_columns tc on tc.id = (m.after  ->> 'column_id')::uuid
    left join public.boards        fb on fb.id = (m.before ->> 'board_id')::uuid
    left join public.boards        tb on tb.id = (m.after  ->> 'board_id')::uuid
   order by c.last_id desc;
$$;
