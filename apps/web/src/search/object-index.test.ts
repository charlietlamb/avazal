import { describe, expect, test } from "bun:test";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import type {
  ObjectSummary,
  SearchSummary,
} from "@avazal/schema/refs/object-summary";
import { QueryClient } from "@tanstack/react-query";
import { calendarEventsQuery } from "@/calendar/calendar-queries";
import { documentsQuery } from "@/documents/api/documents-queries";
import { inboxQuery } from "@/mail/data/mail-queries";
import { makeObjectIndex } from "@/search/object-index";
import { mergeFound } from "@/search/use-object-search";

const at = new Date("2026-11-02T10:00:00Z");

const inbox = (subjects: readonly string[]) =>
  ({
    threads: subjects.map((subject, index) => ({
      id: `mthr_${index}`,
      subject,
      lastMessageAt: at,
    })),
  }) as unknown as InboxPage;

const titles = (objects: readonly ObjectSummary[]) =>
  objects.map(({ title }) => title).toSorted();

describe("object index", () => {
  test("summarises threads, events and files already in the cache", () => {
    const client = new QueryClient();
    client.setQueryData(
      inboxQuery({ tab: "all" }).queryKey,
      inbox(["Board pack"])
    );
    client.setQueryData(
      calendarEventsQuery({ from: at, to: at, timeZone: "UTC" }).queryKey,
      [
        {
          id: "cevt_1",
          title: "Board meeting",
          time: { _tag: "AllDay", date: "2026-11-02" },
          meetingLink: null,
        },
      ] as never
    );
    client.setQueryData(documentsQuery().queryKey, [
      { id: "doc_1", name: "Board notes", kind: "file" },
      { id: "doc_2", name: "Board folder", kind: "folder" },
    ] as never);
    const index = makeObjectIndex(client.getQueryCache());
    expect(
      index
        .objects()
        .map(({ _tag }) => _tag)
        .toSorted()
    ).toEqual(["CalendarEvent", "Document", "MailThread"]);
    expect(titles(index.objects())).toEqual([
      "Board meeting",
      "Board notes",
      "Board pack",
    ]);
  });

  test("follows cache updates and removals and tells subscribers", () => {
    const client = new QueryClient();
    const index = makeObjectIndex(client.getQueryCache());
    let heard = 0;
    index.subscribe(() => {
      heard += 1;
    });
    const key = inboxQuery({ tab: "all" }).queryKey;
    client.setQueryData(key, inbox(["Offsite"]));
    client.setQueryData(key, inbox(["Offsite", "Hiring plan"]));
    expect(titles(index.objects())).toEqual(["Hiring plan", "Offsite"]);
    client.removeQueries({ queryKey: key });
    expect(index.objects()).toEqual([]);
    expect(heard).toBe(3);
  });
});

describe("mergeFound", () => {
  const summary = (id: string, title: string): SearchSummary => ({
    _tag: "MailThread",
    id: `mthr_${id}`,
    title,
    url: `https://www.avazal.com/o/mthr_${id}`,
    lastAt: at,
  });

  test("keeps local results first and appends new matching server ones", () => {
    expect(
      mergeFound(
        [summary("1", "Budget review")],
        [
          summary("1", "Budget review"),
          summary("2", "Budget 2027"),
          summary("3", "Lunch"),
        ],
        "budget",
        5
      ).map(({ id }) => id)
    ).toEqual(["mthr_1", "mthr_2"]);
  });
});
