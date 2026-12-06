import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { IntakeStore } from "../../../intake/store/intake-store";
import { lastEventJson } from "../../../intake/store/last-events";
import { hashedId } from "../../../store/event-version";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, storeCall } from "../../../store/store-call";

export const LINEAR_APP_KIND = "linear_app";

export interface LinearInstallActor {
  readonly orgId: string;
  readonly userId: string;
}

export interface LinearTeam {
  readonly id: string;
  readonly issueCount: number;
  readonly key: string;
  readonly name: string;
}

export interface LinearWorkspace {
  readonly id: string;
  readonly name: string;
  readonly teams: readonly LinearTeam[];
  readonly urlKey: string;
}

const lockLinearWorkspace = (tx: LedgerTx, id: string) =>
  tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`ledger.linear:${id}`}))`
  );

const Connection = Schema.Struct({
  organization_id: Schema.String,
  source_id: Schema.String,
  name: Schema.String,
  url_key: Schema.String,
  status: Schema.Literal("waiting", "live", "disconnected", "revoked"),
});

const connectionRows = (db: LedgerDb, org: string) =>
  select(
    db,
    Connection,
    sql`
    select i.organization_id, i.source_id, i.name, i.url_key,
      case when i.state <> 'active' then i.state
        when exists (select 1 from ledger.events e where e.org_id = i.org_id and e.source_id = i.source_id) then 'live'
        else 'waiting' end as status
    from ledger.linear_installs i
    where i.org_id = ${org} order by i.name, i.organization_id`
  );

export const makeLinearConnections = Effect.map(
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

export const bindLinear = (
  db: LedgerDb,
  actor: LinearInstallActor,
  workspace: LinearWorkspace
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      const org = actor.orgId;
      await lockLinearWorkspace(tx, workspace.id);
      const {
        rows: [previous],
      } = await tx.execute<{ org_id: string; source_id: string }>(sql`
      select org_id, source_id from ledger.linear_installs where organization_id = ${workspace.id}`);
      if (previous && previous.org_id !== org) {
        return "conflict" as const;
      }
      const source =
        previous?.source_id ??
        hashedId("src", LINEAR_APP_KIND, org, workspace.id);
      await tx.execute(sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at)
        values (${org}, ${source}, ${LINEAR_APP_KIND}, ${`Linear · ${workspace.name}`}, ${actor.userId}, now(), now())
        on conflict (org_id, id) do update set name = excluded.name`);
      await tx.execute(sql`
      insert into ledger.linear_installs (organization_id, org_id, source_id, name, url_key, state)
      values (${workspace.id}, ${org}, ${source}, ${workspace.name}, ${workspace.urlKey}, 'active')
      on conflict (organization_id) do update set state = 'active', name = excluded.name, url_key = excluded.url_key`);
      await tx.execute(sql`
      delete from ledger.linear_teams where org_id = ${org} and source_id = ${source}
        and not (team_id = any(${textArray(workspace.teams.map(({ id }) => id))}))`);
      for (const team of workspace.teams) {
        await tx.execute(sql`
        insert into ledger.linear_teams (org_id, source_id, team_id, key, name, issue_count)
        values (${org}, ${source}, ${team.id}, ${team.key}, ${team.name}, ${team.issueCount})
        on conflict (org_id, source_id, team_id) do update set key = excluded.key,
          name = excluded.name, issue_count = excluded.issue_count`);
      }
      return "connected" as const;
    })
  );

export const disconnectLinear = (db: LedgerDb, orgId: string, id: string) =>
  storeCall(() =>
    db.execute(sql`
    update ledger.linear_installs set state = 'disconnected'
    where org_id = ${orgId} and organization_id = ${id}
    returning organization_id`)
  ).pipe(Effect.map(({ rows }) => rows.length > 0));

export const revokeLinear = (db: LedgerDb, id: string) =>
  storeCall(() =>
    db.execute(sql`
    update ledger.linear_installs set state = 'revoked'
    where organization_id = ${id} and state = 'active'`)
  );
