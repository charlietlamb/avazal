import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { OrganizationId, SourceId } from "../../../schema/ids";
import { Instant } from "../../../store/event-columns";
import type { LedgerDb } from "../../../store/ledger-db";
import {
  rowsOf,
  select,
  selectOne,
  storeCall,
} from "../../../store/store-call";
import { NEXT_SEQ, takenSeq } from "../../../store/visibility-seq";
import { seqWrite } from "../../../store/watermark";

export const Stamp = Schema.Union(Schema.DateFromSelf, Instant);

const Enabled = Schema.Struct({ enabled: Schema.Boolean });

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
  members_may_choose: Schema.Boolean,
});
export type InstallRow = typeof InstallRow.Type;

const columns = sql`org_id, source_id, workspace_key, api_app_id, team_id, enterprise_id, is_enterprise_install, bot_user_id, scopes, bot_token, disabled_at, members_may_choose`;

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
  at: Date,
  seal: () => Promise<Uint8Array>
) =>
  storeCall(async () => {
    const botToken = await seal();
    return seqWrite(db, orgId, async (tx) => {
      const { rows: held } = await tx.execute(
        sql`select enabled from ledger.sources where org_id = ${orgId} and id = ${sourceId} for update`
      );
      const wasEnabled = rowsOf(Enabled)(held)[0]?.enabled === true;
      const { rows: erased } = await tx.execute(
        sql`select 1 from ledger.erasures where org_id = ${orgId} and scope = 'source' and key = ${sourceId}`
      );
      if (erased.length > 0) {
        return { seq: 0, result: false };
      }
      await tx.execute(sql`
        insert into ledger.slack_installs (org_id, source_id, workspace_key, api_app_id, team_id, enterprise_id, is_enterprise_install, bot_user_id, scopes, bot_token, installed_by, installed_at)
        values (${orgId}, ${sourceId}, ${fields.workspaceKey}, ${fields.apiAppId}, ${fields.teamId}, ${fields.enterpriseId ?? null}, ${fields.isEnterpriseInstall}, ${fields.botUserId}, ${sql.param(fields.scopes)}::text[], ${botToken}, ${fields.installedBy}, ${at})
        on conflict (org_id, source_id) do update set
          api_app_id = excluded.api_app_id, team_id = excluded.team_id, enterprise_id = excluded.enterprise_id,
          is_enterprise_install = excluded.is_enterprise_install, bot_user_id = excluded.bot_user_id,
          scopes = excluded.scopes, bot_token = excluded.bot_token, installed_by = excluded.installed_by,
          installed_at = excluded.installed_at, disabled_at = null`);
      const { rows } = await tx.execute(
        sql`update ledger.sources set enabled = true, granted_at = ${at}${wasEnabled ? sql`` : sql`, visibility_seq = ${NEXT_SEQ}`}
          where org_id = ${orgId} and id = ${sourceId}
          returning visibility_seq::text as seq`
      );
      return { seq: wasEnabled ? 0 : takenSeq(rows), result: true };
    });
  });

const DueShred = Schema.Struct({
  org_id: OrganizationId,
  source_id: SourceId,
  disabled_at: Stamp,
});

export const dueShreds = (db: LedgerDb, cutoff: Date) =>
  select(
    db,
    DueShred,
    sql`select org_id, source_id, disabled_at from ledger.slack_installs
      where disabled_at is not null and disabled_at <= ${cutoff}`
  );

export const disableInstall = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  noticeAt: Date,
  now: Date
) =>
  storeCall(() =>
    seqWrite(db, orgId, async (tx) => {
      const { rows: held } = await tx.execute(sql`
        select enabled from ledger.sources
        where org_id = ${orgId} and id = ${sourceId} and granted_at < ${noticeAt}
        for update`);
      const source = rowsOf(Enabled)(held)[0];
      if (source === undefined) {
        return { seq: 0, result: false };
      }
      const { rows: cleared } = await tx.execute(sql`
        update ledger.slack_installs set bot_token = null, disabled_at = ${now}
        where org_id = ${orgId} and source_id = ${sourceId} and disabled_at is null
        returning source_id`);
      if (cleared.length === 0 && !source.enabled) {
        return { seq: 0, result: false };
      }
      const { rows } = source.enabled
        ? await tx.execute(sql`
          update ledger.sources set enabled = false, visibility_seq = ${NEXT_SEQ}
          where org_id = ${orgId} and id = ${sourceId}
          returning visibility_seq::text as seq`)
        : { rows: [] };
      await tx.execute(sql`
        update ledger.deliveries set state = 'failed', reason = 'source_disabled', payload = null, lease_until = null, lease_token = null
        where org_id = ${orgId} and source_id = ${sourceId} and state in ('pending', 'leased')`);
      return { seq: takenSeq(rows), result: true };
    })
  );
