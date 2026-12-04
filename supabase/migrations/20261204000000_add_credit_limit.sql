-- Add credit_limit column to household_entries table
-- For tracking credit card limits separately from debt balance

alter table public.household_entries
add column if not exists credit_limit numeric;

comment on column public.household_entries.credit_limit is 'Credit card limit (for card category)';
