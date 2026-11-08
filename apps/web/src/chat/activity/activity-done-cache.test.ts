import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { withDone, withoutDone } from "@/chat/activity/activity-done-cache";

const key = {
  conversationId: ConversationId.make("chcv_design"),
  messageId: ExternalId.make("1792885327.955019"),
};
const other = { ...key, messageId: ExternalId.make("1792885328.574339") };
const AT = new Date("2026-10-21T10:00:00Z");

describe("activity done cache", () => {
  test("adds a done entry once, newest first", () => {
    const page = withDone(withDone(undefined, other, AT), key, AT);
    expect(withDone(page, key, AT).items.map((item) => item.messageId)).toEqual(
      [key.messageId, other.messageId]
    );
  });

  test("undo removes only that entry", () => {
    const page = withDone(withDone(undefined, other, AT), key, AT);
    expect(withoutDone(page, key).items).toEqual([{ ...other, doneAt: AT }]);
  });
});
