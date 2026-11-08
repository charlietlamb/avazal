import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  chipLabel,
  clearFilters,
  dateRange,
  isFiltered,
  NO_FILTERS,
  searchInput,
} from "@/chat/search/search-filters";

const now = new Date(2026, 9, 25, 10, 15);
const workspaceId = ChatWorkspaceId.make("chws_fixture");
const billing = ConversationId.make("chcv_billing");
const priya = ExternalId.make("U0PRIYA");

describe("dateRange", () => {
  test("today starts at local midnight with no upper bound", () => {
    expect(dateRange("today", now)).toEqual({
      after: new Date(2026, 9, 25),
    });
  });

  test("yesterday is the whole previous local day", () => {
    expect(dateRange("yesterday", now)).toEqual({
      after: new Date(2026, 9, 24),
      before: new Date(2026, 9, 25),
    });
  });

  test("last 7 and 30 days include today", () => {
    expect(dateRange("week", now)).toEqual({ after: new Date(2026, 9, 19) });
    expect(dateRange("month", now)).toEqual({ after: new Date(2026, 8, 26) });
  });

  test("month presets go back whole months from today", () => {
    expect(dateRange("quarter", now)).toEqual({ after: new Date(2026, 6, 25) });
    expect(dateRange("year", now)).toEqual({ after: new Date(2025, 9, 25) });
  });
});

describe("searchInput", () => {
  test("nothing to search without a workspace or a query", () => {
    expect(
      searchInput({
        filters: NO_FILTERS,
        now,
        query: "   ",
        type: "messages",
        workspaceId,
      })
    ).toBeNull();
    expect(
      searchInput({
        filters: NO_FILTERS,
        now,
        query: "refund",
        type: "messages",
        workspaceId: null,
      })
    ).toBeNull();
  });

  test("leaves unset filters out", () => {
    expect(
      searchInput({
        filters: NO_FILTERS,
        now,
        query: " refund ",
        type: "dms",
        workspaceId,
      })
    ).toEqual({
      workspaceId,
      q: "refund",
      type: "dms",
      sort: "relevant",
      threads: false,
    });
  });

  test("maps every filter onto the request", () => {
    expect(
      searchInput({
        filters: {
          date: "yesterday",
          from: priya,
          has: "link",
          in: billing,
          sort: "newest",
          threads: true,
        },
        now,
        query: "refund",
        type: "messages",
        workspaceId,
      })
    ).toEqual({
      workspaceId,
      q: "refund",
      type: "messages",
      sort: "newest",
      threads: true,
      in: billing,
      from: priya,
      has: "link",
      after: new Date(2026, 9, 24),
      before: new Date(2026, 9, 25),
    });
  });
});

describe("filter chips", () => {
  test("label shows the value after the filter name", () => {
    expect(chipLabel("From", null)).toBe("From");
    expect(chipLabel("From", "Priya Raman")).toBe("From: Priya Raman");
  });

  test("sort is not a filter and survives a reset", () => {
    const sorted = { ...NO_FILTERS, sort: "newest" as const };
    expect(isFiltered(sorted)).toBe(false);
    expect(isFiltered({ ...sorted, threads: true })).toBe(true);
    expect(clearFilters({ ...sorted, has: "pin", in: billing })).toEqual(
      sorted
    );
  });
});
