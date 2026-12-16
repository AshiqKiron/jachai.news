-- News and ops tables are API-only. PostgREST roles (anon, authenticated,
-- service_role) get no privileges and no RLS policies, so a leaked anon or
-- service key cannot read them. The FastAPI pooler user owns the tables and
-- bypasses RLS. User tables (profiles, subscriptions, story activity) stay
-- on their existing policies. Idempotent: safe to re-run on every API boot.

DO $$
DECLARE
  tbl text;
  role_name text;
  client_roles text[] := ARRAY['anon', 'authenticated', 'service_role'];
  keep_tables text[] := ARRAY[
    'profiles',
    'subscriptions',
    'bkash_agreements',
    'payment_transactions',
    'saved_dossiers',
    'custom_alerts',
    'story_follows',
    'story_read_events',
    'article_click_events',
    'promo_codes',
    'promo_code_redemptions'
  ];
BEGIN
  FOR tbl IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND NOT (c.relname = ANY (keep_tables))
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', tbl);
      FOREACH role_name IN ARRAY client_roles
      LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
          EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', tbl, role_name);
        END IF;
      END LOOP;
    EXCEPTION
      WHEN insufficient_privilege THEN
        NULL;
      WHEN undefined_table THEN
        NULL;
    END;
  END LOOP;

  BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM service_role';
    END IF;
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END $$;
