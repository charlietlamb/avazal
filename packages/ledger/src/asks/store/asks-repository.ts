import { type SQL, sql } from "drizzle-orm";
import { Option, Schema } from "effect";
import { asks } from "../../db/tables/asks";
import { AskId } from "../../schema/ids";
import { AskKind } from "../../schema/inbox";
import { Instant } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { txRows } from "../../work/store/tx-rows";
import type { AskWrite, OpenAsk } from "../ask-plan";

const OpenRow = Schema.Struct({
  id: AskId,
  root: Schema.String,
  addressee: Schema.String,
  asker: Schema.String,
  kind: AskKind,
  first_event_id: Schema.String,
  last_event_id: Schema.String,
  last_asked_at: Instant,
  seq: Schema.NumberFromString,
});

export const openAsks = async (
  tx: LedgerTx,
  orgId: string,
  roots: readonly string[]
): Promise<readonly OpenAsk[]> =>
  (
    await txRows(
      tx,
      OpenRow,
      sql`select id, root, addressee, asker, kind, first_event_id, last_event_id, last_asked_at, seq::text as seq
        from ledger.asks
        where org_id = ${orgId} and root = any(${textArray(roots)}) and until_seq is null`
    )
  ).map((row) => ({
    id: row.id,
    root: row.root,
    addressee: row.addressee,
    asker: row.asker,
    kind: row.kind,
    firstEventId: row.first_event_id,
    lastEventId: row.last_event_id,
    lastAskedAt: row.last_asked_at,
    seq: row.seq,
  }));

const closeAsks = async (
  tx: LedgerTx,
  orgId: string,
  seq: number,
  ids: readonly string[],
  also: SQL
) => {
  if (ids.length > 0) {
    await tx.execute(sql`
      update ledger.asks set until_seq = ${seq}
      where org_id = ${orgId} and id = any(${textArray(ids)}) and until_seq is null and ${also}`);
  }
};

export const dropAsks = (
  tx: LedgerTx,
  orgId: string,
  seq: number,
  eventId: string,
  ids: readonly string[]
) => closeAsks(tx, orgId, seq, ids, sql`last_event_id = ${eventId}`);

export const writeAsks = async (
  tx: LedgerTx,
  orgId: string,
  seq: number,
  writes: readonly AskWrite[]
) => {
  await closeAsks(
    tx,
    orgId,
    seq,
    writes.filter((write) => Option.isSome(write.closes)).map(({ id }) => id),
    sql`true`
  );
  await tx
    .insert(asks)
    .values(
      writes.map(({ closes: _, ...write }) => ({ orgId, ...write, seq }))
    );
};
