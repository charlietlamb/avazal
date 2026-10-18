import { describe, expect, test } from "bun:test";
import { ThreadId } from "@avazal/schema/mail";
import { fixtureState } from "@/mail/fixtures";
import { threadsForView } from "@/mail/mail-selectors";
import { focused } from "@/mail/thread-navigation";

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
