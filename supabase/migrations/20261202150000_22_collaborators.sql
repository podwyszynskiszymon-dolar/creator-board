-- =============================================================================
-- 22 COLLABORATORS: shared boards, invitations, roles
--
-- Redesign (Szymon, 2026-12-02): a board's owner can invite people by email.
-- They join as "editor" (can change cards, columns and tags) or "viewer"
-- (read only). Only the owner renames, archives or deletes the board and
-- manages who is on it. The inbox stays private.
--
-- How the data model stays safe:
-- * Every content row keeps user_id = the BOARD OWNER (as before), so the
--   existing composite foreign keys, limits and cascades still hold: rows of
--   one board always belong to one owner. A trigger fills in user_id from the
--   board / card, so an editor's insert is stored under the owner.
--   A card can therefore never move between boards of different owners, nor
--   between a shared board and someone else's inbox (the foreign keys refuse).
-- * Access is decided by two small SECURITY DEFINER helpers (board_role,
--   card_role). They must be definer: the boards policy asks "is this person
--   a member?", and reading board_members under its own policy would ask
--   about boards again (an endless loop). They only ever answer about the
--   CALLER (auth.uid()), and only with a role name.
-- * Who did what: the activity log gets actor_id (the person whose login made
--   the change; with "actor = claude" it was Claude acting for that person).
--   Undo is allowed to the person who made a change or the board owner, and
--   only while they can still edit that board.
-- * Claude (the MCP connector) can work on shared boards with the person's own
--   role, but can never invite, accept, remove members or change roles.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Members and invitations
-- ---------------------------------------------------------------------------
create table public.board_members (
  board_id   uuid not null,
  owner_id   uuid not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('editor', 'viewer')),
  -- The address the invitation was sent to, shown in the member list.
  email      text not null check (char_length(email) between 3 and 320),
  created_at timestamptz not null default now(),
  primary key (board_id, user_id),
  check (user_id <> owner_id),
  foreign key (board_id, owner_id) references public.boards (id, user_id) on delete cascade deferrable initially immediate
);
create index board_members_user_idx on public.board_members (user_id);
create index board_members_owner_idx on public.board_members (owner_id);

