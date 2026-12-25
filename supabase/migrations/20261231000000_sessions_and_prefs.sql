-- Anonymous server-side sessions, user preferences, and session-scoped conversations.

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create table if not exists public.user_prefs (
  session_id uuid primary key references public.sessions(id) on delete cascade,
  language text not null default 'en-IN' check (language in (
    'en-IN', 'hi-IN', 'bn-IN', 'mr-IN', 'ta-IN', 'te-IN', 'kn-IN', 'gu-IN', 'pa-IN', 'ml-IN', 'od-IN')),
  answer_mode text not null default 'voice' check (answer_mode in ('voice', 'text')),
  speed text not null default 'normal' check (speed in ('slow', 'normal', 'fast')),
  text_size text not null default 'medium' check (text_size in ('small', 'medium', 'large')),
  updated_at timestamptz not null default now()
);

alter table public.sessions enable row level security;
alter table public.user_prefs enable row level security;

revoke all on table public.sessions, public.user_prefs from public, anon, authenticated;
grant select, insert, update, delete on table public.sessions, public.user_prefs to service_role;

alter table public.conversations
  add column if not exists session_id uuid references public.sessions(id) on delete set null;

create index if not exists conversations_session_id_created_at_idx
  on public.conversations (session_id, created_at desc);
