-- Loan repayment composition for KR loans: principal / interest / combined

alter table public.household_entries
add column if not exists loan_payment_type text
check (
  loan_payment_type is null
  or loan_payment_type in ('principal', 'interest', 'combined')
);

comment on column public.household_entries.loan_payment_type is
  'KR loan payment composition: principal, interest, or combined';
