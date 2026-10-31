import type { HistoryDays } from "@avazal/schema/chat";
import { ChatDisconnected } from "@avazal/schema/chat-api";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

export const disconnectChatAccount = async (accountId: ChatAccountId) => {
  const response = await request(`/v1/chat/accounts/${accountId}`, {
    method: "DELETE",
  });
  return Schema.decodeUnknownSync(ChatDisconnected)(await response.json());
};

export const setChatHistory = async ({
  workspaceId,
  historyDays,
}: {
  readonly workspaceId: ChatWorkspaceId;
  readonly historyDays: HistoryDays;
}) => {
  await request(
    `/v1/chat/workspaces/${workspaceId}/history`,
    jsonBody("PUT", { historyDays })
  );
};
