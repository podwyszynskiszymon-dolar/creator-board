-- =============================================================================
-- 20 CARD ATTACHMENTS: photos and PDFs, with a storage cap
--
-- Redesign (Szymon, 2026-12-02): "Photos" become "Attachments".
-- * Images: as before (the browser resizes them to WebP, plus a small thumb).
-- * PDFs: stored as they are, up to 10 MB. The app only ever offers them as a
--   download, never shows them inside the page.
-- * At most 5 attachments per card (was 3 photos).
-- * At most 500 MB of files per account (the board owner's account).
--
-- The size that counts is the REAL size of the stored files, read from
-- Supabase Storage by the database itself, not a number the browser sends.
-- The same check refuses a row whose file was never uploaded.
--
-- Like photos, attachments are not in the activity log: a removed file cannot
-- be brought back, so removing one is permanent (the app asks first).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Table: card_photos -> card_attachments
-- ---------------------------------------------------------------------------
alter table public.card_photos rename to card_attachments;
alter index public.card_photos_card_idx rename to card_attachments_card_idx;
alter index public.card_photos_card_user_idx rename to card_attachments_card_user_idx;
alter policy "card_photos: read own" on public.card_attachments rename to "card_attachments: read own";
alter policy "card_photos: insert own" on public.card_attachments rename to "card_attachments: insert own";
alter policy "card_photos: delete own" on public.card_attachments rename to "card_attachments: delete own";

alter table public.card_attachments
  add column kind text not null default 'image' check (kind in ('image', 'pdf')),
  -- The original file name, shown in the list (PDFs only; photos are shown as pictures).
  add column file_name text check (file_name is null or char_length(btrim(file_name)) between 1 and 200),
  alter column thumb_path drop not null,
  alter column width drop not null,
  alter column height drop not null,
  drop constraint card_photos_path_owner,
  drop constraint card_photos_size_bytes_check;

alter table public.card_attachments
  -- Full file + thumb together; the trigger below sets it from the stored files.
  add constraint card_attachments_size check (size_bytes between 1 and 11534336),
  add constraint card_attachments_shape check (
    (kind = 'image' and thumb_path is not null and width is not null and height is not null
       and file_name is null and path ~ '\.webp$' and thumb_path ~ '_thumb\.webp$')
    or
    (kind = 'pdf' and thumb_path is null and width is null and height is null
       and file_name is not null and path ~ '\.pdf$')
  ),
  -- Files must sit in the owner's folder of this card.
  add constraint card_attachments_path_owner check (
    split_part(path, '/', 1) = user_id::text and split_part(path, '/', 2) = card_id::text
    and (thumb_path is null
         or (split_part(thumb_path, '/', 1) = user_id::text and split_part(thumb_path, '/', 2) = card_id::text))
  );

-- ---------------------------------------------------------------------------
-- Bucket: also PDFs, up to 10 MB per file (photos are still checked at 5 MB below).
-- The bucket keeps its id "card-photos": renaming a bucket would orphan the files.
-- ---------------------------------------------------------------------------
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/webp', 'application/pdf']
 where id = 'card-photos';

-- ---------------------------------------------------------------------------
-- Limits and real sizes, checked on every new attachment.
--
-- Security definer: it reads storage.objects (Supabase Storage's own table,
-- which users cannot query directly) for exactly the files this row names,
-- and those paths are already checked to be in the caller's own folder.
-- ---------------------------------------------------------------------------
drop trigger enforce_photo_limit on public.card_attachments;
drop function private.enforce_photo_limit();

create function private.check_attachment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full  bigint;
  v_thumb bigint := 0;
  v_used  bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

  if (select count(*) from public.card_attachments where card_id = new.card_id) >= 5 then
    perform private.raise_limit('CB_LIMIT_ATTACHMENTS', 'A card can have at most 5 attachments.');
  end if;

  select (o.metadata ->> 'size')::bigint into v_full
    from storage.objects o
   where o.bucket_id = 'card-photos' and o.name = new.path;
  if v_full is null then
    perform private.raise_limit('CB_UPLOAD_MISSING', 'The upload did not finish. Try again.');
  end if;

  if new.thumb_path is not null then
    select (o.metadata ->> 'size')::bigint into v_thumb
      from storage.objects o
     where o.bucket_id = 'card-photos' and o.name = new.thumb_path;
    if v_thumb is null then
      perform private.raise_limit('CB_UPLOAD_MISSING', 'The upload did not finish. Try again.');
    end if;
  end if;

  if new.kind = 'image' and v_full > 5242880 then
    perform private.raise_limit('CB_FILE_TOO_BIG', 'A photo can be at most 5 MB.');
  end if;

  new.size_bytes := v_full + v_thumb;

  select coalesce(sum(size_bytes), 0) into v_used
    from public.card_attachments
   where user_id = new.user_id;
  if v_used + new.size_bytes > 524288000 then
    perform private.raise_limit('CB_LIMIT_STORAGE', 'Your files can take up at most 500 MB. Remove some attachments first.');
  end if;

  return new;
end;
$$;

create trigger check_attachment before insert on public.card_attachments
  for each row execute function private.check_attachment();

-- ---------------------------------------------------------------------------
-- How much storage the signed-in person uses (Settings -> Account).
-- Security invoker: row-level security limits the sum to their own rows.
-- ---------------------------------------------------------------------------
create function public.storage_used()
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(size_bytes), 0)::bigint
    from public.card_attachments
   where user_id = (select auth.uid());
$$;

revoke execute on function public.storage_used() from public, anon;
grant execute on function public.storage_used() to authenticated;
