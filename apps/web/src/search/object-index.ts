import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { FileNode } from "@avazal/schema/documents";
import type { InboxPage } from "@avazal/schema/mail";
import type { ThreadRow } from "@avazal/schema/mail-ai";
import {
  CalendarEventId,
  MailThreadId,
  type ObjectSummary,
} from "@avazal/schema/refs/object-summary";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import type { Query, QueryCache, QueryKey } from "@tanstack/react-query";
import { Schema } from "effect";
import { EVENTS_KEY } from "@/calendar/calendar-queries";
import { DOCUMENTS_KEY } from "@/documents/documents-queries";
import { INBOX_KEY } from "@/mail/mail-queries";

type Summarize = (data: unknown) => readonly ObjectSummary[];

const isThreadId = Schema.is(MailThreadId);
const isEventId = Schema.is(CalendarEventId);

const threadSummary = (row: ThreadRow): readonly ObjectSummary[] =>
  isThreadId(row.id)
    ? [
        {
          _tag: "MailThread",
          id: row.id,
          title: row.subject,
          url: objectUrl(row.id),
          lastAt: row.lastMessageAt,
        },
      ]
    : [];

const eventSummary = (event: CalendarEventView): readonly ObjectSummary[] =>
  isEventId(event.id)
    ? [
        {
          _tag: "CalendarEvent",
          id: event.id,
          title: event.title,
          url: objectUrl(event.id),
          time: event.time,
          meetingLink: event.meetingLink,
        },
      ]
    : [];

const fileSummary = (node: FileNode): readonly ObjectSummary[] =>
  node.kind === "file"
    ? [
        {
          _tag: "Document",
          id: node.id,
          title: node.name,
          url: objectUrl(node.id),
          source: "avazal",
        },
      ]
    : [];

const SOURCES: readonly (readonly [QueryKey, Summarize])[] = [
  [INBOX_KEY, (data) => (data as InboxPage).threads.flatMap(threadSummary)],
  [
    EVENTS_KEY,
    (data) => (data as readonly CalendarEventView[]).flatMap(eventSummary),
  ],
  [
    [...DOCUMENTS_KEY, "list"],
    (data) => (data as readonly FileNode[]).flatMap(fileSummary),
  ],
];

const startsWith = (key: QueryKey, prefix: QueryKey) =>
  prefix.every((part, index) => key[index] === part);

const summarizerFor = (key: QueryKey) =>
  SOURCES.find(([prefix]) => startsWith(key, prefix))?.[1];

export interface ObjectIndex {
  readonly objects: () => readonly ObjectSummary[];
  readonly subscribe: (listener: () => void) => () => void;
}

export const makeObjectIndex = (cache: QueryCache): ObjectIndex => {
  const seen = new Map<string, unknown>();
  const byQuery = new Map<string, readonly ObjectSummary[]>();
  const listeners = new Set<() => void>();
  let objects: readonly ObjectSummary[] = [];

  const rebuild = () => {
    const byId = new Map<string, ObjectSummary>();
    for (const summaries of byQuery.values()) {
      for (const summary of summaries) {
        byId.set(summary.id, summary);
      }
    }
    objects = [...byId.values()];
    for (const listener of listeners) {
      listener();
    }
  };

  const track = (query: Query) => {
    const summarize = summarizerFor(query.queryKey);
    const data = query.state.data;
    if (summarize === undefined || seen.get(query.queryHash) === data) {
      return false;
    }
    seen.set(query.queryHash, data);
    byQuery.set(query.queryHash, data === undefined ? [] : summarize(data));
    return true;
  };

  const forget = (query: Query) => {
    seen.delete(query.queryHash);
    return byQuery.delete(query.queryHash);
  };

  if (cache.getAll().map(track).some(Boolean)) {
    rebuild();
  }
  cache.subscribe((event) => {
    const changed =
      event.type === "removed" ? forget(event.query) : track(event.query);
    if (changed) {
      rebuild();
    }
  });

  return {
    objects: () => objects,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
