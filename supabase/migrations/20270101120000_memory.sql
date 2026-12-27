alter table public.prefs
  add column if not exists memory_enabled boolean not null default false;

create table if not exists public.memory_facts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  person text not null,
  kind text not null check (kind in ('allergy', 'condition', 'routine', 'preference', 'other')),
  fact text not null check (char_length(fact) <= 300),
  source_turn_id uuid references public.scan_turns(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists memory_facts_user_person_idx
  on public.memory_facts (user_id, person, updated_at desc);

alter table public.memory_facts enable row level security;

create policy memory_facts_owner on public.memory_facts
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.memory_episodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  person text not null,
  summary text not null check (char_length(summary) <= 600),
  medicines text[] not null default '{}',
  happened_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (conversation_id)
);

create index if not exists memory_episodes_user_person_idx
  on public.memory_episodes (user_id, person, happened_at desc);

alter table public.memory_episodes enable row level security;

create policy memory_episodes_owner on public.memory_episodes
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
