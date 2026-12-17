import { sql } from "drizzle-orm";
import { Array as Arr, Schema } from "effect";
import { workItems } from "../../db/tables/work-items";
import { WorkState } from "../../schema/work";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { WRITE_BATCH_ROWS } from "../../store/write-batch-rows";
import type { ItemRow } from "../types";
import { type NextSeq, txRows } from "./tx-rows";

const ItemRecord = Schema.Struct({
  id: Schema.String,
  state: WorkState,
  anchor: Schema.String,
  merged_into: Nullable(Schema.String),
  opened_at: Instant,
  last_at: Instant,
});

export const readItems = async (
  tx: LedgerTx,
  orgId: string,
  ids: readonly string[]
) =>
  new Map(
    (
      await txRows(
        tx,
        ItemRecord,
        sql`select id, state, anchor, merged_into, opened_at, last_at from ledger.work_items
          where org_id = ${orgId} and id = any(${textArray(ids)})`
      )
    ).map((row): [string, ItemRow] => [
      row.id,
      {
        id: row.id,
        state: row.state,
        anchor: row.anchor,
        mergedInto: row.merged_into,
        openedAt: row.opened_at,
        lastAt: row.last_at,
      },
    ])
  );

export const writeItems = async (
  tx: LedgerTx,
  orgId: string,
  nextSeq: NextSeq,
  items: readonly ItemRow[]
) => {
  if (items.length === 0) {
    return;
  }
  const seq = await nextSeq();
  for (const batch of Arr.chunksOf(items, WRITE_BATCH_ROWS)) {
    await tx
      .insert(workItems)
      .values(
        batch.map((item) => ({
          orgId,
          id: item.id,
          state: item.state,
          anchor: item.anchor,
          mergedInto: item.mergedInto ?? null,
          openedAt: item.openedAt,
          lastAt: item.lastAt,
          seq,
        }))
      )
      .onConflictDoUpdate({
        target: [workItems.orgId, workItems.id],
        set: {
          state: sql`excluded.state`,
          anchor: sql`excluded.anchor`,
          mergedInto: sql`excluded.merged_into`,
          lastAt: sql`excluded.last_at`,
          seq: sql`excluded.seq`,
        },
      });
  }
};
