import { sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { EventNotFound } from "../schema/errors";
import type { EventQuery } from "../schema/events-get";
import { EventRow, eventColumns } from "./event-columns";
import { openEvent } from "./event-reader";
import type { LedgerDb } from "./ledger-db";
import { selectOne } from "./store-call";
import { visible } from "./visible";
import type { WorkScope } from "./work-repository";

const notFound = (id: string) =>
  new EventNotFound({
    ref: id,
    hint: "Pass an event id this organization can see",
  });

export const findEvent = (
  db: LedgerDb,
  { orgId, asOfSeq }: WorkScope,
  id: string
) =>
  selectOne(
    db,
    EventRow,
    sql`select ${eventColumns(orgId, asOfSeq)} from ledger.events e
      where e.id = ${id} and ${visible(orgId, asOfSeq)}`
  ).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.fail(notFound(id)),
        onSome: Effect.succeed,
      })
    )
  );

export const makeEvent =
  (db: LedgerDb) => (scope: WorkScope, query: EventQuery) =>
    findEvent(db, scope, query.id).pipe(
      Effect.flatMap((row) => openEvent(row, query.format)),
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.fail(notFound(query.id)),
          onSome: ({ event }) => Effect.succeed(event),
        })
      )
    );
