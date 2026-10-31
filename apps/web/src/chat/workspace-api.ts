import type { HistoryDays, ImportMode } from "@avazal/schema/chat";
import { ChatDisconnected } from "@avazal/schema/chat-api";
import type {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
} from "@avazal/schema/chat-ids";
import { ImportSettings } from "@avazal/schema/chat-import-settings";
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

const decodeImportSettings = Schema.decodeUnknownSync(ImportSettings);

export const fetchImportSettings = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  decodeImportSettings(
    await (
      await request(`/v1/chat/workspaces/${workspaceId}/import`, { signal })
    ).json()
  );

export const setImportMode = async (
  workspaceId: ChatWorkspaceId,
  mode: ImportMode
) => {
  await request(
    `/v1/chat/workspaces/${workspaceId}/import`,
    jsonBody("PUT", { mode })
  );
};

export const setChannelImport = async (
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  enabled: boolean
) => {
  await request(
    `/v1/chat/workspaces/${workspaceId}/import/${conversationId}`,
    jsonBody("PUT", { enabled })
  );
};
