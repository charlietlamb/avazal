import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { rowsOf, selectOne, storeCall } from "../../../store/store-call";

export const lockTarget = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  channelId: string
) => {
  await tx.execute(
    sql`select 1 from ledger.sources where org_id = ${orgId} and id = ${sourceId} for share`
  );
  const { rows } = await tx.execute(
    sql`select generation from ledger.source_targets where org_id = ${orgId} and source_id = ${sourceId} and target = ${channelId} for update`
  );
  return rowsOf(Schema.Struct({ generation: Schema.Number }))(rows)[0]
    ?.generation;
};

export const ChannelRow = Schema.Struct({
  id: Schema.String,
  state: Schema.String,
  generation: Schema.Number,
  team_id: Schema.NullOr(Schema.String),
  name: Schema.NullOr(Schema.String),
  topic: Schema.NullOr(Schema.String),
  pause_reason: Schema.NullOr(Schema.String),
  restricted: Schema.NullOr(Schema.Boolean),
});
export type ChannelRow = typeof ChannelRow.Type;

export const readChannel = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string
) =>
  selectOne(
    db,
    ChannelRow,
    sql`select t.target as id, t.state, t.generation, c.team_id, c.name, c.topic, c.pause_reason, c.restricted
      from ledger.source_targets t
      left join ledger.slack_channels c
        on c.org_id = t.org_id and c.source_id = t.source_id and c.channel_id = t.target
      where t.org_id = ${orgId} and t.source_id = ${sourceId} and t.target = ${channelId}`
  );

export const renameChannel = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string,
  name: string
) =>
  storeCall(() =>
    db.execute(
      sql`update ledger.slack_channels set name = ${name} where org_id = ${orgId} and source_id = ${sourceId} and channel_id = ${channelId}`
    )
  );

export interface Transition {
  readonly from: readonly string[];
  readonly reason: string | null;
  readonly state: string;
  readonly whenReason?: string;
}

export const transitionChannel = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string,
  transition: Transition
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      if ((await lockTarget(tx, orgId, sourceId, channelId)) === undefined) {
        return false;
      }
      const { rows } = await tx.execute(sql`
        update ledger.source_targets set state = ${transition.state}
        where org_id = ${orgId} and source_id = ${sourceId} and target = ${channelId}
          and state = any(${sql.param(transition.from)}::text[])
          ${
            transition.whenReason === undefined
              ? sql``
              : sql`and exists (select 1 from ledger.slack_channels c
                where c.org_id = ${orgId} and c.source_id = ${sourceId} and c.channel_id = ${channelId}
                  and c.pause_reason = ${transition.whenReason})`
          }
        returning target`);
      if (rows.length === 0) {
        return false;
      }
      await tx.execute(
        sql`update ledger.slack_channels set pause_reason = ${transition.reason} where org_id = ${orgId} and source_id = ${sourceId} and channel_id = ${channelId}`
      );
      return true;
    })
  );
