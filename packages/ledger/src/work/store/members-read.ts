import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { txRows } from "./tx-rows";

const PartOf = Schema.Struct({
  subject: Schema.String,
  work_id: Schema.String,
});

export const partOfOf = async (
  tx: LedgerTx,
  orgId: string,
  subjects: readonly string[]
) =>
  new Map(
    (
      await txRows(
        tx,
        PartOf,
        sql`select subject, work_id from ledger.work_members
          where org_id = ${orgId} and kind = 'part_of' and until_seq is null and subject = any(${textArray(subjects)})`
      )
    ).map((row) => [row.subject, row.work_id])
  );

export const membersOfWorks = async (
  tx: LedgerTx,
  orgId: string,
  workIds: readonly string[]
) =>
  (
    await txRows(
      tx,
      PartOf,
      sql`select subject, work_id from ledger.work_members
        where org_id = ${orgId} and kind = 'part_of' and until_seq is null and work_id = any(${textArray(workIds)})`
    )
  ).map((row) => row.subject);
