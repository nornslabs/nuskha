-- Issue #155: Record family call acknowledgement and WhatsApp fallback flag on call_attempts.

alter table public.call_attempts
  add column if not exists family_acknowledged boolean not null default false,
  add column if not exists needs_whatsapp boolean not null default false;
