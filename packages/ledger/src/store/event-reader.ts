import { Array as Arr, Effect, Option, Schema } from "effect";
import { LedgerEvent, type ListFormat } from "../schema/ledger-event";
import { memberPersonOf } from "../schema/person-of";
import { type EventBody, openBodies } from "./event-body";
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

const openChunk = (rows: readonly EventRow[], format: ListFormat) =>
  Effect.flatMap(openBodies(rows), (bodies) =>
    Effect.forEach(rows, (row, index) =>
      Option.match(bodies[index] ?? Option.none(), {
        onNone: () => Effect.succeedNone,
        onSome: (body) =>
          Effect.map(
            Effect.orDie(eventOf(row, body, format)),
            (event): Option.Option<OpenedEvent> => Option.some({ event, body })
          ),
      })
    )
  );

const OPEN_CHUNK = 100;

const yieldToLoop = Effect.async<void>((resume) => {
  const pending = setImmediate(() => resume(Effect.void));
  return Effect.sync(() => clearImmediate(pending));
});

export const openRows = (rows: readonly EventRow[], format: ListFormat) =>
  Effect.map(
    Effect.forEach(Arr.chunksOf(rows, OPEN_CHUNK), (chunk, index) =>
      Effect.zipRight(
        index === 0 ? Effect.void : yieldToLoop,
        openChunk(chunk, format)
      )
    ),
    (chunks) => chunks.flat()
  );

export const openEvents = (rows: readonly EventRow[], format: ListFormat) =>
  Effect.map(openRows(rows, format), Arr.getSomes);

export const openEvent = (row: EventRow, format: ListFormat) =>
  Effect.map(openChunk([row], format), (opened) =>
    Option.flatten(Arr.head(opened))
  );
