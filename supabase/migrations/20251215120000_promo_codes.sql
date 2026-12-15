-- Pro checkout promotional codes (service-role writes only).

create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null check (char_length(code) between 3 and 32),
  label text not null default '' check (char_length(label) <= 120),
  percent_off integer not null check (percent_off between 1 and 100),
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  redemption_count integer not null default 0 check (redemption_count >= 0),
  allowed_plans public.subscription_plan[],
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promo_codes_code_key unique (code),
  constraint promo_codes_valid_window check (
    valid_until is null or valid_from is null or valid_until > valid_from
  )
);

comment on table public.promo_codes is
  'Discount codes for khatinews Pro checkout; managed from admin, applied server-side only.';

create trigger promo_codes_set_updated_at
  before update on public.promo_codes
  for each row execute function public.set_updated_at();

create table public.promo_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid not null references public.promo_codes (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete cascade,
  checkout_reference text,
  payment_transaction_id uuid references public.payment_transactions (id) on delete set null,
  redeemed_at timestamptz not null default now(),
  constraint promo_code_redemptions_user_code_unique unique (promo_code_id, user_id)
);

create index promo_code_redemptions_promo_id_idx on public.promo_code_redemptions (promo_code_id);

comment on table public.promo_code_redemptions is
  'One successful Pro purchase per user per promo code; written on payment fulfillment.';

alter table public.promo_codes enable row level security;
alter table public.promo_code_redemptions enable row level security;

create policy "Deny client insert promo codes"
  on public.promo_codes for insert
  to authenticated, anon
  with check (false);

create policy "Deny client update promo codes"
  on public.promo_codes for update
  to authenticated, anon
  using (false);

create policy "Deny client delete promo codes"
  on public.promo_codes for delete
  to authenticated, anon
  using (false);

create policy "Deny client select promo codes"
  on public.promo_codes for select
  to authenticated, anon
  using (false);

create policy "Deny client insert promo redemptions"
  on public.promo_code_redemptions for insert
  to authenticated, anon
  with check (false);

create policy "Deny client update promo redemptions"
  on public.promo_code_redemptions for update
  to authenticated, anon
  using (false);

create policy "Deny client delete promo redemptions"
  on public.promo_code_redemptions for delete
  to authenticated, anon
  using (false);

create policy "Deny client select promo redemptions"
  on public.promo_code_redemptions for select
  to authenticated, anon
  using (false);