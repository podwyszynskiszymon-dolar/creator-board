-- =============================================================================
-- 12 CARD PHOTOS (scope change 2026-12-01: up to 3 photos per card)
--
-- * Files live in a PRIVATE Supabase Storage bucket "card-photos". Only WebP
--   files up to 5 MB are accepted (the browser resizes and converts every
--   photo to WebP first, which also strips hidden metadata such as GPS).
-- * Each user can only reach files under their own folder:
--   <user id>/<card id>/<photo id>.webp  (+ <photo id>_thumb.webp)
-- * Table card_photos records which files belong to which card (max 3).
-- * Photos are not part of the activity log / undo: a removed file cannot be
--   brought back, so removing a photo is a permanent action with a confirmation.
-- =============================================================================

-- Private bucket with server-side limits on size and type.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-photos', 'card-photos', false, 5242880, array['image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/webp'];

-- Storage access rules: own folder only (first folder in the path = user id).
create policy "card-photos: read own"
  on storage.objects for select to authenticated
  using (bucket_id = 'card-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card-photos: upload own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'card-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card-photos: delete own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'card-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Which photos belong to which card.
create table public.card_photos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid(),
  card_id     uuid not null,
  path        text not null unique,
  thumb_path  text not null unique,
  width       integer not null check (width between 1 and 2000),
  height      integer not null check (height between 1 and 2000),
  size_bytes  integer not null check (size_bytes between 1 and 5242880),
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  -- Files must sit in the owner's own folder of this card.
  constraint card_photos_path_owner check (
    split_part(path, '/', 1) = user_id::text and split_part(path, '/', 2) = card_id::text
    and split_part(thumb_path, '/', 1) = user_id::text and split_part(thumb_path, '/', 2) = card_id::text
  ),
  foreign key (card_id, user_id) references public.cards (id, user_id)
    on delete cascade deferrable initially immediate
);
create index card_photos_card_idx on public.card_photos (card_id, position);
create index card_photos_card_user_idx on public.card_photos (card_id, user_id);

alter table public.card_photos enable row level security;
revoke all on public.card_photos from anon;

create policy "card_photos: read own" on public.card_photos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "card_photos: insert own" on public.card_photos
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "card_photos: delete own" on public.card_photos
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Max 3 photos per card (same locking approach as 03_limits).
create function private.enforce_photo_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.card_photos where card_id = new.card_id) >= 3 then
    perform private.raise_limit('CB_LIMIT_PHOTOS', 'A card can have at most 3 photos.');
  end if;
  return new;
end;
$$;

create trigger enforce_photo_limit before insert on public.card_photos
  for each row execute function private.enforce_photo_limit();
