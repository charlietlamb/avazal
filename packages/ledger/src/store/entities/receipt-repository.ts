import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { EventType, SubjectKey } from "../../schema/envelope";
import { EventId, Seq, SourceId } from "../../schema/ids";
import { openBody } from "../event-body";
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
  { orgId, asOfSeq }: WorkScope,
  where: SQL,
  limit: number
) =>
  select(
    db,
    ReceiptRow,
    sql`select e.id, e.seq, e.source_id, e.subject, e.type, e.occurred_at, e.body
      from ledger.events e where ${visible(orgId, asOfSeq)} and (${where})
      order by ${newestFirst} limit ${limit}`
  );

const openReceipt = (orgId: string, { body, ...row }: typeof ReceiptRow.Type) =>
  Effect.map(openBody(orgId, row.id, body), (maybe) =>
    Option.map(maybe, (opened) => ({
      ...row,
      ...opened,
    }))
  );

export const receipts = (
  db: LedgerReader,
  scope: WorkScope,
  where: SQL,
  limit: number
) =>
  receiptRows(db, scope, where, limit).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(rows, (row) => openReceipt(scope.orgId, row))
    ),
    Effect.map((opened) => opened.flatMap(Option.toArray))
  );

export type Receipt = Effect.Effect.Success<
  ReturnType<typeof receipts>
>[number];
