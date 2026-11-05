import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { slackSavedChanges } from "@/chat/later/later-slack";

const key = {
  conversationId: ConversationId.make("chcv_general"),
  messageId: ExternalId.make("1800000001.000100"),
};
const at = new Date("2030-01-01T09:00:00Z");

describe("slackSavedChanges", () => {
  test("a new save always goes to Slack", () => {
    expect(
      slackSavedChanges({ kind: "save", message: {} as ChatMessage })
    ).toEqual([{ _tag: "Add" }]);
  });

  test("Avazal-only and unknown items never touch Slack", () => {
    for (const owner of ["avazal", null] as const) {
      expect(
        slackSavedChanges({
          kind: "set",
          key,
          owner,
          patch: { state: "completed" },
        })
      ).toEqual([]);
      expect(slackSavedChanges({ kind: "remove", key, owner })).toEqual([]);
    }
  });

  test("Slack-owned edits map state then reminder, and removal deletes", () => {
    expect(
      slackSavedChanges({
        kind: "set",
        key,
        owner: "slack",
        patch: { state: "archived", remindAt: at },
      })
    ).toEqual([
      { _tag: "Move", state: "archived" },
      { _tag: "Remind", at },
    ]);
    expect(
      slackSavedChanges({
        kind: "set",
        key,
        owner: "slack",
        patch: { remindAt: null },
      })
    ).toEqual([{ _tag: "Remind", at: null }]);
    expect(slackSavedChanges({ kind: "remove", key, owner: "slack" })).toEqual([
      { _tag: "Remove" },
    ]);
  });
});
