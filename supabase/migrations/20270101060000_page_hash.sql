-- Duplicate upload guard: index scan_pages.image_hash for per-user deduplication (6.15).

create index if not exists scan_pages_image_hash_idx
  on public.scan_pages (image_hash);

create index if not exists scan_pages_scan_id_page_index_idx
  on public.scan_pages (scan_id, page_index);
