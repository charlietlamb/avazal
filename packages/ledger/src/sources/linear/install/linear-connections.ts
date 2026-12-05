import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { OrganizationId, SourceId } from "../../../schema/ids";
import { hashedId } from "../../../store/event-version";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { select, selectOne, storeCall } from "../../../store/store-call";

export const LINEAR_APP_KIND = "linear_app";

export interface LinearInstallActor {
  readonly orgId: string;
  readonly userId: string;
}

export interface LinearWorkspace {
  readonly id: string;
  readonly name: string;
  readonly urlKey: string;
}

const lockLinearWorkspace = (tx: LedgerTx, id: string) =>
  tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`ledger.linear:${id}`}))`
  );

const Connection = Schema.Struct({
  organization_id: Schema.String,
  name: Schema.String,
  url_key: Schema.String,
  status: Schema.Literal("waiting", "live", "disconnected", "revoked"),
});

export const linearConnections = (db: LedgerDb, org: string) =>
  select(
    db,
    Connection,
    sql`
    select i.organization_id, i.name, i.url_key,
      case when i.state <> 'active' then i.state
        when exists (select 1 from ledger.events e where e.org_id = i.org_id and e.source_id = i.source_id) then 'live'
        else 'waiting' end as status
    from ledger.linear_installs i
    where i.org_id = ${org} order by i.name, i.organization_id`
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
      if (!previous) {
        await tx.execute(sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at)
        values (${org}, ${source}, ${LINEAR_APP_KIND}, ${`Linear · ${workspace.name}`}, ${actor.userId}, now(), now())`);
      }
      await tx.execute(sql`
      insert into ledger.linear_installs (organization_id, org_id, source_id, name, url_key, state)
      values (${workspace.id}, ${org}, ${source}, ${workspace.name}, ${workspace.urlKey}, 'active')
      on conflict (organization_id) do update set state = 'active', name = excluded.name, url_key = excluded.url_key`);
      return "connected" as const;
    })
  );

export const disconnectLinear = (db: LedgerDb, orgId: string, id: string) =>
  storeCall(() =>
    db.execute(sql`
    update ledger.linear_installs set state = 'disconnected'
    where org_id = ${orgId} and organization_id = ${id} and state = 'active'
    returning organization_id`)
  ).pipe(Effect.map(({ rows }) => rows.length > 0));

export const revokeLinear = (db: LedgerDb, id: string) =>
  storeCall(() =>
    db.execute(sql`
    update ledger.linear_installs set state = 'revoked'
    where organization_id = ${id} and state = 'active'`)
  );

export const linearBinding = (db: LedgerDb, id: string) =>
  selectOne(
    db,
    Schema.Struct({ org_id: OrganizationId, source_id: SourceId }),
    sql`
    select org_id, source_id from ledger.linear_installs
    where organization_id = ${id} and state = 'active'`
  );
