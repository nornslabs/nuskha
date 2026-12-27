-- The daily cleanup deletes photos and keeps the prescription. A page stays on
-- record without its photo, so that the same paper is still recognised by its
-- hash and the app can say why there is no picture. Null: the photo is deleted.

alter table public.scan_pages
  alter column image_url drop not null;
