import { Array as Arr, Effect, Option, Schema } from "effect";
import { LedgerEvent, type ListFormat } from "../schema/ledger-event";
import { memberPersonOf } from "../schema/person-of";
import { type EventBody, openBody } from "./event-body";
import type { EventRow } from "./event-columns";

export interface OpenedEvent {
  readonly body: EventBody;
  readonly event: LedgerEvent;
}

const decodeEvent = Schema.decodeUnknown(LedgerEvent);

const PREVIEW_TEXT = 280;

const SHARED = "attachments";
const HIGH_SURROGATE_END = /[\uD800-\uDBFF]$/;

const firstLines = (text: string | undefined) => {
  const cut = text?.slice(0, PREVIEW_TEXT);
  return cut?.replace(HIGH_SURROGATE_END, "");
};

const flat = (data: EventBody["data"]) =>
  data &&
  Object.fromEntries(
    Object.entries(data).filter(
      ([key, value]) =>
        value === null || typeof value !== "object" || key === SHARED
    )
  );

const projected: Record<ListFormat, (body: EventBody) => object> = {
  concise: () => ({}),
  preview: (body) => ({
    text: firstLines(body.text),
    url: body.url,
    data: flat(body.data),
  }),
  detailed: (body) => ({ text: body.text, url: body.url, data: body.data }),
};

const eventOf = (row: EventRow, body: EventBody, format: ListFormat) =>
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
    person: row.person ?? memberPersonOf(row.actor),
    refs: row.refs,
    ...projected[format](body),
  });

export const openEvent = (row: EventRow, format: ListFormat) =>
  Effect.gen(function* () {
    const body = yield* openBody(row.org_id, row.id, row.body);
    if (Option.isNone(body)) {
      return Option.none<OpenedEvent>();
    }
    const event = yield* Effect.orDie(eventOf(row, body.value, format));
    return Option.some<OpenedEvent>({ event, body: body.value });
  });

const OPEN_CHUNK = 100;

const yieldToLoop = Effect.async<void>((resume) => {
  const pending = setImmediate(() => resume(Effect.void));
  return Effect.sync(() => clearImmediate(pending));
});

export const openEvents = (rows: readonly EventRow[], format: ListFormat) =>
  Effect.forEach(Arr.chunksOf(rows, OPEN_CHUNK), (chunk, index) =>
    Effect.zipRight(
      index === 0 ? Effect.void : yieldToLoop,
      Effect.forEach(chunk, (row) => openEvent(row, format), {
        concurrency: "unbounded",
      })
    )
  ).pipe(
    Effect.map((chunks) =>
      chunks.flat().flatMap((event) => Option.toArray<OpenedEvent>(event))
    )
  );
