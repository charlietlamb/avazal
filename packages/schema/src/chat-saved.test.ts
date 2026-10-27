import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "./chat-ids";
import { doneIndex, isActivityDone } from "./chat-saved";

const key = {
  conversationId: ConversationId.make("chcv_design"),
  messageId: ExternalId.make("1792885327.955019"),
};
const DONE_AT = new Date("2026-10-21T10:00:00Z");

describe("isActivityDone", () => {
  const done = doneIndex([{ ...key, doneAt: DONE_AT }]);

  test("hides activity on a done message up to when it was marked done", () => {
    expect(isActivityDone(done, key, new Date("2026-10-21T09:59:00Z"))).toBe(
      true
    );
    expect(isActivityDone(done, key, DONE_AT)).toBe(true);
  });

  test("shows activity that arrives after it was marked done", () => {
    expect(isActivityDone(done, key, new Date("2026-10-21T10:01:00Z"))).toBe(
      false
    );
  });

  test("shows activity on other messages", () => {
    expect(
      isActivityDone(
        done,
        { ...key, messageId: ExternalId.make("1792885328.574339") },
        DONE_AT
      )
    ).toBe(false);
  });
});
