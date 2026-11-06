-- Decision 3: Row Level Security is on for every table with NO public policies.
-- Supabase exposes tables through an API using a public (anon) key. With RLS on and no policy,
-- that key can read nothing. All access goes through server code using the pooled connection
-- (a role that bypasses RLS). Call enable_rls_on_all_tables() again in any migration that adds tables.
CREATE OR REPLACE FUNCTION public.enable_rls_on_all_tables() RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  tbl record;
BEGIN
  FOR tbl IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_\_drizzle%' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl.tablename);
  END LOOP;
END;
$$;
--> statement-breakpoint
SELECT public.enable_rls_on_all_tables();
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.enable_rls_on_all_tables() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.enable_rls_on_all_tables() FROM authenticated';
  END IF;
END;
$$;
