import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { OrganizationId, SourceId } from "../../../schema/ids";
import { Instant } from "../../../store/event-columns";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, selectOne, storeCall } from "../../../store/store-call";

export const Stamp = Schema.Union(Schema.DateFromSelf, Instant);

export const InstallRoute = Schema.Struct({
  org_id: OrganizationId,
  source_id: SourceId,
  api_app_id: Schema.String,
  bot_user_id: Schema.String,
  team_id: Schema.String,
  granted_at: Stamp,
  enabled: Schema.Boolean,
});
export type InstallRoute = typeof InstallRoute.Type;

export interface RouteQuery {
  readonly apiAppId: string;
  readonly enterpriseId: string | undefined;
  readonly teamId: string | undefined;
}

export const routeInstall = (db: LedgerDb, query: RouteQuery) =>
  selectOne(
    db,
    InstallRoute,
    sql`select i.org_id, i.source_id, i.api_app_id, i.bot_user_id, i.team_id, s.granted_at, s.enabled
      from ledger.slack_installs i
      join ledger.sources s on s.org_id = i.org_id and s.id = i.source_id
      where i.api_app_id = ${query.apiAppId}
        and i.workspace_key in (${query.teamId ?? null}, ${query.enterpriseId ?? null})
      order by (i.workspace_key = ${query.teamId ?? null}) desc
      limit 1`
  );

export const InstallRow = Schema.Struct({
  org_id: OrganizationId,
  source_id: SourceId,
  workspace_key: Schema.String,
  api_app_id: Schema.String,
  team_id: Schema.String,
  enterprise_id: Schema.NullOr(Schema.String),
  is_enterprise_install: Schema.Boolean,
  bot_user_id: Schema.String,
  scopes: Schema.Array(Schema.String),
  bot_token: Schema.NullOr(Schema.Uint8ArrayFromSelf),
  disabled_at: Schema.NullOr(Stamp),
  shredded_at: Schema.NullOr(Stamp),
  members_may_choose: Schema.Boolean,
});
export type InstallRow = typeof InstallRow.Type;

const columns = sql`org_id, source_id, workspace_key, api_app_id, team_id, enterprise_id, is_enterprise_install, bot_user_id, scopes, bot_token, disabled_at, shredded_at, members_may_choose`;

export const readInstall = (db: LedgerDb, orgId: string, sourceId: string) =>
  selectOne(
    db,
    InstallRow,
    sql`select ${columns} from ledger.slack_installs where org_id = ${orgId} and source_id = ${sourceId}`
  );

export const readInstallByWorkspace = (db: LedgerDb, workspaceKey: string) =>
  selectOne(
    db,
    InstallRow,
    sql`select ${columns} from ledger.slack_installs where workspace_key = ${workspaceKey}`
  );

export interface InstallFields {
  readonly apiAppId: string;
  readonly botToken: Uint8Array;
  readonly botUserId: string;
  readonly enterpriseId: string | undefined;
  readonly installedBy: string;
  readonly isEnterpriseInstall: boolean;
  readonly scopes: readonly string[];
  readonly teamId: string;
  readonly workspaceKey: string;
}

export const upsertInstall = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  fields: InstallFields,
  at: Date
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      await tx.execute(
        sql`select 1 from ledger.sources where org_id = ${orgId} and id = ${sourceId} for update`
      );
      await tx.execute(sql`
        insert into ledger.slack_installs (org_id, source_id, workspace_key, api_app_id, team_id, enterprise_id, is_enterprise_install, bot_user_id, scopes, bot_token, installed_by, installed_at)
        values (${orgId}, ${sourceId}, ${fields.workspaceKey}, ${fields.apiAppId}, ${fields.teamId}, ${fields.enterpriseId ?? null}, ${fields.isEnterpriseInstall}, ${fields.botUserId}, ${sql.param(fields.scopes)}::text[], ${fields.botToken}, ${fields.installedBy}, ${at})
        on conflict (org_id, source_id) do update set
          api_app_id = excluded.api_app_id, team_id = excluded.team_id, enterprise_id = excluded.enterprise_id,
          is_enterprise_install = excluded.is_enterprise_install, bot_user_id = excluded.bot_user_id,
          scopes = excluded.scopes, bot_token = excluded.bot_token, installed_by = excluded.installed_by,
          installed_at = excluded.installed_at, disabled_at = null, shredded_at = null`);
      await tx.execute(
        sql`update ledger.sources set enabled = true, granted_at = ${at} where org_id = ${orgId} and id = ${sourceId}`
      );
    })
  );

const DueShred = Schema.Struct({
  org_id: OrganizationId,
  source_id: SourceId,
});

export const dueShreds = (db: LedgerDb, cutoff: Date) =>
  select(
    db,
    DueShred,
    sql`select org_id, source_id from ledger.slack_installs
      where disabled_at is not null and disabled_at <= ${cutoff} and shredded_at is null`
  );

export const markShredded = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  at: Date
) =>
  storeCall(() =>
    db.execute(
      sql`update ledger.slack_installs set shredded_at = ${at} where org_id = ${orgId} and source_id = ${sourceId}`
    )
  );

export const disableInstall = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  noticeAt: Date,
  now: Date
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      const { rows } = await tx.execute(sql`
        update ledger.sources set enabled = false
        where org_id = ${orgId} and id = ${sourceId} and enabled and granted_at < ${noticeAt}
        returning id`);
      if (rows.length === 0) {
        return false;
      }
      await tx.execute(
        sql`update ledger.slack_installs set bot_token = null, disabled_at = ${now} where org_id = ${orgId} and source_id = ${sourceId}`
      );
      await tx.execute(sql`
        update ledger.deliveries set state = 'failed', reason = 'source_disabled', payload = null, lease_until = null, lease_token = null
        where org_id = ${orgId} and source_id = ${sourceId} and state in ('pending', 'leased')`);
      return true;
    })
  );
