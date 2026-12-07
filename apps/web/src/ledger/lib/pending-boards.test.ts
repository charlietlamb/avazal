import { describe, expect, test } from "bun:test";
import { isPendingBoard } from "@/ledger/lib/pending-boards";

describe("isPendingBoard", () => {
  test("matches boards without a live backend and their detail pages", () => {
    expect(isPendingBoard("/sources/src_1")).toBe(false);
    expect(isPendingBoard("/settings/data")).toBe(true);
    expect(isPendingBoard("/settings/people")).toBe(true);
  });

  test("keeps live boards and everything else", () => {
    expect(isPendingBoard("/")).toBe(false);
    expect(isPendingBoard("/?people=me")).toBe(false);
    expect(isPendingBoard("/people")).toBe(false);
    expect(isPendingBoard("/people/per_1?q=a")).toBe(false);
    expect(isPendingBoard("/triggers")).toBe(false);
    expect(isPendingBoard("/triggers/trg_1")).toBe(false);
    expect(isPendingBoard("/chains")).toBe(false);
    expect(isPendingBoard("/chains/ENG-412?tab=log")).toBe(false);
    expect(isPendingBoard("/settings/members")).toBe(false);
    expect(isPendingBoard("/settings/api-keys?create=true")).toBe(false);
    expect(isPendingBoard("/w/people")).toBe(false);
    expect(isPendingBoard("/peoples")).toBe(false);
  });
});
