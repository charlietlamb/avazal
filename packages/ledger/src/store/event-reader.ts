import { Effect, Option, Schema } from "effect";
import { type Format, LedgerEvent } from "../schema/ledger-event";
import { type EventBody, openBody } from "./event-body";
import type { EventRow } from "./event-columns";

export interface OpenedEvent {
  readonly body: EventBody;
  readonly event: LedgerEvent;
}

const decodeEvent = Schema.decodeUnknown(LedgerEvent);

const eventOf = (row: EventRow, body: EventBody, format: Format) =>
  decodeEvent({
    id: row.id,
    seq: row.seq,
    organizationId: row.org_id,
    sourceId: row.source_id,
    logicalId: row.logical_id,
    type: row.type,
    subject: row.subject,
    title: body.title,
    occurredAt: row.occurred_at.toISOString(),
    receivedAt: row.received_at.toISOString(),
    timeSource: row.time_source,
    actor: row.actor,
    person: row.person,
    refs: row.refs.map((ref) => ({
      from: row.id,
      to: ref.to,
      rel: ref.rel,
      tier: ref.tier,
      basis: ref.basis,
      confidence: ref.confidence,
    })),
    ...(format === "detailed"
      ? { text: body.text, url: body.url, data: body.data }
      : {}),
  });

export const openEvent = (row: EventRow, format: Format) =>
  Effect.gen(function* () {
    const body = yield* openBody(row.org_id, row.id, row.body);
    if (Option.isNone(body)) {
      return Option.none<OpenedEvent>();
    }
    const event = yield* Effect.orDie(eventOf(row, body.value, format));
    return Option.some<OpenedEvent>({ event, body: body.value });
  });

export const openEvents = (rows: readonly EventRow[], format: Format) =>
  Effect.forEach(rows, (row) => openEvent(row, format), {
    concurrency: "unbounded",
  }).pipe(
    Effect.map((opened) =>
      opened.flatMap((event) => Option.toArray<OpenedEvent>(event))
    )
  );
