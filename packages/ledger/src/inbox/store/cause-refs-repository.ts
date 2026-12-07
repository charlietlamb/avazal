import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { InboxItem } from "../../schema/inbox";
import { LedgerEvent } from "../../schema/ledger-event";
import { EventRow, refsOf } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import type { WorkScope } from "../../store/work-repository";

const RefsRow = Schema.Struct({
  id: Schema.String,
  refs: EventRow.fields.refs,
});

const decodeRefs = Schema.decodeUnknown(LedgerEvent.fields.refs);

const causeEvent = ({ cause }: InboxItem) =>
  cause && "event" in cause ? cause.event : undefined;

export const withCauseRefs = (
  db: LedgerReader,
  scope: WorkScope,
  items: readonly InboxItem[]
) =>
  Effect.gen(function* () {
    const ids = [
      ...new Set(items.flatMap((item) => causeEvent(item)?.id ?? [])),
    ];
    if (ids.length === 0) {
      return items;
    }
    const rows = yield* select(
      db,
      RefsRow,
      sql`select e.id, ${refsOf(scope, scope.asOfSeq)} as refs from ledger.events e
        where e.org_id = ${scope.orgId} and e.id = any(${textArray(ids)})`
    );
    const refs = new Map(
      yield* Effect.forEach(rows, (row) =>
        Effect.map(
          Effect.orDie(decodeRefs(row.refs)),
          (decoded) => [row.id, decoded] as const
        )
      )
    );
    return items.map((item): InboxItem => {
      const event = causeEvent(item);
      const found = event && refs.get(event.id);
      return found && item.cause && "event" in item.cause
        ? {
            ...item,
            cause: { ...item.cause, event: { ...event, refs: found } },
          }
        : item;
    });
  });
