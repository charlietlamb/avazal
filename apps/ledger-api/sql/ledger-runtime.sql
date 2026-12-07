REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ledger_runtime;
REVOKE SELECT ON ALL SEQUENCES IN SCHEMA ledger FROM ledger_runtime;
GRANT USAGE ON SCHEMA public, ledger TO ledger_runtime;
GRANT SELECT ON public."user", public.session, public.member, public.organization TO ledger_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ledger TO ledger_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA ledger TO ledger_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE ledger_migrator IN SCHEMA ledger GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ledger_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE ledger_migrator IN SCHEMA ledger GRANT USAGE ON SEQUENCES TO ledger_runtime;
ALTER ROLE ledger_runtime SET jit = off;
