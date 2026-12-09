\set ON_ERROR_STOP on

select 'create role avazal_staff_metrics login noinherit'
where not exists (select from pg_roles where rolname = 'avazal_staff_metrics') \gexec

alter role avazal_staff_metrics set default_transaction_read_only = on;
alter role avazal_staff_metrics set statement_timeout = '1500ms';
alter role avazal_staff_metrics set lock_timeout = '300ms';
alter role avazal_staff_metrics set idle_in_transaction_session_timeout = '5s';

grant usage on schema public, ledger to avazal_staff_metrics;
grant select (id) on public.organization to avazal_staff_metrics;
grant select (organization_id, user_id) on public.member to avazal_staff_metrics;
grant select (org_id, id, kind, enabled, private_to) on ledger.sources to avazal_staff_metrics;
grant select (org_id, source_id, disabled_at) on ledger.slack_installs to avazal_staff_metrics;
grant select (org_id, source_id, state) on ledger.github_installs to avazal_staff_metrics;
grant select (org_id, source_id, target, state) on ledger.source_targets to avazal_staff_metrics;
grant select (org_id, key_scope) on ledger.restricted_scopes to avazal_staff_metrics;
grant select (org_id, source_id, channel_id, restricted, pause_reason) on ledger.slack_channels to avazal_staff_metrics;
grant select (id, org_id, source_id, key_scope, type, occurred_at, received_at, logical_id) on ledger.events to avazal_staff_metrics;
grant select (org_id, logical_id, event_id, until_seq) on ledger.current_versions to avazal_staff_metrics;
grant select (org_id, source_id, scope, key, erased_at) on ledger.erasures to avazal_staff_metrics;
