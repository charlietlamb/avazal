import { describe, expect, test } from "bun:test";
import { ComposeDraftId } from "@avazal/schema/mail/ai";
import {
  type ListEntry,
  rowEntries,
  threadTarget,
} from "@/mail/list/list-entries";
import { step } from "@/mail/threads/thread-navigation";

const entries: readonly ListEntry[] = [
  {
    id: "mcmp_1",
    target: { compose: ComposeDraftId.make("mcmp_1") },
    thread: false,
  },
  { id: "mthr_a", target: { thread: "mthr_a" }, thread: true },
  { id: "mthr_b", target: { thread: "mthr_b" }, thread: true },
];

describe("list entries", () => {
  test("j and k reach compose drafts listed before threads", () => {
    expect([
      step(entries, null, 1),
      step(entries, "mcmp_1", 1),
      step(entries, "mthr_a", -1),
    ]).toEqual(["mcmp_1", "mthr_a", "mcmp_1"]);
  });

  test("an empty folder lists nothing", () => {
    expect(rowEntries([])).toEqual([]);
  });
});

describe("threadTarget", () => {
  test("acts on the open thread, or the focused row only when it is a thread", () => {
    expect([
      threadTarget(entries, "mthr_b", "mcmp_1"),
      threadTarget(entries, null, "mthr_a"),
      threadTarget(entries, null, "mcmp_1"),
      threadTarget(entries, null, null),
    ]).toEqual(["mthr_b", "mthr_a", null, null]);
  });
});
