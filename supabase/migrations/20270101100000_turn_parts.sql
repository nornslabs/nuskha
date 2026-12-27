-- What kind of answer a turn was, and each part of it with where it came from, so
-- that a reopened chat still shows the labels. A turn saved before this has the
-- defaults: an answer with no labelled parts, shown as it always was.
alter table public.scan_turns
  add column if not exists kind text not null default 'answer',
  add column if not exists parts jsonb not null default '[]'::jsonb;
