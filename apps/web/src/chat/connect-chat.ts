import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { CHAT_CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import { markConnectPending } from "@/chat/connect-pending";
import { linkAcrossOrigins } from "@/lib/auth-linking";
import { desktop } from "@/lib/desktop";

export const connectChat = async (providerId: ChatProviderId) => {
  await linkAcrossOrigins(providerId, {
    callbackPath: "/chat",
    errorPath: CHAT_CONNECT_RESULT_PATH,
  });
  if (desktop !== null) {
    markConnectPending(providerId);
  }
};
