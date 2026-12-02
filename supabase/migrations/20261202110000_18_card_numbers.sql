-- =============================================================================
-- 18 CARD NUMBERS, ONE CARD'S HISTORY, UNDO THAT TOLERATES NEW COLUMNS
--
-- Redesign (Szymon, 2026-12-02):
-- 1. Every board gets a short key (2-5 capital letters, e.g. "GAM") and every
--    card on a board a number, shown as GAM-012. Numbers are never reused:
--    a per-board counter only goes up. Inbox cards have no number; a card that
--    moves to another board gets that board's next number.
-- 2. activity_feed can show the history of one card (the card panel's
--    Activity tab).
-- 3. Undo and its "changed since?" check only look at the fields the logged
--    snapshot knew about. Without this, every change logged before this
--    migration would look "changed since" (the new key / number fields) and
--    undoing it would try to write NULL into them.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1a. Board keys
-- ---------------------------------------------------------------------------
alter table public.boards add column key text;

-- First three letters of the name (A-Z only), or "BRD" if the name has fewer than 2.
create function private.key_from_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when char_length(regexp_replace(upper(p_name), '[^A-Z]', '', 'g')) >= 2
      then left(regexp_replace(upper(p_name), '[^A-Z]', '', 'g'), 3)
    else 'BRD'
  end;
$$;

-- Existing boards: not logged (it is bookkeeping, not something the user did).
-- Session-wide (false), so it holds whether or not the migration runs in one transaction.
select set_config('app.skip_activity', 'on', false);
alter table public.boards disable trigger set_updated_at;
update public.boards set key = private.key_from_name(name);
alter table public.boards enable trigger set_updated_at;

alter table public.boards
  alter column key set not null,
  add constraint boards_key_format check (key ~ '^[A-Z]{2,5}$');

-- A new board without a key gets one from its name.
create function private.set_board_key()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.key is null then
    new.key := private.key_from_name(new.name);
  end if;
  return new;
end;
$$;

create trigger set_board_key before insert on public.boards
  for each row execute function private.set_board_key();

-- ---------------------------------------------------------------------------
-- 1b. Card numbers
--
-- The counter lives in the private schema: the public API cannot read or
-- change it, and bumping it is not a change the user made, so it is never
-- logged and never undone (an undo must not hand out a number twice).
-- ---------------------------------------------------------------------------
create table private.board_counters (
  board_id    uuid primary key references public.boards (id) on delete cascade,
  next_number integer not null default 1 check (next_number >= 1)
);
revoke all on private.board_counters from public, anon, authenticated;

alter table public.cards add column number integer check (number is null or number >= 1);

-- Existing cards: numbered per board in the order they were created.
alter table public.cards disable trigger set_updated_at;
update public.cards c
   set number = r.rn
  from (select id, row_number() over (partition by board_id order by created_at, id) as rn
          from public.cards
         where board_id is not null) r
 where c.id = r.id;
alter table public.cards enable trigger set_updated_at;

insert into private.board_counters (board_id, next_number)
select b.id, coalesce(max(c.number), 0) + 1
  from public.boards b
  left join public.cards c on c.board_id = b.id
 group by b.id;

select set_config('app.skip_activity', 'off', false);

-- A number is unique on its board (they are never handed out twice anyway).
create unique index cards_board_number_uq on public.cards (board_id, number) where number is not null;

-- Security definer: users have no rights on private.board_counters (on purpose,
-- see above); this function only ever bumps the counter of the card's own
-- board, which the caller can already write to (row-level security on cards
-- ran before this trigger could fire).
create function private.assign_card_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_undoing boolean := coalesce(current_setting('app.undo_of_tx', true), '') <> '';
begin
  if new.board_id is null then
    new.number := null;
    return new;
  end if;

  if tg_op = 'UPDATE' and new.board_id is not distinct from old.board_id then
    -- Same board: the number never changes (not even if a client sends one).
    new.number := old.number;
    return new;
  end if;

  -- Undo puts a card back exactly as it was, number included, when the logged
  -- snapshot had one. (Numbers are never reused, so it cannot clash.)
  if v_undoing and new.number is not null
     and (tg_op = 'INSERT' or new.number is distinct from old.number) then
    return new;
  end if;

  insert into private.board_counters (board_id) values (new.board_id)
  on conflict (board_id) do nothing;

  update private.board_counters
     set next_number = next_number + 1
   where board_id = new.board_id
  returning next_number - 1 into new.number;

  return new;
end;
$$;

create trigger assign_card_number before insert or update of board_id, number on public.cards
  for each row execute function private.assign_card_number();

-- New boards get a counter right away (cards also create one if it is missing).
create function private.create_board_counter()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.board_counters (board_id) values (new.id) on conflict (board_id) do nothing;
  return null;
end;
$$;

create trigger create_board_counter after insert on public.boards
  for each row execute function private.create_board_counter();

