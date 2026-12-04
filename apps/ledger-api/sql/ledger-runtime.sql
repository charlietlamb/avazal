REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ledger_runtime;
GRANT USAGE ON SCHEMA public, ledger TO ledger_runtime;
GRANT SELECT ON public."user", public.session, public.member, public.organization TO ledger_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ledger TO ledger_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA ledger TO ledger_runtime;
