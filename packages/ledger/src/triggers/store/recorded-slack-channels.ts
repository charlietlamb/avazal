import { sql } from "drizzle-orm";
import { RecordedTriggerChannel } from "../../schema/trigger";
import type { LedgerReader } from "../../store/ledger-db";
import { select } from "../../store/store-call";

export const recordedSlackChannels = (
  db: LedgerReader,
  orgId: string,
  viewer: string
) =>
  select(
    db,
    RecordedTriggerChannel,
    sql`select id, name, workspace from (
      select distinct on (c.channel_id)
        c.channel_id as id, c.name, s.name as workspace
      from ledger.sources s
      join ledger.source_targets t on t.org_id = s.org_id and t.source_id = s.id
      join ledger.slack_channels c
        on c.org_id = t.org_id and c.source_id = t.source_id and c.channel_id = t.target
      left join ledger.restricted_scopes r
        on r.org_id = c.org_id and r.key_scope = 'ledger:' || c.org_id || ':' || c.source_id || ':' || c.channel_id
      where s.org_id = ${orgId} and s.kind = 'slack' and s.enabled
        and (s.private_to is null or s.private_to = ${viewer})
        and t.state = 'recording'
        and coalesce(${viewer} = any(r.viewers), not c.restricted)
      order by c.channel_id, s.id
    ) channels
    order by lower(name), workspace, id`
  );

export const slackChannelKey = (sourceId: string, channelId: string) =>
  `${sourceId}:${channelId}`;
