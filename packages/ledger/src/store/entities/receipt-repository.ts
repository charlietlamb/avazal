import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { EventType, SubjectKey } from "../../schema/envelope";
import { EventId, Seq, SourceId } from "../../schema/ids";
import { openBodies } from "../event-body";
import { newestFirst } from "../event-columns";
import type { LedgerReader } from "../ledger-db";
import { select } from "../store-call";
import { visible } from "../visible";
import type { WorkScope } from "../work-repository";

const ReceiptRow = Schema.Struct({
  id: EventId,
  seq: Schema.NumberFromString.pipe(Schema.compose(Seq)),
  source_id: SourceId,
  subject: SubjectKey,
  type: EventType,
  occurred_at: Schema.DateTimeUtc,
  body: Schema.Uint8ArrayFromSelf,
});

const receiptRows = (
  db: LedgerReader,
  scope: WorkScope,
  where: SQL,
  limit: number
) =>
  select(
    db,
    ReceiptRow,
    sql`select e.id, e.seq, e.source_id, e.subject, e.type, e.occurred_at, e.body
      from ledger.events e where ${visible(scope, scope.asOfSeq)} and (${where})
      order by ${newestFirst} limit ${limit}`
  );

export const receipts = (
  db: LedgerReader,
  scope: WorkScope,
  where: SQL,
  limit: number
) =>
  Effect.flatMap(receiptRows(db, scope, where, limit), (rows) =>
    Effect.map(
      openBodies(rows.map((row) => ({ ...row, org_id: scope.orgId }))),
      (bodies) =>
        rows.flatMap(({ body: _sealed, ...row }, index) =>
          Option.toArray(
            Option.map(bodies[index] ?? Option.none(), (opened) => ({
              ...row,
              ...opened,
            }))
          )
        )
    )
  );

export type Receipt = Effect.Effect.Success<
  ReturnType<typeof receipts>
>[number];
