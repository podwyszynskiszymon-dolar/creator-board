-- =============================================================================
-- 15 ACTIVITY HISTORY KEPT 30 DAYS (was 90)
--
-- Decided by Szymon on 2026-12-01: keep less history about the user.
-- 1. The nightly clean-up job now deletes changes older than 30 days.
-- 2. Changes already older than 30 days are deleted once, now.
-- 3. activity_feed shows only the last 30 days, so the Activity page never
--    shows an older change in the hours before the nightly job runs.
-- Deleted changes can no longer be undone (they are gone).
-- =============================================================================

select cron.unschedule('purge-activity-log-90-days');

select cron.schedule(
  'purge-activity-log-30-days',
  '17 3 * * *',  -- every night at 03:17 UTC, as before
  $job$ delete from public.activity_log where created_at < now() - interval '30 days' $job$
);

delete from public.activity_log where created_at < now() - interval '30 days';

-- Same function as migration 13; the only change is the 30-day filter (marked below).
create or replace function public.activity_feed(
  p_before_id bigint default null,          -- "Show older": last_id of the oldest entry shown
  p_actor     public.actor default null,    -- null = everyone, else only 'user' or only 'claude'
  p_limit     integer default 30
)
returns table (
  tx_id          bigint,
  last_id        bigint,       -- newest log row of the change; the paging cursor
  created_at     timestamptz,
  actor          public.actor,
  row_count      integer,      -- how many rows the change touched
  undone         boolean,      -- this change was undone later
  is_undo        boolean,      -- this change IS an undo of an earlier one
  can_undo       boolean,      -- worth showing an Undo button (the undo itself still re-checks)
  -- The "main" row that describes the change (see the priority below):
  entity_type    text,
  action         text,
  changed_fields text[],       -- for updates: which fields changed
  before         jsonb,        -- row snapshots without long text and bookkeeping fields
  after          jsonb,
  -- Current names, for a readable summary (null if since deleted):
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
           -- A permanent delete leaves one content-free row; it cannot be undone.
           bool_or(l.action = 'delete' and l.before is null) as erased
      from public.activity_log l
     where l.user_id = (select auth.uid())
       and l.created_at >= now() - interval '30 days'  -- NEW in 15: last 30 days only
     group by l.tx_id
    -- Filter on whole changes (not rows), so a change is never split across pages.
    having (p_before_id is null or max(l.id) < p_before_id)
       and (p_actor is null or bool_or(l.actor = p_actor))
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
         -- Long free text is left out: the summary never shows it, and the page stays light.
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
    -- The main row: the "biggest" item the change touched. A new board also
    -- creates 5 columns -> the board; deleting a column moves its cards -> the
    -- column; moving a card to another board removes its tags -> the card.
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
