-- Pendientes técnicos T2 (odd/tasks/pendientes-tecnicos.md, S3).
-- anon and authenticated hold TRUNCATE, REFERENCES and TRIGGER on public
-- tables through Supabase's default privileges. The app never uses them:
-- clients read and write through RLS (SELECT/INSERT/UPDATE/DELETE) and
-- SECURITY DEFINER functions, and TRUNCATE bypasses RLS entirely. Revoke the
-- three on every existing table and stop granting them on future tables
-- created by postgres. SELECT/INSERT/UPDATE/DELETE are untouched.
-- Rollback: GRANT TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public
-- TO anon, authenticated; and the matching ALTER DEFAULT PRIVILEGES ... GRANT.

REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;