create table public.board_invites (
  id          uuid primary key default gen_random_uuid(),
  board_id    uuid not null,
  owner_id    uuid not null default auth.uid(),
  email       text not null check (email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
                                   and char_length(email) <= 320),
  role        text not null check (role in ('editor', 'viewer')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  foreign key (board_id, owner_id) references public.boards (id, user_id) on delete cascade deferrable initially immediate
);
-- One open invitation per address and board.
create unique index board_invites_board_email_uq on public.board_invites (board_id, email);
create index board_invites_email_idx on public.board_invites (email);
create index board_invites_owner_idx on public.board_invites (owner_id);

-- ---------------------------------------------------------------------------
-- 2. Access helpers (see the header for why they are SECURITY DEFINER)
-- ---------------------------------------------------------------------------

-- 'owner', 'editor', 'viewer' or null: the caller's role on a board.
create function private.board_role(p_board_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.boards b where b.id = p_board_id and b.user_id = (select auth.uid())) then 'owner'
    else (select m.role from public.board_members m
           where m.board_id = p_board_id and m.user_id = (select auth.uid()))
  end;
$$;

create function private.can_edit_board(p_board_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.board_role(p_board_id) in ('owner', 'editor'), false);
$$;

-- The caller's role on a card: inbox cards belong to their owner only.
create function private.card_role(p_card_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when c.board_id is null then case when c.user_id = (select auth.uid()) then 'owner' end
    else private.board_role(c.board_id)
  end
  from public.cards c
  where c.id = p_card_id;
$$;

create function private.can_edit_card(p_card_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.card_role(p_card_id) in ('owner', 'editor'), false);
$$;

-- Does the caller share at least one board with this person (as owner or member)?
-- Used to show each other's name and photo, nothing else.
create function private.shares_board_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select b.id from public.boards b where b.user_id = (select auth.uid())
    union
    select m.board_id from public.board_members m where m.user_id = (select auth.uid())
  )
  select exists (
    select 1 from mine
     where exists (select 1 from public.boards b where b.id = mine.id and b.user_id = p_user_id)
        or exists (select 1 from public.board_members m where m.board_id = mine.id and m.user_id = p_user_id)
  );
$$;

-- A file in the card-photos bucket: <card owner>/<card id>/<file>. May the caller
-- read it (p_write = false) or add / remove it (true)? Anything malformed: no.
create function private.can_access_card_file(p_name text, p_write boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_folders text[] := storage.foldername(p_name);
  v_card    uuid;
  v_owner   uuid;
begin
  begin
    v_card := v_folders[2]::uuid;
  exception when others then
    return false;
  end;
  select c.user_id into v_owner from public.cards c where c.id = v_card;
  if v_owner is null or v_folders[1] is distinct from v_owner::text then
    return false;
  end if;
  if p_write then
    return private.can_edit_card(v_card);
  end if;
  return private.card_role(v_card) is not null;
end;
$$;

-- Profile photos: <user id>/avatar-<id>.webp. Readable by the person and by people sharing a board.
create function private.can_read_avatar(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  begin
    v_user := (storage.foldername(p_name))[1]::uuid;
  exception when others then
    return false;
  end;
  return v_user = (select auth.uid()) or private.shares_board_with(v_user);
end;
$$;

-- These helpers are for policies only; nobody calls them through the API
-- (the private schema is not exposed), but signed-in users must be able to run
-- them inside their own queries.
revoke all on function private.board_role(uuid), private.can_edit_board(uuid), private.card_role(uuid),
  private.can_edit_card(uuid), private.shares_board_with(uuid), private.can_access_card_file(text, boolean),
  private.can_read_avatar(text) from public, anon;
grant execute on function private.board_role(uuid), private.can_edit_board(uuid), private.card_role(uuid),
  private.can_edit_card(uuid), private.shares_board_with(uuid), private.can_access_card_file(text, boolean),
  private.can_read_avatar(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Rows are stored under the board owner, whoever adds them.
-- Runs first among the BEFORE triggers ("aa_" sorts first), so the limits and
-- card numbers already see the right owner. Security definer: it reads the
-- owner of a board or card the caller may only reach as a member. It never
-- grants anything: the row-level security check runs after it.
-- ---------------------------------------------------------------------------
create function private.set_row_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  case tg_table_name
    when 'board_columns', 'tags' then
      new.user_id := (select b.user_id from public.boards b where b.id = new.board_id);
    when 'cards' then
      if new.board_id is not null then
        new.user_id := (select b.user_id from public.boards b where b.id = new.board_id);
      end if;
    else
      -- card_tags, checklist_items, card_links, card_comments, card_attachments, card_assignees
      new.user_id := (select c.user_id from public.cards c where c.id = new.card_id);
  end case;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['board_columns', 'tags', 'cards', 'card_tags', 'checklist_items',
                           'card_links', 'card_comments', 'card_attachments']
  loop
    execute format(
      'create trigger aa_set_row_owner before insert on public.%I
         for each row execute function private.set_row_owner()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Row-level security, rewritten for owners and members
-- ---------------------------------------------------------------------------

-- boards: members can read; only the owner creates, changes and (through
-- delete_permanently) deletes.
drop policy "boards: read own" on public.boards;
create policy "boards: read own or shared" on public.boards
  for select to authenticated
  using ((select auth.uid()) = user_id or private.board_role(id) is not null);

-- columns and tags: read with any role, change as owner or editor.
do $$
declare
  t text;
begin
  foreach t in array array['board_columns', 'tags']
  loop
    execute format('drop policy %I on public.%I', t || ': read own', t);
    execute format('drop policy %I on public.%I', t || ': insert own', t);
    execute format('drop policy %I on public.%I', t || ': update own', t);
    execute format('drop policy %I on public.%I', t || ': delete own', t);
    execute format('create policy %I on public.%I for select to authenticated
                      using (private.board_role(board_id) is not null)', t || ': read shared', t);
    execute format('create policy %I on public.%I for insert to authenticated
                      with check (private.can_edit_board(board_id))', t || ': insert as editor', t);
    execute format('create policy %I on public.%I for update to authenticated
                      using (private.can_edit_board(board_id)) with check (private.can_edit_board(board_id))',
                   t || ': update as editor', t);
    execute format('create policy %I on public.%I for delete to authenticated
                      using (private.can_edit_board(board_id))', t || ': delete as editor', t);
  end loop;
end;
$$;

-- cards: the inbox is private; cards on a board follow the board.
drop policy "cards: read own" on public.cards;
drop policy "cards: insert own" on public.cards;
drop policy "cards: update own" on public.cards;
create policy "cards: read own or shared" on public.cards
  for select to authenticated
  using ((select auth.uid()) = user_id or (board_id is not null and private.board_role(board_id) is not null));
create policy "cards: insert in inbox or as editor" on public.cards
  for insert to authenticated
  with check ((board_id is null and (select auth.uid()) = user_id)
              or (board_id is not null and private.can_edit_board(board_id)));
create policy "cards: update in inbox or as editor" on public.cards
  for update to authenticated
  using ((board_id is null and (select auth.uid()) = user_id)
         or (board_id is not null and private.can_edit_board(board_id)))
  with check ((board_id is null and (select auth.uid()) = user_id)
              or (board_id is not null and private.can_edit_board(board_id)));

-- Rows that hang off a card follow the card.
do $$
declare
  t text;
begin
  foreach t in array array['card_tags', 'checklist_items', 'card_links']
  loop
    execute format('drop policy %I on public.%I', t || ': read own', t);
    execute format('drop policy %I on public.%I', t || ': insert own', t);
    execute format('drop policy %I on public.%I', t || ': update own', t);
    execute format('drop policy %I on public.%I', t || ': delete own', t);
    execute format('create policy %I on public.%I for select to authenticated
                      using (private.card_role(card_id) is not null)', t || ': read shared', t);
    execute format('create policy %I on public.%I for insert to authenticated
                      with check (private.can_edit_card(card_id))', t || ': insert as editor', t);
    execute format('create policy %I on public.%I for update to authenticated
                      using (private.can_edit_card(card_id)) with check (private.can_edit_card(card_id))',
                   t || ': update as editor', t);
    execute format('create policy %I on public.%I for delete to authenticated
                      using (private.can_edit_card(card_id))', t || ': delete as editor', t);
  end loop;
end;
$$;

-- Attachments: read with any role; add and remove as owner or editor.
drop policy "card_attachments: read own" on public.card_attachments;
drop policy "card_attachments: insert own" on public.card_attachments;
drop policy "card_attachments: delete own" on public.card_attachments;
create policy "card_attachments: read shared" on public.card_attachments
  for select to authenticated using (private.card_role(card_id) is not null);
create policy "card_attachments: insert as editor" on public.card_attachments
  for insert to authenticated with check (private.can_edit_card(card_id));
create policy "card_attachments: delete as editor" on public.card_attachments
  for delete to authenticated using (private.can_edit_card(card_id));

-- Comments: read with any role, write as owner or editor; edit and delete only
-- your own, never through Claude.
drop policy "card_comments: read own" on public.card_comments;
drop policy "card_comments: insert own" on public.card_comments;
drop policy "card_comments: update own as author" on public.card_comments;
drop policy "card_comments: delete own as author" on public.card_comments;
create policy "card_comments: read shared" on public.card_comments
  for select to authenticated using (private.card_role(card_id) is not null);
create policy "card_comments: insert as editor" on public.card_comments
  for insert to authenticated with check (private.can_edit_card(card_id));
create policy "card_comments: update own as author" on public.card_comments
  for update to authenticated
  using ((select auth.uid()) = author_id and (select private.current_actor()) = 'user' and private.can_edit_card(card_id))
  with check ((select auth.uid()) = author_id);
create policy "card_comments: delete own as author" on public.card_comments
  for delete to authenticated
  using ((select auth.uid()) = author_id and (select private.current_actor()) = 'user' and private.can_edit_card(card_id));

-- Profiles: your own, plus name and photo of people you share a board with
-- (the app only ever selects display_name and avatar_path of others).
create policy "profiles: read people you share a board with" on public.profiles
  for select to authenticated using (private.shares_board_with(id));

-- Members: everyone on the board sees the list; the owner changes roles and
-- removes people; anyone can leave. Joining only through accept_invitation().
alter table public.board_members enable row level security;
revoke all on public.board_members from anon;
create policy "board_members: read shared" on public.board_members
  for select to authenticated using (private.board_role(board_id) is not null);
create policy "board_members: owner changes roles" on public.board_members
  for update to authenticated
  using ((select auth.uid()) = owner_id and (select private.current_actor()) = 'user')
  with check ((select auth.uid()) = owner_id);
create policy "board_members: owner removes, anyone leaves" on public.board_members
  for delete to authenticated
  using (((select auth.uid()) = owner_id or (select auth.uid()) = user_id) and (select private.current_actor()) = 'user');

-- On a member row only the role can change (never who it is or which board).
create function private.only_role_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.board_id, new.owner_id, new.user_id, new.email, new.created_at)
     is distinct from (old.board_id, old.owner_id, old.user_id, old.email, old.created_at) then
    perform private.raise_limit('CB_FORBIDDEN', 'Only the role of a member can be changed.');
  end if;
  return new;
end;
$$;

create trigger only_role_changes before update on public.board_members
  for each row execute function private.only_role_changes();

-- Invitations: only the owner sees, creates and withdraws them (never Claude).
-- The invited person sees theirs through my_invitations().
alter table public.board_invites enable row level security;
revoke all on public.board_invites from anon;
create policy "board_invites: owner reads" on public.board_invites
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "board_invites: owner invites" on public.board_invites
  for insert to authenticated
  with check ((select auth.uid()) = owner_id and (select private.current_actor()) = 'user');
create policy "board_invites: owner withdraws" on public.board_invites
  for delete to authenticated
  using ((select auth.uid()) = owner_id and (select private.current_actor()) = 'user');

-- At most 10 people per board (members plus open invitations); no inviting
-- yourself or someone who is already on the board.
create function private.check_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 0));
  if new.email = lower((select auth.jwt() ->> 'email')) then
    perform private.raise_limit('CB_INVITE_SELF', 'You are already on this board.');
  end if;
  if exists (select 1 from public.board_members m where m.board_id = new.board_id and lower(m.email) = new.email) then
    perform private.raise_limit('CB_ALREADY_MEMBER', 'That person is already on this board.');
  end if;
  if exists (select 1 from public.board_invites i
              where i.board_id = new.board_id and i.email = new.email and i.expires_at > now()) then
    perform private.raise_limit('CB_ALREADY_INVITED', 'That address already has an open invitation.');
  end if;
  if (select count(*) from public.board_members m where m.board_id = new.board_id)
     + (select count(*) from public.board_invites i where i.board_id = new.board_id and i.expires_at > now()) >= 10 then
    perform private.raise_limit('CB_LIMIT_MEMBERS', 'A board can be shared with at most 10 people.');
  end if;
  -- An expired invitation to the same address is replaced.
  delete from public.board_invites i where i.board_id = new.board_id and i.email = new.email and i.expires_at <= now();
  return new;
end;
$$;

create trigger check_invite before insert on public.board_invites
  for each row execute function private.check_invite();

-- ---------------------------------------------------------------------------
-- 5. Invitations for the signed-in person (matched on their login email,
-- which Supabase has verified). Security definer: the invitee cannot read the
-- owner's invitation rows directly; these functions show and accept only the
-- caller's own, and refuse Claude.
-- ---------------------------------------------------------------------------
create function public.my_invitations()
returns table (id uuid, board_name text, board_icon text, board_color text, owner_name text, role text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, b.name, b.icon, b.color, p.display_name, i.role, i.expires_at
    from public.board_invites i
    join public.boards b on b.id = i.board_id
    left join public.profiles p on p.id = i.owner_id
   where i.email = lower((select auth.jwt() ->> 'email'))
     and i.expires_at > now()
     and b.archived_at is null
   order by i.created_at;
$$;

create function public.accept_invitation(p_invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_email  text := lower((select auth.jwt() ->> 'email'));
  v_invite public.board_invites;
begin
  if v_user is null or v_email is null then
    perform private.raise_limit('CB_NOT_AUTHENTICATED', 'Please sign in again.');
  end if;
  if private.current_actor() = 'claude' then
    perform private.raise_limit('CB_FORBIDDEN', 'Only you can accept an invitation.');
  end if;

  select * into v_invite from public.board_invites
   where id = p_invite_id and email = v_email and expires_at > now()
   for update;
  if not found then
    perform private.raise_limit('CB_NOT_FOUND', 'This invitation has expired or was withdrawn.');
  end if;

  insert into public.board_members (board_id, owner_id, user_id, role, email)
  values (v_invite.board_id, v_invite.owner_id, v_user, v_invite.role, v_email)
  on conflict (board_id, user_id) do update set role = excluded.role;

  delete from public.board_invites where id = p_invite_id;
  return v_invite.board_id;
end;
$$;

create function public.decline_invitation(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.current_actor() = 'claude' then
    perform private.raise_limit('CB_FORBIDDEN', 'Only you can decline an invitation.');
  end if;
  delete from public.board_invites
   where id = p_invite_id and email = lower((select auth.jwt() ->> 'email'));
end;
$$;

revoke execute on function public.my_invitations(), public.accept_invitation(uuid), public.decline_invitation(uuid)
  from public, anon;
grant execute on function public.my_invitations(), public.accept_invitation(uuid), public.decline_invitation(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Storage: card files follow the card; profile photos are visible to people
-- who share a board. (Replaces the "own folder" rules of migrations 12 and 19
-- for reading; uploading a card file now also needs a real card you can edit.)
-- ---------------------------------------------------------------------------
drop policy "card-photos: read own" on storage.objects;
drop policy "card-photos: upload own" on storage.objects;
drop policy "card-photos: delete own" on storage.objects;
create policy "card-photos: read shared"
  on storage.objects for select to authenticated
  using (bucket_id = 'card-photos' and private.can_access_card_file(name, false));
create policy "card-photos: upload as editor"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'card-photos' and private.can_access_card_file(name, true));
-- Also your own folder: after a card is deleted for good its files are removed
-- (the card row is already gone then), and account deletion empties the folder.
create policy "card-photos: delete as editor or owner"
  on storage.objects for delete to authenticated
  using (bucket_id = 'card-photos'
         and (private.can_access_card_file(name, true)
              or (storage.foldername(name))[1] = (select auth.uid())::text));

drop policy "avatars: read own" on storage.objects;
create policy "avatars: read own or shared"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and private.can_read_avatar(name));

-- ---------------------------------------------------------------------------
-- 7. Activity log: who made each change, who may see it, and undo.
-- ---------------------------------------------------------------------------
alter table public.activity_log
  add column actor_id uuid references auth.users (id) on delete set null;
create index activity_log_actor_idx on public.activity_log (actor_id);

-- Before this migration every change was made by the owner themselves.
select set_config('app.skip_activity', 'on', false);
update public.activity_log set actor_id = user_id where actor_id is null;
select set_config('app.skip_activity', 'off', false);

-- Seen by the owner, and by members for the boards and cards they can see.
drop policy "activity_log: read own" on public.activity_log;
create policy "activity_log: read own or shared" on public.activity_log
  for select to authenticated
  using ((select auth.uid()) = user_id
         or (board_id is not null and private.board_role(board_id) is not null)
         or (card_id is not null and private.card_role(card_id) is not null));

-- Claude's 30-per-minute limit now counts the PERSON Claude works for
-- (on shared boards several people may use Claude on one owner's board).
create or replace function private.assert_claude_rate_limit(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ops integer;
begin
  select count(distinct tx_id) into v_ops
    from public.activity_log
   where actor_id = p_user_id
     and actor = 'claude'
     and created_at > now() - interval '60 seconds'
     and tx_id <> txid_current();
  if v_ops >= 30 then
    perform private.raise_limit('CB_RATE_LIMIT', 'Claude can make at most 30 changes per minute. Try again shortly.');
  end if;
end;
$$;

-- Same as migration 21, plus actor_id and the rate limit per person (marked NEW).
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
    when 'card_comments'   then 'card_comment'
  end;

  v_actor := private.current_actor();
  if v_actor = 'claude' then
    perform private.assert_claude_rate_limit(coalesce(auth.uid(), v_user));  -- NEW: the person, not the owner
  end if;

  insert into public.activity_log
    (user_id, actor_id, tx_id, entity_type, entity_id, board_id, card_id,
     actor, action, before, after, undo_of_tx)
  values (
    v_user,
    coalesce(auth.uid(), v_user),  -- NEW: who made the change (system jobs count as the owner)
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

-- Undo (same steps as migration 18). NEW: who may undo.
-- * The board owner may undo any change to their rows; the person who made a
--   change may undo it too, as long as they can still edit everything it touched.
-- * The lock is the owner's (the same one the limit triggers take).
create or replace function public.undo_operation(p_tx_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := auth.uid();
  v_owner   uuid;
  e         record;
  v_table   text;
  v_current jsonb;
  v_cols    text;
  v_vals    text;
begin
  if v_user is null then
    perform private.raise_limit('CB_NOT_AUTHENTICATED', 'Please sign in again.');
  end if;

  -- Every row of the change must be the caller's own (as owner) or made by the caller.
  if not exists (select 1 from public.activity_log where tx_id = p_tx_id)
     or exists (select 1 from public.activity_log
                 where tx_id = p_tx_id and user_id <> v_user and actor_id is distinct from v_user) then
    perform private.raise_limit('CB_NOT_FOUND', 'That change no longer exists in your history.');
  end if;

  -- Not the owner: the caller must still be able to edit every board / card the change touched.
  if exists (
    select 1 from public.activity_log l
     where l.tx_id = p_tx_id and l.user_id <> v_user
       and not (case
                  when l.entity_type = 'board' then false  -- boards themselves are the owner's
                  when l.board_id is not null then private.can_edit_board(l.board_id)
                  when l.card_id is not null then private.can_edit_card(l.card_id)
                  else false
                end)
  ) then
    perform private.raise_limit('CB_FORBIDDEN', 'You can no longer change this board, so this cannot be undone.');
  end if;

  -- One change belongs to one owner (rows of a board share its owner).
  for v_owner in select distinct user_id from public.activity_log where tx_id = p_tx_id order by user_id
  loop
    perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));
  end loop;

  set constraints all deferred;

  if exists (select 1 from public.activity_log where tx_id = p_tx_id and undone_at is not null) then
    perform private.raise_limit('CB_ALREADY_UNDONE', 'That change was already undone.');
  end if;

  if exists (select 1 from public.activity_log
              where tx_id = p_tx_id
                and (undo_of_tx is not null or (action = 'delete' and before is null))) then
    perform private.raise_limit('CB_UNDO_NOT_ALLOWED', 'This change cannot be undone.');
  end if;

  for e in
    select distinct on (entity_type, entity_id) *
      from public.activity_log
     where tx_id = p_tx_id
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
     where tx_id = p_tx_id
     order by
       case when action = 'delete' then 1 else 0 end,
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
         and e.before ? a.attname::text;
      if v_cols is not null then
        execute format(
          'update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) r)
            where t.id = $2',
          v_table, v_cols, v_vals, v_table)
          using e.before, e.entity_id;
      end if;

    elsif e.action = 'delete' then
      execute format(
        'insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)',
        v_table, v_table)
        using e.before;
    end if;
  end loop;

  update public.activity_log set undone_at = now() where tx_id = p_tx_id;

  perform set_config('app.undo_of_tx', '', true);
end;
$$;

revoke execute on function public.undo_operation(bigint) from public, anon;
grant execute on function public.undo_operation(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. activity_feed: everything the caller may see (row-level security decides),
-- with who made each change (actor_id) and whether the caller may undo it.
-- The result has a new column, so the function is dropped and made again.
-- ---------------------------------------------------------------------------
drop function public.activity_feed(bigint, public.actor, integer, uuid);

create function public.activity_feed(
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
  actor_id       uuid,          -- NEW in 22: the person (Claude worked for them when actor = claude)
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
           -- NEW in 22: the owner of every row, or the person who made the change
           bool_and(l.user_id = (select auth.uid()) or l.actor_id = (select auth.uid())) as mine
      from public.activity_log l  -- row-level security: own boards, shared boards, own inbox
     where l.created_at >= now() - interval '30 days'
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

comment on function public.activity_feed(bigint, public.actor, integer, uuid) is
  'One row per change (transaction) the signed-in user may see (own and shared boards, own inbox), newest first. Read-only; RLS applies.';

revoke execute on function public.activity_feed(bigint, public.actor, integer, uuid) from public, anon;
grant execute on function public.activity_feed(bigint, public.actor, integer, uuid) to authenticated;

-- The dashboard's weekly numbers count what the PERSON (or Claude for them)
-- did, not changes other people made on their boards. Same as migration 17
-- except the first filter (marked NEW).
create or replace function public.activity_stats(p_days integer default 7)
returns table (
  actor                 public.actor,
  changes               integer,
  cards_created         integer,
  cards_changed         integer,
  cards_moved           integer,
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
     where l.actor_id = (select auth.uid())  -- NEW in 22 (was: user_id)
       and l.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 30))
       and l.undo_of_tx is null
  ),
  card_updates as (
    select r.actor, r.entity_id,
           (r.before ->> 'column_id') is distinct from (r.after ->> 'column_id')
             or (r.before ->> 'board_id') is distinct from (r.after ->> 'board_id') as moved,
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
