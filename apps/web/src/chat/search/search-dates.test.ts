import { describe, expect, test } from "bun:test";
import { withRecentSearch } from "@/chat/search/recent-searches";
import {
  daySpan,
  daySpanLabel,
  daySpanRange,
  isDaySpan,
} from "@/chat/search/search-dates";

const now = new Date(2026, 10, 21, 12);

describe("day spans", () => {
  test("only real, non-empty spans are accepted", () => {
    expect(isDaySpan("2026-03-01..2026-03-31")).toBe(true);
    expect(isDaySpan("2026-03-01..")).toBe(true);
    expect(isDaySpan("..2026-03-31")).toBe(true);
    expect(isDaySpan("..")).toBe(false);
    expect(isDaySpan("2026-02-30..")).toBe(false);
    expect(isDaySpan("march..")).toBe(false);
  });

  test("a span covers whole local days", () => {
    expect(daySpanRange(daySpan("2026-03-01..2026-03-31"))).toEqual({
      after: new Date(2026, 2, 1),
      before: new Date(2026, 3, 1),
    });
  });

  test("labels read like Slack's filter chip", () => {
    const label = (value: string) => daySpanLabel(daySpan(value), now);
    expect(label("2026-03-01..2026-03-31")).toBe("1 Mar – 31 Mar");
    expect(label("2026-11-20..2026-11-20")).toBe("On 20 Nov");
    expect(label("2025-09-02..")).toBe("Since 2 Sep 2025");
    expect(label("..2026-10-01")).toBe("Until 1 Oct");
  });
});

describe("recent searches", () => {
  test("newest first, deduplicated ignoring case, capped", () => {
    expect(withRecentSearch(["Budget", "launch"], "budget")).toEqual([
      "budget",
      "launch",
    ]);
    expect(withRecentSearch(["a"], "  ")).toEqual(["a"]);
    expect(withRecentSearch(["a", "b", "c", "d", "e", "f"], "g")).toHaveLength(
      6
    );
  });
});
