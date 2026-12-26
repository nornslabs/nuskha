-- The login session a conversation was started in. Supabase deletes the session
-- row on logout or expiry, which clears the link and keeps the conversation.
-- Conversations made before this have no session on record.

alter table public.conversations
  add column if not exists session_id uuid references auth.sessions(id) on delete set null;

create index if not exists conversations_session_id_idx
  on public.conversations (session_id);
