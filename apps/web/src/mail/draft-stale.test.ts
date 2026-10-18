import { describe, expect, test } from "bun:test";
import { ThreadId } from "@avazal/schema/mail";
import { canUpdateDraft, staleNote } from "@/mail/draft-stale";
import { FIXTURE_NOW, fixtureState } from "@/mail/fixtures";
import { threadById } from "@/mail/mail-selectors";

const state = fixtureState();

const thread = (id: string) => {
  const found = threadById(state, ThreadId.make(id));
  if (!found) {
    throw new Error(`missing thread ${id}`);
  }
  return found;
};

describe("draft stale", () => {
  test("a stale draft names the reply it was written before", () => {
    expect([
      staleNote(thread("thr_partner_meeting"), state.self, FIXTURE_NOW),
      staleNote(thread("thr_pilot_redlines"), state.self, FIXTURE_NOW),
    ]).toEqual(["Written before Maya's 9:58 reply.", null]);
  });

  test("updating needs a revision based on the latest reply", () => {
    expect([
      canUpdateDraft(thread("thr_partner_meeting"), state.self),
      canUpdateDraft(thread("thr_pilot_redlines"), state.self),
    ]).toEqual([true, false]);
  });
});
