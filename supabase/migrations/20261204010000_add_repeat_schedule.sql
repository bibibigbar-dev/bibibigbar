-- Add weekly and biweekly repeat options
-- Add day_of_week for weekly/biweekly entries
-- Add start_date and end_date for contract periods

alter table public.household_entries
add column if not exists day_of_week integer check (day_of_week is null or (day_of_week >= 0 and day_of_week <= 6)),
add column if not exists start_date date,
add column if not exists end_date date;

comment on column public.household_entries.day_of_week is 'Day of week for weekly/biweekly entries (0=Sunday, 6=Saturday)';
comment on column public.household_entries.start_date is 'Contract start date';
comment on column public.household_entries.end_date is 'Contract end date (null = no end date)';

-- Update repeat_rule check constraint to include weekly and biweekly
alter table public.household_entries
drop constraint if exists household_entries_repeat_rule_check;

alter table public.household_entries
add constraint household_entries_repeat_rule_check
check (repeat_rule in ('monthly', 'weekly', 'biweekly', 'once'));
