-- =============================================================================
-- 27 ACTIVITY BY PERSON
--
-- Szymon, 2026-12-07: the Activity page shows changes from other people on
-- shared boards with their name, and its filter becomes All / Yours / Others /
-- Claude:
--   * Yours  = changes you made yourself          (p_actor = user,  p_who = me)
--   * Others = changes by anyone else, including Claude working for them
--                                                 (p_who = others)
--   * Claude = Claude's changes, for anyone       (p_actor = claude)
-- Before this, "You" (p_actor = user) also matched other people's changes.
--
-- Same function as migration 22 (still security invoker: row-level security
-- decides what the caller sees), with one new optional argument p_who. Any
-- other p_who value matches nothing. A new argument changes the signature, so
-- the function is dropped and made again.
-- =============================================================================

drop function public.activity_feed(bigint, public.actor, integer, uuid);

create function public.activity_feed(
  p_before_id bigint default null,
  p_actor     public.actor default null,
  p_limit     integer default 30,
  p_card_id   uuid default null,
  p_who       text default null      -- NEW in 27: 'me' or 'others' (by who made the change)
)
returns table (
  tx_id          bigint,
  last_id        bigint,
  created_at     timestamptz,
  actor          public.actor,
  actor_id       uuid,          -- the person (Claude worked for them when actor = claude)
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
           (array_agg(l.actor_id order by l.id))[1]     as actor_id,
           count(*)::integer                            as row_count,
           bool_or(l.undone_at is not null)             as undone,
           bool_or(l.undo_of_tx is not null)            as is_undo,
           bool_or(l.action = 'delete' and l.before is null) as erased,
           -- the owner of every row, or the person who made the change
           bool_and(l.user_id = (select auth.uid()) or l.actor_id = (select auth.uid())) as mine
      from public.activity_log l  -- row-level security: own boards, shared boards, own inbox
     where l.created_at >= now() - interval '30 days'
     group by l.tx_id
    having (p_before_id is null or max(l.id) < p_before_id)
       and (p_actor is null or bool_or(l.actor = p_actor))
       and (p_card_id is null or bool_or(l.card_id = p_card_id))
       -- NEW in 27. The same person as the actor_id column below (the first row's);
       -- a person whose account is gone (null) counts as someone else.
       and (p_who is null
            or (p_who = 'me'     and (array_agg(l.actor_id order by l.id))[1] is not distinct from (select auth.uid()))
            or (p_who = 'others' and (array_agg(l.actor_id order by l.id))[1] is distinct from (select auth.uid())))
     order by last_id desc
     limit least(greatest(p_limit, 1), 100)
  )
  select c.tx_id,
         c.last_id,
         c.created_at,
         case when c.by_claude then 'claude'::public.actor else 'user'::public.actor end,
         c.actor_id,
         c.row_count,
         c.undone,
         c.is_undo,
         c.mine and not (c.undone or c.is_undo or c.erased),
         m.entity_type,
         m.action,
         case when m.action = 'update' then
           array(select k from jsonb_object_keys(m.after) as k
                  where k <> 'updated_at' and m.before -> k is distinct from m.after -> k
                  order by k)
         else '{}'::text[] end,
         m.before - array['description', 'blocked_reason', 'body', 'user_id', 'created_at', 'updated_at'],
         m.after  - array['description', 'blocked_reason', 'body', 'user_id', 'created_at', 'updated_at'],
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

comment on function public.activity_feed(bigint, public.actor, integer, uuid, text) is
  'One row per change (transaction) the signed-in user may see (own and shared boards, own inbox), newest first. Read-only; RLS applies.';

revoke execute on function public.activity_feed(bigint, public.actor, integer, uuid, text) from public, anon;
grant execute on function public.activity_feed(bigint, public.actor, integer, uuid, text) to authenticated;
