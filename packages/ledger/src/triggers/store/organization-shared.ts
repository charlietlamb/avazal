import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { RecordedTriggerChannel } from "../../schema/trigger";
import type { LedgerReader } from "../../store/ledger-db";
import { select } from "../../store/store-call";

const SharedChannel = Schema.extend(
  RecordedTriggerChannel,
  Schema.Struct({ source_id: Schema.String })
);

export const organizationChannels = (db: LedgerReader, orgId: string) =>
  select(
    db,
    SharedChannel,
    sql`select t.target as id, c.name, s.name as workspace, t.source_id
      from ledger.source_targets t
      join ledger.sources s on s.org_id = t.org_id and s.id = t.source_id
        and s.kind = 'slack' and s.enabled and s.private_to is null
      join ledger.slack_installs i on i.org_id = t.org_id and i.source_id = t.source_id
        and i.disabled_at is null
      join ledger.slack_channels c on c.org_id = t.org_id and c.source_id = t.source_id
        and c.channel_id = t.target and not c.restricted and c.pause_reason is null
      where t.org_id = ${orgId} and t.state = 'recording' and t.via = 'organization'
        and exists (
          select 1 from ledger.slack_connections k
          where k.org_id = t.org_id and k.source_id = t.source_id and k.bot and k.token is not null
        )
      order by lower(c.name), s.name, t.target`
  );

export const sharedChannelKey = (sourceId: string, channelId: string) =>
  `${sourceId}:${channelId}`;

export const organizationChannelKeys = (db: LedgerReader, orgId: string) =>
  Effect.map(
    organizationChannels(db, orgId),
    (rows) =>
      new Set(rows.map((row) => sharedChannelKey(row.source_id, row.id)))
  );

export const githubConnected = (db: LedgerReader, orgId: string) =>
  Effect.map(
    select(
      db,
      Schema.Struct({ connected: Schema.Boolean }),
      sql`select exists (
        select 1 from ledger.github_installs i
        join ledger.sources s on s.org_id = i.org_id and s.id = i.source_id
          and s.enabled and s.private_to is null
        where i.org_id = ${orgId} and i.state = 'active'
      ) as connected`
    ),
    ([row]) => row?.connected === true
  );
