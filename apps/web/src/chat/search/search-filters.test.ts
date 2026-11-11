import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  dateRange,
  NO_FILTERS,
  searchInput,
  typeCount,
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
    });
  });

  test("maps every filter onto the request", () => {
    expect(
      searchInput({
        filters: {
          date: "yesterday",
          from: priya,
          in: billing,
          sort: "newest",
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
      in: billing,
      from: priya,
      after: new Date(2026, 9, 24),
      before: new Date(2026, 9, 25),
    });
  });
});

describe("typeCount", () => {
  const counts = {
    messages: 12,
    dms: 3,
    files: 4,
    people: 1,
    channels: 1,
    canvases: 2,
  };

  test("All adds up messages, files, people and channels", () => {
    expect(typeCount(counts, "all")).toBe(18);
  });

  test("other tabs show their own count", () => {
    expect(typeCount(counts, "files")).toBe(4);
  });
});
