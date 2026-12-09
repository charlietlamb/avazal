import { revokeLegacyLedgerGrants } from "@avazal/ledger/store/staff/legacy-grants";
import {
  overviewQuery,
  workspacesQuery,
} from "@avazal/ledger/store/staff/metrics-query";
import { WINDOW_DAYS, WORKSPACE_PAGE_SIZE } from "@avazal/schema/staff/metrics";
import { type SQL, sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { STAFF_METRICS_ROLE } from "./metrics-role";

const end = sql`($1::timestamp at time zone 'UTC')`;
const start = sql`(($1 - ${WINDOW_DAYS})::timestamp at time zone 'UTC')`;
const window = { start, end };
const dialect = new PgDialect();
const compile = (query: SQL) => dialect.sqlToQuery(query.inlineParams()).sql;

export const metricsBootstrap = (runtimeRole: string) => {
  const login = compile(sql`${sql.identifier(runtimeRole)}`);
  return sql.raw(`
  do $role$
  begin
    perform pg_catalog.pg_advisory_xact_lock(19743, 81001);
    if not exists (select from pg_catalog.pg_roles where rolname = '${STAFF_METRICS_ROLE}') then
      create role ${STAFF_METRICS_ROLE} noinherit;
    end if;
  end;
  $role$;

  alter role ${STAFF_METRICS_ROLE} nologin noinherit password null;
  grant ${STAFF_METRICS_ROLE} to ${login} with inherit false;
  grant ${STAFF_METRICS_ROLE} to ${login} with set true;
  grant ${STAFF_METRICS_ROLE} to ${login} with admin false;

  revoke usage on schema public, ledger from ${STAFF_METRICS_ROLE};
  revoke select (id) on public.organization from ${STAFF_METRICS_ROLE};
  revoke select (organization_id, user_id) on public.member from ${STAFF_METRICS_ROLE};
  ${compile(revokeLegacyLedgerGrants(STAFF_METRICS_ROLE))}

  create schema if not exists staff_metrics;
  revoke all on schema staff_metrics from public;
  grant usage on schema staff_metrics to ${STAFF_METRICS_ROLE};

  create table if not exists staff_metrics.workspace_label (
    singleton boolean primary key default true check (singleton),
    key bytea not null default pg_catalog.uuid_send(pg_catalog.gen_random_uuid())
  );
  revoke all on staff_metrics.workspace_label from public, ${STAFF_METRICS_ROLE};
  insert into staff_metrics.workspace_label default values on conflict do nothing;

  create or replace function staff_metrics.overview(date)
  returns jsonb
  language sql stable strict security definer
  set search_path = pg_catalog, pg_temp
  as $query$
    select to_jsonb(result) from (${compile(overviewQuery(window))}) result
  $query$;

  create or replace function staff_metrics.workspaces(date, integer)
  returns jsonb
  language sql stable strict security definer
  set search_path = pg_catalog, pg_temp
  as $query$
    select coalesce(jsonb_agg(result.metrics || jsonb_build_object('id', result.id) order by result.sort_key), '[]'::jsonb)
    from (${compile(workspacesQuery(window, WORKSPACE_PAGE_SIZE, sql`$2`, sql`(select key from staff_metrics.workspace_label)`))}) result
  $query$;

  revoke all on all functions in schema staff_metrics from public;
  grant execute on function staff_metrics.overview(date), staff_metrics.workspaces(date, integer)
    to ${STAFF_METRICS_ROLE};
`);
};
