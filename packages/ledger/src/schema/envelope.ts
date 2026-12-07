import { Schema } from "effect";
import { EventId } from "./ids";
import { Rel } from "./relation";
import { Text } from "./text";
import { WebUrl } from "./web-url";

const MAX_DATA_DEPTH = 32;
const MAX_DATA_BYTES = 65_536;

export const EventType = Text(100).pipe(
  Schema.pattern(/^[a-z0-9-]+(\.[a-z0-9_-]+)+$/),
  Schema.brand("EventType")
);
export type EventType = typeof EventType.Type;

export const SubjectKey = Text(512).pipe(
  Schema.pattern(/^[a-z0-9-]+:\S+$/),
  Schema.brand("SubjectKey")
);
export type SubjectKey = typeof SubjectKey.Type;

export const ActorKey = Text(256).pipe(
  Schema.pattern(/^[a-z0-9-]+:[a-z_]+:\S+$/),
  Schema.brand("ActorKey")
);
export type ActorKey = typeof ActorKey.Type;

export const RefTarget = Schema.Union(EventId, SubjectKey);
export type RefTarget = typeof RefTarget.Type;

export const Ref = Schema.Struct({ to: RefTarget, rel: Rel });
export type Ref = typeof Ref.Type;

const WriterSubject = SubjectKey.pipe(
  Schema.filter(
    (subject) =>
      !subject.startsWith("work:") || "Subjects under work: are reserved"
  )
);

const depthOf = (value: unknown): number =>
  typeof value === "object" && value !== null
    ? 1 +
      Object.values(value).reduce(
        (max, entry) => Math.max(max, depthOf(entry)),
        0
      )
    : 0;

export const EventData = Schema.Record({
  key: Schema.String,
  value: Schema.Unknown,
}).pipe(
  Schema.filter(
    (data) =>
      depthOf(data) <= MAX_DATA_DEPTH ||
      `Keep data at most ${MAX_DATA_DEPTH} levels deep`
  ),
  Schema.filter(
    (data) =>
      Buffer.byteLength(JSON.stringify(data)) <= MAX_DATA_BYTES ||
      "Keep data below 64 KiB"
  )
);
export type EventData = typeof EventData.Type;

export const MAX_REFS = 50;

export const EventInput = Schema.Struct({
  type: EventType,
  subject: WriterSubject,
  title: Text(300),
  occurredAt: Schema.optional(Schema.DateTimeUtc),
  actor: Schema.optional(ActorKey),
  refs: Schema.optionalWith(Schema.Array(Ref).pipe(Schema.maxItems(MAX_REFS)), {
    default: () => [],
  }),
  text: Schema.optional(Text(65_536)),
  url: Schema.optional(WebUrl),
  data: Schema.optional(EventData),
  idempotencyKey: Schema.optional(Text(200)),
});
export type EventInput = typeof EventInput.Type;
