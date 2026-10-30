import type { HistoryDays } from "@avazal/schema/chat";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { jsonBody, request } from "@/mail/mail-api";

export const disconnectChatAccount = async (accountId: ChatAccountId) => {
  await request(`/v1/chat/accounts/${accountId}`, { method: "DELETE" });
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
