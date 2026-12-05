import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { Position } from "../../store/cursor";
import { atMicros, microsOf } from "../../store/event-columns";
import type { LedgerDb } from "../../store/ledger-db";
import { select } from "../../store/store-call";
import { DeliveryReason, DeliveryState } from "../delivery";
import { publicSource } from "./source-repository";

const DeliveryRow = Schema.Struct({
  id: Schema.String,
  state: DeliveryState,
  reason: Schema.NullOr(DeliveryReason),
  event_ids: Schema.NullOr(Schema.Array(Schema.String)),
  received_micros: Schema.NumberFromString,
});

interface DeliverySummary {
  readonly eventIds: readonly string[];
  readonly id: string;
  readonly reason: DeliveryReason | null;
  readonly receivedMicros: number;
  readonly state: DeliveryState;
}

export interface DeliveryPage {
  readonly items: readonly DeliverySummary[];
  readonly next: Option.Option<Position>;
}

export interface DeliveryQuery {
  readonly after: Option.Option<Position>;
  readonly limit: number;
}

const summaryOf = (row: typeof DeliveryRow.Type): DeliverySummary => ({
  id: row.id,
  state: row.state,
  reason: row.reason,
  eventIds: row.event_ids ?? [],
  receivedMicros: row.received_micros,
});

export const listDeliveries = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  query: DeliveryQuery
) =>
  Effect.gen(function* () {
    const exists = yield* select(
      db,
      Schema.Struct({ one: Schema.Number }),
      sql`select 1 as one from ledger.sources where org_id = ${orgId} and id = ${sourceId} and ${publicSource}`
    );
    if (exists.length === 0) {
      return Option.none<DeliveryPage>();
    }
    const after = Option.match(query.after, {
      onNone: () => sql`true`,
      onSome: (at) =>
        sql`(received_at, id) < (${atMicros(at.micros)}, ${at.id})`,
    });
    const rows = yield* select(
      db,
      DeliveryRow,
      sql`select id, state, reason, event_ids, ${microsOf(sql`received_at`)} as received_micros
        from ledger.deliveries
        where org_id = ${orgId} and source_id = ${sourceId} and ${after}
        order by received_at desc, id desc
        limit ${query.limit + 1}`
    );
    const items = rows.slice(0, query.limit).map(summaryOf);
    const last = items.at(-1);
    return Option.some<DeliveryPage>({
      items,
      next:
        rows.length > query.limit && last !== undefined
          ? Option.some({ micros: last.receivedMicros, id: last.id })
          : Option.none(),
    });
  });
