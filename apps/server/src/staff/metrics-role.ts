import { sql } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import { Effect } from "effect";

export const STAFF_METRICS_ROLE = "avazal_staff_metrics";

export const verifyMetricsRole = (db: ReturnType<typeof drizzle>) =>
  Effect.tryPromise(async () => {
    const { rows } = await db.execute(sql`
      select exists (
        select from pg_catalog.pg_roles r
        where r.rolname = ${STAFF_METRICS_ROLE}
          and r.rolname = current_user and r.rolname = session_user
          and not (r.rolsuper or r.rolcreaterole or r.rolcreatedb or r.rolbypassrls or r.rolreplication or r.rolinherit)
          and not exists (select from pg_catalog.pg_auth_members where member = r.oid)
          and not pg_catalog.has_database_privilege(current_database(), 'CREATE')
          and not exists (
            select from pg_catalog.pg_namespace n where pg_catalog.has_schema_privilege(n.oid, 'CREATE')
          )
          and not exists (
            select from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
            where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
              and c.relkind in ('r', 'p', 'v', 'm', 'f')
              and (pg_catalog.has_table_privilege(c.oid, 'DELETE,TRUNCATE,TRIGGER')
                or pg_catalog.has_any_column_privilege(c.oid, 'SELECT,INSERT,UPDATE,REFERENCES'))
          )
          and not exists (
            select from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
            where p.prosecdef and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
              and pg_catalog.has_schema_privilege(n.oid, 'USAGE')
              and pg_catalog.has_function_privilege(p.oid, 'EXECUTE')
              and p.oid is distinct from to_regprocedure('staff_metrics.overview(date)')
              and p.oid is distinct from to_regprocedure('staff_metrics.workspaces(date,integer)')
          )
          and pg_catalog.has_schema_privilege(to_regnamespace('staff_metrics'), 'USAGE')
          and pg_catalog.has_function_privilege(to_regprocedure('staff_metrics.overview(date)'), 'EXECUTE')
          and pg_catalog.has_function_privilege(to_regprocedure('staff_metrics.workspaces(date,integer)'), 'EXECUTE')
      ) as restricted
    `);
    return rows[0]?.restricted === true;
  }).pipe(
    Effect.orElseSucceed(() => false),
    Effect.withSpan("StaffMetrics.verifyRole")
  );
