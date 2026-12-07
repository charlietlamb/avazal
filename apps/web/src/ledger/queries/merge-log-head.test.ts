import { describe, expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import type { LogPage } from "@/ledger/api/contract/log";
import {
  type LogPages,
  logEvents,
  mergeLogHead,
} from "@/ledger/queries/merge-log-head";

const event = (id: string, occurredAt: string, chain?: string) =>
  ({ id, occurredAt, chain }) as unknown as EventView;

const A = event("evt_a", "2026-12-05T10:00:00.000Z");
const B = event("evt_b", "2026-12-05T10:01:00.000Z");
const C = event("evt_c", "2026-12-05T10:02:00.000Z");

const page = (items: EventView[], nextCursor: string | null = null) =>
  ({ items, nextCursor, asOfSeq: 5 }) as LogPage;

const pages = (...items: EventView[]): LogPages => ({
  pageParams: [""],
  pages: [page(items)],
});

const idsOf = (data: LogPages | "gap" | undefined) =>
  data === "gap" ? data : data?.pages[0]?.items.map((item) => item.id);

describe("mergeLogHead", () => {
  test("puts new events on top, newest first", () => {
    expect(idsOf(mergeLogHead(pages(A), page([C, B, A], "next")))).toEqual([
      "evt_c",
      "evt_b",
      "evt_a",
    ]);
  });

  test("replaces a listed event whose chain changed, in every page", () => {
    const data: LogPages = {
      pageParams: ["", "next"],
      pages: [page([B], "next"), page([A])],
    };
    const chained = event("evt_a", A.occurredAt, "wrk_1");
    const merged = mergeLogHead(data, page([B, chained]));
    expect(merged !== "gap" && merged?.pages[1]?.items[0]).toBe(chained);
    expect(merged !== "gap" && merged?.pages[0]?.items[0]).toBe(B);
  });

  test("keeps the same data when nothing changed", () => {
    const data = pages(B, A);
    expect(mergeLogHead(data, page([{ ...B }, { ...A }], "next"))).toBe(data);
  });

  test("reports a gap when the head shares nothing with the list and has more", () => {
    expect(mergeLogHead(pages(A), page([C, B], "next"))).toBe("gap");
  });

  test("merges a short head with nothing in common, since nothing is missing", () => {
    expect(idsOf(mergeLogHead(pages(), page([B])))).toEqual(["evt_b"]);
  });

  test("does nothing without cached data", () => {
    expect(mergeLogHead(undefined, page([A]))).toBe(undefined);
  });

  test("flattens pages newest first without repeating an event two pages share", () => {
    const data: LogPages = {
      pageParams: ["", "next"],
      pages: [page([B, C], "next"), page([B, A])],
    };
    expect(logEvents(data).map((item) => item.id)).toEqual([
      "evt_c",
      "evt_b",
      "evt_a",
    ]);
  });
});
