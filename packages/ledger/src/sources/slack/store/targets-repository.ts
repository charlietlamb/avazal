import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, storeCall } from "../../../store/store-call";
import { lockTarget } from "./channel-repository";
import { settle } from "./connection-repository";

export interface ChosenChannel {
  readonly backfillDays: number;
  readonly chosenBy: string;
  readonly member: string;
  readonly name: string;
  readonly restricted: boolean;
  readonly teamId: string;
  readonly topic: string;
  readonly via: "personal" | "organization";
}

export const chooseTarget = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string,
  chosen: ChosenChannel,
  at: Date
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      await lockTarget(tx, orgId, sourceId, channelId);
      const { rows } = await tx.execute(sql`
        insert into ledger.source_targets (org_id, source_id, target, state, backfill_days, via, chosen_by, chosen_at)
        values (${orgId}, ${sourceId}, ${channelId}, 'recording', ${chosen.backfillDays}, ${chosen.via}, ${chosen.chosenBy}, ${at})
        on conflict (org_id, source_id, target) do update set
          state = 'recording', generation = ledger.source_targets.generation + 1,
          backfill_days = excluded.backfill_days, via = excluded.via, backfill_batch_id = null,
          chosen_by = excluded.chosen_by, chosen_at = excluded.chosen_at
        where ledger.source_targets.state <> 'recording'
        returning generation`);
      if (rows.length === 0) {
        return;
      }
      await tx.execute(sql`
        insert into ledger.slack_channels (org_id, source_id, channel_id, team_id, name, topic, restricted)
        values (${orgId}, ${sourceId}, ${channelId}, ${chosen.teamId}, ${chosen.name}, ${chosen.topic}, ${chosen.restricted})
        on conflict (org_id, source_id, channel_id) do update set
          team_id = excluded.team_id, name = excluded.name, topic = excluded.topic, pause_reason = null,
          restricted = ledger.slack_channels.restricted or excluded.restricted`);
      await tx.execute(sql`
        insert into ledger.slack_memberships (org_id, source_id, channel_id, slack_user_id)
        values (${orgId}, ${sourceId}, ${channelId}, ${chosen.member})
        on conflict do nothing`);
      await settle(tx, orgId, sourceId);
      return Number((rows[0] as { generation: number }).generation);
    })
  );

export const deselectTarget = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      if ((await lockTarget(tx, orgId, sourceId, channelId)) === undefined) {
        return;
      }
      const { rows } = await tx.execute(sql`
        update ledger.source_targets set state = 'stopped', generation = generation + 1
        where org_id = ${orgId} and source_id = ${sourceId} and target = ${channelId} and state <> 'stopped'
        returning generation`);
      await tx.execute(sql`
        update ledger.slack_backfills set state = 'stopped'
        where org_id = ${orgId} and source_id = ${sourceId} and channel_id = ${channelId} and state = 'running'`);
      return rows[0] === undefined
        ? undefined
        : Number((rows[0] as { generation: number }).generation);
    })
  );

const TargetRow = Schema.Struct({
  target: Schema.String,
  state: Schema.String,
  backfill_days: Schema.Number,
  generation: Schema.Number,
  name: Schema.NullOr(Schema.String),
  restricted: Schema.Boolean,
  pause_reason: Schema.NullOr(Schema.String),
  backfill_state: Schema.NullOr(Schema.String),
  backfill_pages: Schema.NullOr(Schema.Number),
});
export type TargetRow = typeof TargetRow.Type;

export const listTargets = (db: LedgerDb, orgId: string, sourceId: string) =>
  select(
    db,
    TargetRow,
    sql`select t.target, t.state, t.backfill_days, t.generation, c.name, coalesce(c.restricted, true) as restricted, c.pause_reason,
        b.state as backfill_state, b.pages as backfill_pages
      from ledger.source_targets t
      left join ledger.slack_channels c on c.org_id = t.org_id and c.source_id = t.source_id and c.channel_id = t.target
      left join ledger.slack_backfills b on b.org_id = t.org_id and b.batch_id = t.backfill_batch_id
      where t.org_id = ${orgId} and t.source_id = ${sourceId}
      order by t.target`
  );
