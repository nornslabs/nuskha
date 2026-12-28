-- Store encrypted patient and family phone numbers on user-owned prefs (already RLS-protected: auth.uid() = user_id).
alter table public.prefs
  add column if not exists patient_phone_encrypted text,
  add column if not exists family_phone_encrypted text,
  add column if not exists phones_onboarded boolean not null default false;
