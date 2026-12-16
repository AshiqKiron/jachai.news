-- PostgREST service_role needs table privileges (RLS deny policies stay for anon/authenticated).

grant all on table public.promo_codes to service_role;
grant all on table public.promo_code_redemptions to service_role;

revoke all on table public.promo_codes from anon, authenticated;
revoke all on table public.promo_code_redemptions from anon, authenticated;