-- ---------------------------------------------------------------------------
-- 3a. "Changed since?" compares only the fields the logged snapshot has.
-- (Before: updated_at and position ignored, missing key = null. Still so.)
-- ---------------------------------------------------------------------------
create or replace function private.same_row(p_a jsonb, p_b jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_a is null and p_b is null then true
    when p_a is null or p_b is null then false
    else jsonb_strip_nulls(
           coalesce((select jsonb_object_agg(k, v) from jsonb_each(p_a) as e(k, v) where p_b ? k), '{}'::jsonb)
           - 'updated_at' - 'position')
       = jsonb_strip_nulls(p_b - 'updated_at' - 'position')
  end;
$$;

-- ---------------------------------------------------------------------------
-- 3b. Undo (same as migration 11) except: an update restores only the fields
-- present in the logged "before" snapshot (marked NEW below).
-- ---------------------------------------------------------------------------
create or replace function public.undo_operation(p_tx_id bigint)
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

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  -- Check foreign keys at the end, so restore order cannot break them.
  set constraints all deferred;

  if not exists (select 1 from public.activity_log where tx_id = p_tx_id and user_id = v_user) then
    perform private.raise_limit('CB_NOT_FOUND', 'That change no longer exists in your history.');
  end if;

  if exists (select 1 from public.activity_log
              where tx_id = p_tx_id and user_id = v_user and undone_at is not null) then
    perform private.raise_limit('CB_ALREADY_UNDONE', 'That change was already undone.');
  end if;

  if exists (select 1 from public.activity_log
              where tx_id = p_tx_id and user_id = v_user
                and (undo_of_tx is not null or (action = 'delete' and before is null))) then
    perform private.raise_limit('CB_UNDO_NOT_ALLOWED', 'This change cannot be undone.');
  end if;

  -- Conflict check: every item must still look exactly as this change left it.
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

  perform set_config('app.undo_of_tx', p_tx_id::text, true);

  for e in
    select * from public.activity_log
     where tx_id = p_tx_id and user_id = v_user
     order by
       -- phase 1: inserts and updates (newest first); phase 2: deletes
       case when action = 'delete' then 1 else 0 end,
       -- phase 2 order: parents before children, then oldest first
       case when action = 'delete' then private.entity_rank(entity_type) end,
       case when action = 'delete' then id end asc,
       id desc
  loop
    v_table := private.entity_table(e.entity_type);

    if e.action = 'insert' then
      perform private.assert_no_dependents(e.entity_type, e.entity_id);
      execute format('delete from public.%I where id = $1', v_table) using e.entity_id;

    elsif e.action = 'update' then
      select string_agg(format('%I', a.attname), ', ' order by a.attnum),
             string_agg(format('r.%I', a.attname), ', ' order by a.attnum)
        into v_cols, v_vals
        from pg_catalog.pg_attribute a
       where a.attrelid = format('public.%I', v_table)::regclass
         and a.attnum > 0
         and not a.attisdropped
         and a.attname not in ('id', 'user_id', 'created_at', 'updated_at')
         and e.before ? a.attname::text;  -- NEW in 18: only fields the snapshot knew about
      if v_cols is not null then
        execute format(
          'update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) r)
            where t.id = $2',
          v_table, v_cols, v_vals, v_table)
          using e.before, e.entity_id;
      end if;

    elsif e.action = 'delete' then
      -- Fields missing from an old snapshot arrive as NULL; the board-key and card-number triggers fill them in.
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

revoke execute on function public.undo_operation(bigint) from public, anon;
grant execute on function public.undo_operation(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. activity_feed(..., p_card_id): same as migration 15, plus an optional
-- card filter: only changes that touched that card (marked NEW below).
-- A new parameter makes a new function, so the old one is dropped first.
-- ---------------------------------------------------------------------------
drop function public.activity_feed(bigint, public.actor, integer);

create function public.activity_feed(
  p_before_id bigint default null,          -- "Show older": last_id of the oldest entry shown
  p_actor     public.actor default null,    -- null = everyone, else only 'user' or only 'claude'
  p_limit     integer default 30,
  p_card_id   uuid default null             -- NEW in 18: only changes that touched this card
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
       and (p_card_id is null or bool_or(l.card_id = p_card_id))  -- NEW in 18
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
         m.before - array['description', 'blocked_reason', 'user_id', 'created_at', 'updated_at'],
         m.after  - array['description', 'blocked_reason', 'user_id', 'created_at', 'updated_at'],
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

comment on function public.activity_feed(bigint, public.actor, integer, uuid) is
  'One row per change (transaction) of the signed-in user''s activity log, newest first; optionally only one card''s. Read-only; RLS applies.';

revoke execute on function public.activity_feed(bigint, public.actor, integer, uuid) from public, anon;
grant execute on function public.activity_feed(bigint, public.actor, integer, uuid) to authenticated;
