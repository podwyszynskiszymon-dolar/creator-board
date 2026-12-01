-- =============================================================================
-- 16 TIGHTEN public.rls_auto_enable() (security pass, 2026-12-01)
--
-- rls_auto_enable() is NOT ours: it belongs to Supabase's "enable RLS
-- automatically on new tables" feature (an event trigger, ensure_rls, that runs
-- after CREATE TABLE in the public schema). The Security Advisor warns because
-- anon / authenticated may EXECUTE it through /rest/v1/rpc. An event-trigger
-- function cannot actually be called that way (Postgres refuses), so this was
-- harmless, but nobody needs that permission: the trigger itself keeps working,
-- since event triggers run as the database owner when a table is created.
--
-- Guarded: the function exists only where the feature is on (not necessarily in
-- the test project), so the migration works in every project.
-- =============================================================================

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
