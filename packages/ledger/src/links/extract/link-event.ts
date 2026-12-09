import { DateTime, Schema } from "effect";
import { LedgerEvent } from "../../schema/ledger-event";
import { Name } from "../model/rows";

export const LinkEvent = Schema.Struct({
  ...LedgerEvent.pick(
    "id",
    "subject",
    "type",
    "occurredAt",
    "actor",
    "title",
    "text",
    "url",
    "data",
    "refs"
  ).fields,
  producer: Name,
});
export type LinkEvent = typeof LinkEvent.Type;

const DATA = "data.";

const valueAt = (event: LinkEvent, path: string): unknown => {
  if (path === "title" || path === "text" || path === "subject") {
    return event[path];
  }
  if (!path.startsWith(DATA)) {
    return;
  }
  return path
    .slice(DATA.length)
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        typeof value === "object" && value !== null
          ? (value as Record<string, unknown>)[key]
          : undefined,
      event.data
    );
};

export const textAt = (event: LinkEvent, path: string) => {
  const value = valueAt(event, path);
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

export const textsAt = (event: LinkEvent, path: string): string[] => {
  const value = valueAt(event, path);
  const values = Array.isArray(value) ? value : [value];
  return values.filter(
    (item): item is string => typeof item === "string" && item.length > 0
  );
};

export const attributeOf = (event: LinkEvent, name: string) =>
  textAt(event, `${DATA}${name}`);

export const millisOf = (event: LinkEvent) =>
  DateTime.toEpochMillis(event.occurredAt);

export const createdOf = (event: LinkEvent) =>
  Math.min(
    millisOf(event),
    Date.parse(attributeOf(event, "createdAt") ?? "") ||
      Number.POSITIVE_INFINITY
  );

const EDITED = "slack.message.edited";
const DELETED = "slack.message.deleted";
const VERSIONS = new Set(["slack.message.posted", EDITED]);

export const deletedSubjects = (events: readonly LinkEvent[]) =>
  new Set(
    events.filter(({ type }) => type === DELETED).map(({ subject }) => subject)
  );

export const currentVersions = (events: readonly LinkEvent[]) => {
  const deleted = deletedSubjects(events);
  const edited = new Map<string, number>();
  for (const event of events.filter(({ type }) => type === EDITED)) {
    edited.set(
      event.subject,
      Math.max(edited.get(event.subject) ?? 0, millisOf(event))
    );
  }
  return events.filter(
    (event) =>
      !deleted.has(event.subject) &&
      (!VERSIONS.has(event.type) ||
        millisOf(event) >= (edited.get(event.subject) ?? 0))
  );
};
