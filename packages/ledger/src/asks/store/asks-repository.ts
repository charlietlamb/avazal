import { sql } from "drizzle-orm";
import { Option, Schema } from "effect";
import { asks } from "../../db/tables/asks";
import { AskId } from "../../schema/ids";
import { AskKind } from "../../schema/inbox";
import { Instant } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { txRows } from "../../work/store/tx-rows";
import type { AskWrite, OpenAsk } from "../ask-plan";
import { storedAskReason } from "../ask-reason";

const OpenRow = Schema.Struct({
  id: AskId,
  root: Schema.String,
  addressee: Schema.String,
  asker: Schema.String,
  kind: AskKind,
  first_event_id: Schema.String,
  first_asked_at: Instant,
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
      sql`select a.id, a.root, a.addressee, a.asker, a.kind, a.first_event_id, a.last_event_id,
          coalesce(first.occurred_at, a.last_asked_at) as first_asked_at, a.last_asked_at, a.seq::text as seq
        from ledger.asks a
        left join ledger.events first on first.org_id = a.org_id and first.id = a.first_event_id
        where a.org_id = ${orgId} and a.root = any(${textArray(roots)}) and a.until_seq is null`
    )
  ).map((row) => ({
    id: row.id,
    root: row.root,
    addressee: row.addressee,
    asker: row.asker,
    kind: row.kind,
    firstAskedAt: row.first_asked_at,
    firstEventId: row.first_event_id,
    lastEventId: row.last_event_id,
    lastAskedAt: row.last_asked_at,
    seq: row.seq,
  }));

export const writeAsks = async (
  tx: LedgerTx,
  orgId: string,
  seq: number,
  writes: readonly AskWrite[]
) => {
  const closing = writes
    .filter((write) => Option.isSome(write.closes))
    .map((write) => write.id);
  if (closing.length > 0) {
    await tx.execute(sql`
      update ledger.asks set until_seq = ${seq}
      where org_id = ${orgId} and id = any(${textArray(closing)}) and until_seq is null`);
  }
  await tx.insert(asks).values(
    writes.map(({ closes: _, firstAskedAt: __, ...write }) => ({
      orgId,
      ...write,
      reason: storedAskReason(write.reason),
      seq,
    }))
  );
};
