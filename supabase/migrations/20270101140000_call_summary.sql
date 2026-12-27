  -- Per-call summary stored on call_attempts (replaces conversation-level summary).
  alter table public.call_attempts
    add column if not exists summary text,
    add column if not exists summary_generated_at timestamptz;
