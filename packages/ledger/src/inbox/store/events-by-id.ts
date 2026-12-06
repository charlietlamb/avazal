import { sql } from "drizzle-orm";
import { Effect } from "effect";
import type { LedgerEvent } from "../../schema/ledger-event";
import { EventRow, eventColumns } from "../../store/event-columns";
import { openEvents } from "../../store/event-reader";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { visible } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";

export const eventsById = (
  db: LedgerReader,
  { orgId, asOfSeq }: WorkScope,
  ids: readonly string[]
) =>
  select(
    db,
    EventRow,
    sql`select ${eventColumns(orgId, asOfSeq)} from ledger.events e
      where e.id = any(${textArray(ids)}) and ${visible(orgId, asOfSeq)}`
  ).pipe(
    Effect.flatMap((rows) => openEvents(rows, "concise")),
    Effect.map(
      (opened) =>
        new Map<string, LedgerEvent>(
          opened.map(({ event }) => [event.id, event])
        )
    )
  );
