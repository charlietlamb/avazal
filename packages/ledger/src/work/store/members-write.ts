import { sql } from "drizzle-orm";
import { Array as Arr, Schema } from "effect";
import { workMembers } from "../../db/tables/work-members";
import { MemberKind } from "../../schema/work";
import { Nullable } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { WRITE_BATCH_ROWS } from "../../store/write-batch-rows";
import type { MemberRow } from "../types";
import { type NextSeq, txRows } from "./tx-rows";

const Held = Schema.Struct({
  subject: Schema.String,
  work_id: Schema.String,
  kind: MemberKind,
  via: Nullable(Schema.String),
  confidence: Nullable(Schema.Number),
});

const identity = (row: { kind: string; subject: string; workId: string }) =>
  `${row.subject}\u0000${row.workId}\u0000${row.kind}`;

const signature = (row: Pick<MemberRow, "confidence" | "via">) =>
  `${row.via ?? ""}\u0000${row.confidence === undefined ? "" : Math.fround(row.confidence)}`;

export const reconcileMembers = async (
  tx: LedgerTx,
  orgId: string,
  nextSeq: NextSeq,
  subjects: readonly string[],
  kinds: readonly MemberKind[],
  desired: readonly MemberRow[]
) => {
  const held = (
    await txRows(
      tx,
      Held,
      sql`select subject, work_id, kind, encode(via_key, 'hex') as via, confidence from ledger.work_members
        where org_id = ${orgId} and until_seq is null and subject = any(${textArray(subjects)}) and kind = any(${textArray(kinds)})`
    )
  ).map(
    (row): MemberRow => ({
      subject: row.subject,
      workId: row.work_id,
      kind: row.kind,
      via: row.via,
      confidence: row.confidence,
    })
  );
  const wanted = new Map(desired.map((row) => [identity(row), row]));
  const current = new Map(held.map((row) => [identity(row), row]));
  const stale = held.filter((row) => {
    const next = wanted.get(identity(row));
    return next === undefined || signature(next) !== signature(row);
  });
  const fresh = desired.filter((row) => {
    const prior = current.get(identity(row));
    return prior === undefined || signature(prior) !== signature(row);
  });
  if (stale.length > 0) {
    await tx.execute(sql`
      update ledger.work_members m set until_seq = ${await nextSeq()}
      from unnest(${textArray(stale.map((row) => row.subject))}, ${textArray(stale.map((row) => row.workId))}, ${textArray(stale.map((row) => row.kind))}) as s(subject, work_id, kind)
      where m.org_id = ${orgId} and m.subject = s.subject and m.work_id = s.work_id and m.kind = s.kind and m.until_seq is null`);
  }
  if (fresh.length > 0) {
    const seq = await nextSeq();
    for (const batch of Arr.chunksOf(fresh, WRITE_BATCH_ROWS)) {
      await tx.insert(workMembers).values(
        batch.map((row) => ({
          orgId,
          subject: row.subject,
          workId: row.workId,
          kind: row.kind,
          viaKey: row.via === undefined ? null : Buffer.from(row.via, "hex"),
          confidence: row.confidence ?? null,
          seq,
        }))
      );
    }
  }
};
