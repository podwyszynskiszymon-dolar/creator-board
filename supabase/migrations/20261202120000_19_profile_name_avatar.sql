-- =============================================================================
-- 19 PROFILE: display name and profile photo
--
-- Redesign (Szymon, 2026-12-02): the sidebar and Settings show the person's
-- name and photo. Both are optional; without a name the app shows the part of
-- the email before "@", without a photo the first letter.
--
-- * Photos live in a PRIVATE storage bucket "avatars", WebP only (the browser
--   resizes and converts the picture first, which also strips hidden
--   metadata such as GPS), max 2 MB, one file per person:
--   <user id>/avatar-<random id>.webp  (a new name on every change, so an old
--   signed link never shows the new picture or the other way round).
-- * Only the owner can upload or delete their photo. Reading: the owner now;
--   people who share a board with them get read access in migration 22.
-- * Profile changes are not in the activity log (not board content).
-- =============================================================================

alter table public.profiles
  add column display_name text
    check (display_name is null or char_length(btrim(display_name)) between 1 and 60),
  add column avatar_path text,
  -- The photo must be in the person's own folder, named as above.
  add constraint profiles_avatar_path_owner check (
    avatar_path is null
    or avatar_path ~ ('^' || id::text || '/avatar-[0-9a-f-]{36}\.webp$')
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/webp'];

-- Own folder only (first folder in the path = user id).
create policy "avatars: read own"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: upload own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: delete own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
