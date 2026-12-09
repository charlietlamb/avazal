import { Database } from "@avazal/db/client";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { LedgerDatabaseLive } from "@avazal/ledger/db/ledger-database";
import { LedgerMigrated } from "@avazal/ledger/db/ledger-migrated";
import { type SQL, sql } from "drizzle-orm";
import { Context, Effect, Layer, Redacted } from "effect";
import type { StaffConfig } from "../../src/staff/config";
import { makeMetricsDatabase, readMetrics } from "../../src/staff/metrics";
import { metricsBootstrap } from "../../src/staff/metrics-bootstrap";
import {
  STAFF_METRICS_ROLE,
  verifyMetricsRole,
} from "../../src/staff/metrics-role";

const MigratedDatabase = LedgerMigrated.pipe(
  Layer.provideMerge(LedgerDatabaseLive),
  Layer.provideMerge(TestDatabase)
);

export const config = {
  allowed: new Set<string>(),
  clientId: "staff-test",
  clientSecret: Redacted.make("staff-test"),
  database: Redacted.make("unused"),
  key: Buffer.alloc(32),
} satisfies StaffConfig;

export const now = new Date("2025-02-12T22:00:00Z");
export const start = "2025-02-05T00:00:00Z";
export const end = "2025-02-12T00:00:00Z";
export const received = "2025-02-08T12:00:00Z";
export const eraseAt = "2025-02-08T00:00:00Z";
export const message = "slack.message.posted";
export const deployment = "slack.deployment.succeeded";
export const pull = "github.pull_request.opened";

export const execute = (query: SQL) =>
  Effect.flatMap(Database, (db) => Effect.promise(() => db.execute(query)));

export class RestrictedMetrics extends Context.Tag("test/RestrictedMetrics")<
  RestrictedMetrics,
  Effect.Effect.Success<ReturnType<typeof makeMetricsDatabase>>
>() {}

export const StaffDatabase = Layer.scoped(
  RestrictedMetrics,
  Effect.gen(function* () {
    const owner = yield* DatabaseConfig;
    const ownerDb = yield* Database;
    yield* Effect.promise(() =>
      ownerDb.transaction((tx) => tx.execute(metricsBootstrap()))
    );
    const url = new URL(Redacted.value(owner.url));
    url.username = STAFF_METRICS_ROLE;
    url.password = "";
    const db = yield* makeMetricsDatabase({
      ...config,
      database: Redacted.make(url.toString()),
    });
    if (!(yield* verifyMetricsRole(db))) {
      return yield* Effect.dieMessage(
        "Staff test connection must use the restricted role"
      );
    }
    return db;
  })
).pipe(Layer.provideMerge(MigratedDatabase));

export const readPage = (after = 0) =>
  Effect.flatMap(RestrictedMetrics, (db) =>
    readMetrics(db, config, now, after)
  );

export const read = readPage();

const seedInstalls = (org: string) =>
  Effect.gen(function* () {
    yield* execute(sql`
      insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at, private_to, enabled)
      select ${org}, id, kind, id, 'fixture', now(), now(), private_to, enabled
      from (values ('slack', 'slack', null, true), ('private', 'slack', 'viewer', true),
        ('slack-off', 'slack', null, true), ('disabled', 'slack', null, false),
        ('github', 'github_app', null, true), ('github-off', 'github_app', null, true),
        ('linear', 'linear_app', null, true)) sources(id, kind, private_to, enabled)`);
    yield* execute(sql`
      insert into ledger.slack_installs
        (org_id, source_id, workspace_key, api_app_id, team_id, is_enterprise_install, installed_by, installed_at, disabled_at)
      select org_id, id, id, 'app', id, false, 'fixture', now(), case when id = 'slack-off' then now() end
      from ledger.sources where org_id = ${org} and kind = 'slack'`);
    yield* execute(sql`
      insert into ledger.github_installs (installation_id, org_id, source_id, account_id, account, account_type, state)
      select id, org_id, id, id, 'fixture', 'Organization', case when id = 'github' then 'active' else 'disconnected' end
      from ledger.sources where org_id = ${org} and kind = 'github_app'`);
    yield* execute(sql`
      insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at)
      select ${org}, source, target, state, 'fixture', now()
      from (values ('slack', 'Copen', 'recording'), ('slack', 'Cerased', 'recording'),
        ('slack', 'Cscoped', 'recording'), ('slack', 'Cprivate', 'recording'),
        ('slack', 'Ddm', 'recording'), ('slack', 'Cpaused', 'recording'),
        ('slack', 'Cunknown', 'stopped'), ('slack', 'Cstopped', 'stopped'),
        ('private', 'Copen', 'recording'), ('disabled', 'Copen', 'recording'),
        ('slack-off', 'Copen', 'recording'), ('github', '1', 'recording'),
        ('github-off', '2', 'recording'), ('linear', 'team', 'recording')) targets(source, target, state)`);
    yield* execute(sql`
      insert into ledger.slack_channels (org_id, source_id, channel_id, team_id, name, restricted, pause_reason)
      select org_id, source_id, target, 'team', target, target = 'Cprivate', case when target = 'Cpaused' then 'no_member' end
      from ledger.source_targets where org_id = ${org} and starts_with(target, 'C') and target <> 'Cunknown'
      union all select ${org}, 'slack', 'Ddm', 'team', 'dm', false, null`);
    yield* execute(sql`
      insert into ledger.restricted_scopes (org_id, key_scope, viewers)
      values (${org}, ${`ledger:${org}:slack:Cscoped`}, array['viewer'])`);
  });

export const insertEvents = (org: string, rows: SQL) =>
  execute(sql`
    with seeded(id, logical, source, target, event_type, happened, ingested, active) as (${rows}),
    numbered as (select *, nextval('ledger.seq') as seq from seeded),
    inserted as (
      insert into ledger.events
        (org_id, id, logical_id, seq, version_hash, source_id, key_scope, type, subject, occurred_at, received_at, time_source, body)
      select ${org}, id, source || ':' || logical, seq, decode(md5(id), 'hex'), source,
        'ledger:' || ${org} || ':' || source || ':' || target, event_type, id, happened::timestamptz,
        ingested::timestamptz, 'occurred', ''::bytea
      from numbered
    )
    insert into ledger.current_versions (org_id, event_id, logical_id, seq, until_seq)
    select ${org}, id, source || ':' || logical, seq,
      case when not active::boolean then seq + 1 end
    from numbered`);

export const event = (
  id: string,
  source: string,
  target: string,
  type: string,
  options?: {
    at?: string;
    receivedAt?: string;
    logical?: string;
    current?: boolean;
  }
) => sql`(${id}, ${options?.logical ?? id}, ${source}, ${target}, ${type},
  ${options?.at ?? start}, ${options?.receivedAt ?? received}, ${options?.current ?? true})`;

export const slackEvent = (
  id: string,
  options?: NonNullable<Parameters<typeof event>[4]> & { target?: string }
) => event(id, "slack", options?.target ?? "Copen", message, options);

export const setup = Effect.gen(function* () {
  const { organizationId } = yield* seedOrganization("staff-metrics");
  yield* seedInstalls(organizationId);
  return organizationId;
});
