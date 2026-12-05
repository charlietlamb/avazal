import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { IntakeStore } from "../../../intake/store/intake-store";
import type { LastEvent } from "../../../intake/store/last-events";
import { hashedId } from "../../../store/event-version";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, storeCall } from "../../../store/store-call";
import type { GithubInstallActor } from "./github-flow";
import {
  githubRevision,
  lockGithubInstallation,
  stopGithubTargets,
} from "./github-ingress-store";

export const GITHUB_APP_KIND = "github_app";

const CONNECTED: ReadonlySet<string> = new Set(["active", "paused"]);

export const lockGithubSources = (tx: LedgerTx, orgId: string) =>
  tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`ledger.sources:${orgId}`}))`
  );

export const activeGithubApp = (orgId: string) => sql`exists (
  select 1 from ledger.github_installs where org_id = ${orgId} and state in ('active', 'paused')
)`;

export const canReverifyGithub = (db: LedgerDb, orgId: string, id: string) =>
  storeCall(() =>
    db.execute(sql`
      select 1 from ledger.github_installs
      where installation_id = ${id} and org_id = ${orgId} and state <> 'revoked'`)
  ).pipe(Effect.map(({ rows }) => rows.length > 0));

const Connection = Schema.Struct({
  installation_id: Schema.String,
  source_id: Schema.String,
  account: Schema.String,
  account_type: Schema.Literal("User", "Organization", "Enterprise"),
  repositories: Schema.Int,
  status: Schema.Literal(
    "waiting",
    "live",
    "error",
    "paused",
    "disconnected",
    "revoked"
  ),
});

const connectionRows = (db: LedgerDb, org: string) =>
  select(
    db,
    Connection,
    sql`
    select i.installation_id, i.source_id, i.account, i.account_type, t.repositories,
      case when i.state <> 'active' then i.state
        when t.repositories = 0 then 'paused'
        when exists (select 1 from ledger.events e where e.org_id = i.org_id and e.source_id = i.source_id) then 'live'
        when exists (
          select 1 from ledger.deliveries d
          join ledger.source_targets target on target.org_id = d.org_id and target.source_id = d.source_id
            and d.key_scope = 'ledger:' || d.org_id || ':' || d.source_id || ':' || target.target
          where d.org_id = i.org_id and d.source_id = i.source_id and d.state = 'failed'
            and target.state = 'recording' and d.generation = target.generation
        ) then 'error'
        else 'waiting' end as status
    from ledger.github_installs i
    cross join lateral (
      select count(*)::int as repositories from ledger.source_targets t
      where t.org_id = i.org_id and t.source_id = i.source_id and t.state = 'recording'
    ) t
    where i.org_id = ${org} order by i.account, i.installation_id`
  );

const lastEventJson = (last: LastEvent | undefined) =>
  last && {
    at: new Date(last.atMicros / 1000).toISOString(),
    title: last.title,
  };

export const makeGithubConnections = Effect.map(
  IntakeStore,
  (store) => (db: LedgerDb, org: string) =>
    Effect.gen(function* () {
      const rows = yield* connectionRows(db, org);
      const lastEvents = yield* store.lastEvents(
        org,
        rows.map((row) => row.source_id)
      );
      return rows.map((row) => ({
        ...row,
        lastEvent: lastEventJson(lastEvents.get(row.source_id)),
      }));
    })
);

interface Grant {
  readonly githubOwnerId: string;
  readonly githubOwnerLogin: string;
  readonly githubOwnerType: typeof Connection.Type.account_type;
  readonly repositoryIds: readonly string[];
}

export const bindGithub = (
  db: LedgerDb,
  actor: GithubInstallActor,
  id: string,
  verifiedRevision: string,
  grant: Grant
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      const org = actor.orgId;
      await lockGithubInstallation(tx, id);
      await lockGithubSources(tx, org);
      const {
        rows: [current],
      } = await tx.execute<{ revision: string }>(
        sql`select ${githubRevision(sql`${id}`)} as revision`
      );
      if (current?.revision !== verifiedRevision) {
        return "failed" as const;
      }
      const {
        rows: [previous],
      } = await tx.execute<{
        org_id: string;
        source_id: string;
        account_id: string;
        state: string;
      }>(sql`
      select org_id, source_id, account_id, state from ledger.github_installs where installation_id = ${id}`);
      if (
        previous &&
        (previous.org_id !== org || previous.account_id !== grant.githubOwnerId)
      ) {
        return "conflict" as const;
      }

      const source =
        previous?.source_id ?? hashedId("src", GITHUB_APP_KIND, org, id);
      if (previous) {
        const { rows: removed } = await tx.execute<{ target: string }>(sql`
        select target from ledger.source_targets where org_id = ${org} and source_id = ${source}
          and state = 'recording' and not (target = any(${textArray(grant.repositoryIds)}))`);
        await stopGithubTargets(
          tx,
          previous,
          removed.map(({ target }) => target)
        );
      } else {
        await tx.execute(sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at)
        values (${org}, ${source}, ${GITHUB_APP_KIND}, ${`GitHub · ${grant.githubOwnerLogin}`}, ${actor.userId}, now(), now())`);
      }
      await tx.execute(sql`
      insert into ledger.github_installs (installation_id, org_id, source_id, account_id, account, account_type, state)
      values (${id}, ${org}, ${source}, ${grant.githubOwnerId}, ${grant.githubOwnerLogin}, ${grant.githubOwnerType}, 'active')
      on conflict (installation_id) do update set state = 'active', account = excluded.account, account_type = excluded.account_type`);
      if (!(previous && CONNECTED.has(previous.state))) {
        await tx.execute(sql`
        insert into ledger.source_targets (org_id, source_id, target, state, backfill_days, chosen_by, chosen_at)
        select ${org}, ${source}, repo, 'recording', 0, ${actor.userId}, now()
        from unnest(${textArray(grant.repositoryIds)}) as repo
        on conflict (org_id, source_id, target) do update set state = 'recording',
          chosen_by = excluded.chosen_by, chosen_at = excluded.chosen_at`);
      }
      return "connected" as const;
    })
  );

export const disconnectGithub = (db: LedgerDb, orgId: string, id: string) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      await lockGithubInstallation(tx, id);
      const {
        rows: [binding],
      } = await tx.execute<{ org_id: string; source_id: string }>(sql`
      update ledger.github_installs set state = 'disconnected'
      where org_id = ${orgId} and installation_id = ${id} returning org_id, source_id`);
      if (!binding) {
        return false;
      }
      await tx.execute(sql`
      delete from ledger.github_install_intents
      where org_id = ${orgId} and installation_id = ${id}`);
      await tx.execute(sql`
      insert into ledger.github_install_notices (installation_id, digest)
      values (${id}, ${`disconnect:${randomUUID()}`})`);
      await stopGithubTargets(tx, binding);
      return true;
    })
  );
