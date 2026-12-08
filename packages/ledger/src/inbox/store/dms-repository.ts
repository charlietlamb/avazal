import { and, eq, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { inboxDms } from "../../db/tables/inbox-dms";
import { AskId, PersonId } from "../../schema/ids";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select, storeCall } from "../../store/store-call";
import type { Settlement } from "../../triggers/delivery";

const Subscriber = Schema.Struct({
  org_id: Schema.String,
  person_id: PersonId,
  since: Schema.NumberFromString,
});
export type Subscriber = typeof Subscriber.Type;

const Claimed = Schema.Struct({ ask_id: AskId });

export const subscribers = (db: LedgerDb) =>
  select(
    db,
    Subscriber,
    sql`select org_id, person_id, (extract(epoch from slack_dms_at) * 1000)::int8::text as since
      from ledger.inbox_settings where slack_dms_at is not null`
  );

export const claimDms = (
  db: LedgerDb,
  { org_id, person_id }: Subscriber,
  asks: readonly AskId[],
  now: Date
) =>
  asks.length === 0
    ? Effect.succeed([])
    : Effect.map(
        select(
          db,
          Claimed,
          sql`insert into ledger.inbox_dms (org_id, person_id, ask_id, created_at)
            select ${org_id}, ${person_id}, unnest(${textArray(asks)}), ${now.toISOString()}::timestamptz
            on conflict do nothing returning ask_id`
        ),
        (rows) => rows.map(({ ask_id }) => ask_id)
      );

export const settleDm = (
  db: LedgerDb,
  { org_id, person_id }: Subscriber,
  ask: AskId,
  { outcome, reason }: Settlement,
  settledAt: Date
) =>
  storeCall(() =>
    db
      .update(inboxDms)
      .set({ outcome, reason: reason ?? null, settledAt })
      .where(
        and(
          eq(inboxDms.orgId, org_id),
          eq(inboxDms.personId, person_id),
          eq(inboxDms.askId, ask)
        )
      )
  );
