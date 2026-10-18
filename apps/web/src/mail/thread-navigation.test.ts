import { describe, expect, test } from "bun:test";
import { ThreadId } from "@avazal/schema/mail";
import { fixtureState } from "@/mail/fixtures";
import { threadsForView } from "@/mail/mail-selectors";
import { actionTarget, focused } from "@/mail/thread-navigation";

const updates = threadsForView(fixtureState(), "updates");

const subjectOf = (id: ThreadId | null) =>
  updates.find((thread) => thread.id === id)?.subject;

describe("focused", () => {
  test("keeps a cursor that is in the current list", () => {
    const second = updates[1]?.id ?? null;
    expect(subjectOf(focused(updates, second))).toBe(
      "Weekly digest for Avazal"
    );
  });

  test("falls back to the first thread when the cursor belongs to another view", () => {
    expect(subjectOf(focused(updates, ThreadId.make("thr_lumen_intro")))).toBe(
      "Payout of $18,420.00 is on the way"
    );
  });

  test("returns null for an empty list", () => {
    expect(focused([], null)).toBeNull();
  });
});

describe("actionTarget", () => {
  test("targets the open thread over the list cursor", () => {
    const open = ThreadId.make("thr_lumen_intro");
    expect(actionTarget(open, updates, updates[1]?.id ?? null)).toBe(open);
  });

  test("targets the focused list thread when nothing is open", () => {
    expect(subjectOf(actionTarget(null, updates, null))).toBe(
      "Payout of $18,420.00 is on the way"
    );
    expect(subjectOf(actionTarget(null, updates, updates[1]?.id ?? null))).toBe(
      "Weekly digest for Avazal"
    );
  });

  test("has no target in an empty list", () => {
    expect(actionTarget(null, [], null)).toBeNull();
  });
});
