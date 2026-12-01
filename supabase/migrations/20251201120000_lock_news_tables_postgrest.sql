-- Close PostgREST / anon / authenticated access to news + ops tables.
-- FastAPI and Celery connect as the database owner (pooler) and bypass RLS.
-- The Next.js app must not read these tables via the Supabase client; use the API.

DO $$
DECLARE
  tbl text;
  news_tables text[] := ARRAY[
    'articles',
    'article_excerpts',
    'article_titles',
    'app_settings',
    'cluster_events',
    'clusters',
    'sources',
    'verification_jobs',
    'verified_claims'
  ];
BEGIN
  FOREACH tbl IN ARRAY news_tables
  LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format(
        'REVOKE ALL ON TABLE public.%I FROM anon, authenticated',
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- New tables created by the API (postgres) should not inherit anon/authenticated grants.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;

COMMENT ON SCHEMA public IS
  'User/auth tables: RLS policies for anon+authenticated. News/ops tables: RLS on, no client policies (API only).';