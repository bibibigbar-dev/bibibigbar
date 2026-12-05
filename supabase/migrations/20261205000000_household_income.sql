-- Paystub documents and parsed income line items

create table if not exists public.household_income_documents (
  id text primary key,
  employer text not null default '',
  employee_name text not null default '',
  pay_period_start date,
  pay_period_end date,
  pay_date date,
  check_number text not null default '',
  gross_pay numeric not null default 0,
  net_pay numeric not null default 0,
  currency text not null default 'USD' check (currency in ('USD', 'KRW')),
  region text not null default 'US' check (region in ('US', 'KR')),
  file_name text not null,
  file_mime text not null,
  file_path text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.household_income_items (
  id text primary key,
  document_id text not null references public.household_income_documents (id) on delete cascade,
  kind text not null check (kind in ('earning', 'deduction', 'contribution', 'other')),
  name text not null,
  amount numeric not null default 0,
  ytd_amount numeric,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists household_income_documents_pay_date_idx
  on public.household_income_documents (pay_date desc nulls last, created_at desc);

create index if not exists household_income_items_document_idx
  on public.household_income_items (document_id, sort_order);

alter table public.household_income_documents enable row level security;
alter table public.household_income_items enable row level security;
