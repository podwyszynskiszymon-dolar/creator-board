-- =============================================================================
-- 17 ACTIVITY STATS (dashboard: "this week, Claude made N changes ...")
--
-- Counts the signed-in user's recent changes, split by who made them (you or
-- Claude). Counting happens here because the history can hold thousands of
-- rows; the dashboard only needs a few numbers.
--
-- Read-only and SECURITY INVOKER: it runs as the signed-in user, so the
-- row-level security policy on activity_log applies; it can only ever count
-- the caller's own history.
-- =============================================================================

create function public.activity_stats(p_days integer default 7)
returns table (
  actor                 public.actor,
  changes               integer,  -- whole changes (one per transaction, like an Activity entry)
  cards_created         integer,
  cards_changed         integer,  -- content edits (title, description, priority, ...), not moves
  cards_moved           integer,  -- changed column or board
  checklist_items_added integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with recent as (
    select l.*
      from public.activity_log l
     where l.user_id = (select auth.uid())
       -- 1 to 30 days (history older than 30 days is deleted anyway, migration 15)
       and l.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 30))
       -- Undo entries are not new work; they are counted as nothing.
       and l.undo_of_tx is null
  ),
  card_updates as (
    select r.actor, r.entity_id,
           -- Moved: the card left its column or its board.
           (r.before ->> 'column_id') is distinct from (r.after ->> 'column_id')
             or (r.before ->> 'board_id') is distinct from (r.after ->> 'board_id') as moved,
           -- Changed: anything else in the row changed, ignoring place, order,
           -- archiving and bookkeeping fields.
           (r.before - array['column_id', 'board_id', 'position', 'archived_at', 'updated_at'])
             is distinct from
           (r.after  - array['column_id', 'board_id', 'position', 'archived_at', 'updated_at']) as changed
      from recent r
     where r.entity_type = 'card' and r.action = 'update'
  )
  select a.actor,
         (select count(distinct r.tx_id) from recent r where r.actor = a.actor)::integer,
         (select count(*) from recent r
           where r.actor = a.actor and r.entity_type = 'card' and r.action = 'insert')::integer,
         (select count(distinct u.entity_id) from card_updates u where u.actor = a.actor and u.changed)::integer,
         (select count(distinct u.entity_id) from card_updates u where u.actor = a.actor and u.moved)::integer,
         (select count(*) from recent r
           where r.actor = a.actor and r.entity_type = 'checklist_item' and r.action = 'insert')::integer
    from (select distinct r.actor from recent r) a
   order by a.actor;
$$;

comment on function public.activity_stats(integer) is
  'Counts of the signed-in user''s changes over the last p_days days (1-30), per actor. Read-only; RLS applies.';

revoke execute on function public.activity_stats(integer) from public, anon;
grant execute on function public.activity_stats(integer) to authenticated;
