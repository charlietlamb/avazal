import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { txRows } from "../../work/store/tx-rows";
import type { EventLabels, StoredLabel } from "../ask-needs";

const LabelRow = Schema.Struct({
  eventId: Schema.String,
  question: Schema.String,
  p: Schema.Number,
  subjectAskId: Schema.NullOr(Schema.String),
});

export const storedLabels = async (
  tx: LedgerTx,
  orgId: string,
  eventIds: readonly string[]
): Promise<ReadonlyMap<string, EventLabels>> => {
  const labels = new Map<string, Map<string, StoredLabel>>();
  for (const { eventId, question, ...label } of await txRows(
    tx,
    LabelRow,
    sql`select distinct on (event_id, question) event_id as "eventId", question, p, subject_ask_id as "subjectAskId"
      from ledger.ask_labels where org_id = ${orgId} and event_id = any(${textArray(eventIds)})
      order by event_id, question, seq desc`
  )) {
    labels.set(
      eventId,
      (labels.get(eventId) ?? new Map()).set(question, label)
    );
  }
  return labels;
};
