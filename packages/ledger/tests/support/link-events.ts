import { Schema } from "effect";
import { LinkEvent } from "../../src/links/extract/link-event";
import { keyspaceOf, type Lookup } from "../../src/links/extract/resolve";

type EventInput = Partial<typeof LinkEvent.Encoded> & {
  readonly subject: string;
};

const BASE = Date.parse("2026-12-01T10:00:00Z");

export const eventId = (n: number) => `evt_${String(n).padStart(26, "0")}`;

const at = (minutes: number) => new Date(BASE + minutes * 60_000).toISOString();

export const linkEvent = (n: number, input: EventInput) =>
  Schema.decodeUnknownSync(LinkEvent)({
    id: eventId(n),
    type: "item.updated",
    occurredAt: at(n),
    title: input.subject,
    refs: [],
    producer: input.subject.split(":", 1)[0],
    ...input,
  });

export const seenAt = (seen: Record<string, number>): Lookup => ({
  firstSeen: (subject) =>
    seen[subject] === undefined ? undefined : Date.parse(at(seen[subject])),
  keyspaceSeen: (subject) =>
    Object.keys(seen).some(
      (known) =>
        keyspaceOf(known) !== undefined &&
        keyspaceOf(known) === keyspaceOf(subject)
    ),
});
