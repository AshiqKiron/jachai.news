-- Same lock as backend/migrations/014_lock_client_roles.sql.
-- Runs on `supabase db push` so news tables are closed even before the API boots.
-- The API migration re-applies this on startup and covers tables created later
-- (feed_pull_cache, ingest_runs, and anything new that is not a user table).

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
