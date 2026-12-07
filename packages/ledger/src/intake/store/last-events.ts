import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { openBody } from "../../store/event-body";
import { microsOf, newestFirst } from "../../store/event-columns";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { visible } from "../../store/visible";
import { readWatermark } from "../../store/watermark";

const LastEventRow = Schema.Struct({
  id: Schema.String,
  org_id: Schema.String,
  source_id: Schema.String,
  occurred_micros: Schema.NumberFromString,
  body: Schema.Uint8ArrayFromSelf,
});

export interface LastEvent {
  readonly atMicros: number;
  readonly title: string;
}

export const lastEventJson = (last: LastEvent | undefined) =>
  last && {
    at: new Date(last.atMicros / 1000).toISOString(),
    title: last.title,
  };

export const readLastEvents = (
  db: LedgerDb,
  orgId: string,
  sourceIds: readonly string[]
) =>
  Effect.gen(function* () {
    if (sourceIds.length === 0) {
      return new Map<string, LastEvent>();
    }
    const asOfSeq = yield* readWatermark(db, orgId);
    const rows = yield* select(
      db,
      LastEventRow,
      sql`select latest.id, latest.org_id, latest.source_id, latest.occurred_micros, latest.body
        from unnest(${textArray(sourceIds)}) as s(id)
        cross join lateral (
          select e.id, e.org_id, e.source_id, ${microsOf(sql`e.occurred_at`)} as occurred_micros, e.body
          from ledger.events e
          where e.source_id = s.id and ${visible({ orgId, viewer: "" }, asOfSeq)}
          order by ${newestFirst}
          limit 1
        ) latest`
    );
    const opened = yield* Effect.forEach(rows, (row) =>
      Effect.map(openBody(row.org_id, row.id, row.body), (body) =>
        Option.map(
          body,
          ({ title }) =>
            [row.source_id, { atMicros: row.occurred_micros, title }] as const
        )
      )
    );
    return new Map<string, LastEvent>(opened.flatMap(Option.toArray));
  });
