import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { channelRefreshKeys } from "@/chat/channels/use-channel-actions";
import { chatKeys } from "@/chat/data/chat-keys";

const workspaceId = ChatWorkspaceId.make("chws_actions");

const conversationId = ConversationId.make("chcv_actions");

describe("channelRefreshKeys", () => {
  test("a join refreshes the whole workspace", () => {
    expect(channelRefreshKeys(workspaceId, "join", conversationId)).toEqual([
      chatKeys.workspace(workspaceId),
    ]);
  });

  test("channel updates refresh only the affected conversation plus its lists", () => {
    const keys = [
      chatKeys.conversation(workspaceId, conversationId),
      chatKeys.conversationMembers(workspaceId, conversationId),
      chatKeys.directory(workspaceId),
      chatKeys.messages(workspaceId, conversationId),
      chatKeys.sidebar(workspaceId),
    ];
    expect(channelRefreshKeys(workspaceId, undefined, conversationId)).toEqual(
      keys
    );
  });

  test("leaving a channel refreshes Sent because it only includes current memberships", () => {
    expect(
      channelRefreshKeys(workspaceId, "leave", conversationId)
    ).toContainEqual(chatKeys.sent(workspaceId));
  });
});
