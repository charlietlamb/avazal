import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, storeCall } from "../../../store/store-call";
import { lockTarget } from "./channel-repository";

export interface ChosenChannel {
  readonly backfillDays: number;
  readonly chosenBy: string;
  readonly name: string;
  readonly teamId: string;
  readonly topic: string;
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
        insert into ledger.source_targets (org_id, source_id, target, state, backfill_days, chosen_by, chosen_at)
        values (${orgId}, ${sourceId}, ${channelId}, 'recording', ${chosen.backfillDays}, ${chosen.chosenBy}, ${at})
        on conflict (org_id, source_id, target) do update set
          state = 'recording', generation = ledger.source_targets.generation + 1,
          backfill_days = excluded.backfill_days, backfill_batch_id = null,
          chosen_by = excluded.chosen_by, chosen_at = excluded.chosen_at
        where ledger.source_targets.state <> 'recording'
        returning generation`);
      if (rows.length === 0) {
        return;
      }
      await tx.execute(sql`
        insert into ledger.slack_channels (org_id, source_id, channel_id, team_id, name, topic)
        values (${orgId}, ${sourceId}, ${channelId}, ${chosen.teamId}, ${chosen.name}, ${chosen.topic})
        on conflict (org_id, source_id, channel_id) do update set
          team_id = excluded.team_id, name = excluded.name, topic = excluded.topic, pause_reason = null, checked_at = null`);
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

export const setMembersMayChoose = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  value: boolean
) =>
  storeCall(() =>
    db.execute(
      sql`update ledger.slack_installs set members_may_choose = ${value} where org_id = ${orgId} and source_id = ${sourceId}`
    )
  );

const TargetRow = Schema.Struct({
  target: Schema.String,
  state: Schema.String,
  backfill_days: Schema.Number,
  generation: Schema.Number,
  name: Schema.NullOr(Schema.String),
  pause_reason: Schema.NullOr(Schema.String),
  backfill_state: Schema.NullOr(Schema.String),
  backfill_pages: Schema.NullOr(Schema.Number),
});
export type TargetRow = typeof TargetRow.Type;

export const listTargets = (db: LedgerDb, orgId: string, sourceId: string) =>
  select(
    db,
    TargetRow,
    sql`select t.target, t.state, t.backfill_days, t.generation, c.name, c.pause_reason,
        b.state as backfill_state, b.pages as backfill_pages
      from ledger.source_targets t
      left join ledger.slack_channels c on c.org_id = t.org_id and c.source_id = t.source_id and c.channel_id = t.target
      left join ledger.slack_backfills b on b.org_id = t.org_id and b.batch_id = t.backfill_batch_id
      where t.org_id = ${orgId} and t.source_id = ${sourceId}
      order by t.target`
  );

const DueCheck = Schema.Struct({
  org_id: Schema.String,
  source_id: Schema.String,
  channel_id: Schema.String,
});
export type DueCheck = typeof DueCheck.Type;

export const dueChecks = (db: LedgerDb, cutoff: Date, limit: number) =>
  select(
    db,
    DueCheck,
    sql`select c.org_id, c.source_id, c.channel_id
      from ledger.slack_channels c
      join ledger.source_targets t
        on t.org_id = c.org_id and t.source_id = c.source_id and t.target = c.channel_id
      join ledger.sources s on s.org_id = c.org_id and s.id = c.source_id
      where t.state <> 'stopped' and s.enabled
        and (c.checked_at is null or c.checked_at < ${cutoff})
      order by c.checked_at nulls first limit ${limit}`
  );

const HomeUser = Schema.Struct({ slack_user_id: Schema.String });

export const touchHomeUser = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  slackUserId: string,
  at: Date
) =>
  storeCall(() =>
    db.execute(sql`
      insert into ledger.slack_home_users (org_id, source_id, slack_user_id, opened_at)
      values (${orgId}, ${sourceId}, ${slackUserId}, ${at})
      on conflict (org_id, source_id, slack_user_id) do update set opened_at = excluded.opened_at`)
  );

export const homeUsers = (db: LedgerDb, orgId: string, sourceId: string) =>
  select(
    db,
    HomeUser,
    sql`select slack_user_id from ledger.slack_home_users where org_id = ${orgId} and source_id = ${sourceId}`
  );
