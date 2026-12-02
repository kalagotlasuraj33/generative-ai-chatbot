create table if not exists public.user_ai_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider in ('gemini','openai','anthropic','openai_compatible')),
  model text not null,
  api_key_ciphertext text not null,
  base_url text,
  updated_at timestamptz not null default now()
);
alter table public.user_ai_credentials enable row level security;
revoke all on table public.user_ai_credentials from anon, authenticated;
grant all on table public.user_ai_credentials to service_role;
