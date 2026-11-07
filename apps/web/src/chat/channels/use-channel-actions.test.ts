import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { channelRefreshKeys } from "@/chat/channels/use-channel-actions";
import { chatKeys } from "@/chat/data/chat-keys";

const workspaceId = ChatWorkspaceId.make("chws_actions");

describe("channelRefreshKeys", () => {
  test("a join refreshes the whole workspace", () => {
    expect(channelRefreshKeys(workspaceId, "join")).toEqual([
      chatKeys.workspace(workspaceId),
    ]);
  });

  test("other channel changes refresh the channel views", () => {
    const keys = [
      chatKeys.conversation(workspaceId),
      chatKeys.conversationMembers(workspaceId),
      chatKeys.directory(workspaceId),
      chatKeys.messages(workspaceId),
      chatKeys.sidebar(workspaceId),
    ];
    expect(channelRefreshKeys(workspaceId, "leave")).toEqual(keys);
    expect(channelRefreshKeys(workspaceId)).toEqual(keys);
  });
});
