-- Household ledger tables for bibibigbar admin (amatdda Supabase project).
-- Every household table name starts with household_.

create table if not exists public.household_settings (
  id text primary key default 'default',
  fx_usd_krw numeric not null default 1380,
  updated_at timestamptz not null default now()
);

create table if not exists public.household_accounts (
  id text primary key,
  region text not null unique check (region in ('US', 'KR')),
  cash_balance numeric not null default 0,
  safety_buffer numeric not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.household_entries (
  id text primary key,
  name text not null,
  amount numeric not null,
  currency text not null check (currency in ('USD', 'KRW')),
  region text not null check (region in ('US', 'KR')),
  kind text not null check (kind in ('income', 'expense')),
  category text not null default 'other',
  day_of_month integer not null check (day_of_month between 1 and 31),
  repeat_rule text not null default 'monthly' check (repeat_rule in ('monthly', 'once')),
  once_date date,
  note text not null default '',
  debt_balance numeric,
  debt_rate numeric,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.household_completions (
  id text primary key,
  entry_id text not null references public.household_entries (id) on delete cascade,
  occur_date date not null,
  completed boolean not null default true,
  created_at timestamptz not null default now(),
  unique (entry_id, occur_date)
);

create table if not exists public.household_debt_payments (
  id text primary key,
  entry_id text not null references public.household_entries (id) on delete cascade,
  paid_on date not null,
  amount numeric not null,
  interest numeric not null default 0,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists household_entries_region_kind_idx
  on public.household_entries (region, kind, is_active);

create index if not exists household_completions_date_idx
  on public.household_completions (occur_date);

create index if not exists household_debt_payments_entry_idx
  on public.household_debt_payments (entry_id, paid_on desc);

alter table public.household_settings enable row level security;
alter table public.household_accounts enable row level security;
alter table public.household_entries enable row level security;
alter table public.household_completions enable row level security;
alter table public.household_debt_payments enable row level security;

-- Private admin data: no anon/authenticated policies. Service role bypasses RLS.

insert into public.household_settings (id, fx_usd_krw)
values ('default', 1380)
on conflict (id) do nothing;

insert into public.household_accounts (id, region, cash_balance, safety_buffer)
values
  ('US', 'US', 0, 0),
  ('KR', 'KR', 0, 0)
on conflict (id) do nothing;
