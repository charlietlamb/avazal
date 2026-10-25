import type { ChatAccountId } from "@avazal/schema/chat-ids";
import { request } from "@/mail/mail-api";

export const disconnectChatAccount = async (accountId: ChatAccountId) => {
  await request(`/v1/chat/accounts/${accountId}`, { method: "DELETE" });
};
