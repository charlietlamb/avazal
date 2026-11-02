import { describe, expect, test } from "bun:test";
import { ChangeRequestId } from "@avazal/schema/change-requests";
import {
  parseRecent,
  type RecentChangeRequest,
  titleOf,
  withRecent,
} from "@/change-requests/recent-change-requests";

const recent = (index: number): RecentChangeRequest => ({
  id: ChangeRequestId.make(`creq_${index}`),
  title: `Request ${index}`,
  sessionUrl: `https://claude.ai/code/session_${index}`,
  createdAt: new Date(Date.UTC(2026, 10, 2, 12, index)),
});

describe("recent change requests", () => {
  test("reads what was stored and ignores anything unreadable", () => {
    const stored = JSON.stringify([
      { ...recent(1), createdAt: recent(1).createdAt.toISOString() },
    ]);
    expect(parseRecent(stored)).toEqual([recent(1)]);
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent("not json")).toEqual([]);
    expect(parseRecent('[{"id":"nope"}]')).toEqual([]);
  });

  test("puts the newest first and keeps the last ten", () => {
    const many = Array.from({ length: 10 }, (_, index) => recent(index));
    const next = withRecent(many, recent(42));
    expect(next).toHaveLength(10);
    expect(next[0]).toEqual(recent(42));
    expect(next.at(-1)).toEqual(recent(8));
  });

  test("titles a request by its first line", () => {
    expect(titleOf("  Rename Later to Saved\nand update the docs")).toBe(
      "Rename Later to Saved"
    );
    expect(titleOf("x".repeat(100))).toHaveLength(80);
  });
});
