-- Checkout references tie PayEurasia payment.reference to a pending row (service-role writes only).

alter table public.payment_transactions
  add column if not exists checkout_reference text;

create unique index if not exists payment_transactions_checkout_reference_unique
  on public.payment_transactions (checkout_reference)
  where checkout_reference is not null;

comment on column public.payment_transactions.checkout_reference is
  'Opaque id sent to PayEurasia as payment.reference; unique while checkout is open or completed.';