import { describe, expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import type { LogPage } from "@/ledger/api/contract/log";
import {
  type LogPages,
  logEvents,
  mergeLogTail,
} from "@/ledger/queries/merge-log-tail";

const event = (id: string, seq: number, occurredAt: string) =>
  ({ id, seq, occurredAt }) as unknown as EventView;

const pages = (...items: EventView[]): LogPages => ({
  pageParams: [""],
  pages: [{ items, nextCursor: null, asOfSeq: 5 } as LogPage],
});

const idsOf = (data: LogPages | undefined) =>
  data?.pages[0]?.items.map((item) => item.id);

describe("mergeLogTail", () => {
  test("puts new events on top, newest first, and moves the tail position", () => {
    const data = pages(event("evt_a", 5, "2026-12-05T10:00:00.000Z"));
    const merged = mergeLogTail(
      data,
      {
        items: [
          event("evt_b", 6, "2026-12-05T10:01:00.000Z"),
          event("evt_c", 7, "2026-12-05T10:02:00.000Z"),
        ],
        nextSeq: 7,
      },
      {}
    );
    expect(idsOf(merged)).toEqual(["evt_c", "evt_b", "evt_a"]);
    expect(merged?.pages[0]?.asOfSeq).toBe(7);
  });

  test("skips events already in any page", () => {
    const data = pages(event("evt_a", 5, "2026-12-05T10:00:00.000Z"));
    const merged = mergeLogTail(
      data,
      { items: [event("evt_a", 5, "2026-12-05T10:00:00.000Z")], nextSeq: 5 },
      {}
    );
    expect(idsOf(merged)).toEqual(["evt_a"]);
  });

  test("leaves out events before the range start", () => {
    const merged = mergeLogTail(
      pages(event("evt_a", 5, "2026-12-05T10:00:00.000Z")),
      { items: [event("evt_old", 6, "2026-11-01T10:00:00.000Z")], nextSeq: 6 },
      { from: "2026-12-01T00:00:00.000Z" }
    );
    expect(idsOf(merged)).toEqual(["evt_a"]);
    expect(merged?.pages[0]?.asOfSeq).toBe(6);
  });

  test("flattens pages newest first without repeating an event two pages share", () => {
    const data: LogPages = {
      pageParams: ["", "next"],
      pages: [
        {
          items: [
            event("evt_b", 2, "2026-12-05T10:00:00.000Z"),
            event("evt_new", 9, "2026-11-01T10:00:00.000Z"),
          ],
          nextCursor: "next",
          asOfSeq: 9,
        } as LogPage,
        {
          items: [
            event("evt_b", 2, "2026-12-05T10:00:00.000Z"),
            event("evt_a", 1, "2026-12-05T10:00:00.000Z"),
          ],
          nextCursor: null,
        } as LogPage,
      ],
    };
    expect(logEvents(data).map((item) => item.id)).toEqual([
      "evt_b",
      "evt_a",
      "evt_new",
    ]);
  });

  test("keeps the same data when the tail brings nothing new", () => {
    const data = pages(event("evt_a", 5, "2026-12-05T10:00:00.000Z"));
    expect(mergeLogTail(data, { items: [], nextSeq: 5 }, {})).toBe(data);
  });

  test("does nothing without cached data", () => {
    expect(mergeLogTail(undefined, { items: [], nextSeq: 1 }, {})).toBe(
      undefined
    );
  });
});
