import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { CHAT_CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import { markConnectPending } from "@/chat/connect-pending";
import { linkAcrossOrigins } from "@/lib/auth-client";
import { desktop } from "@/lib/desktop";

export const connectChatInBrowser = async (providerId: ChatProviderId) => {
  await linkAcrossOrigins(providerId, {
    callbackPath: "/chat",
    errorPath: CHAT_CONNECT_RESULT_PATH,
  });
  if (desktop !== null) {
    markConnectPending(providerId);
  }
};

export const connectChat = async (providerId: ChatProviderId) => {
  // On desktop, Slack connects through one in-app window that does the OAuth
  // link and captures the web session in a single sign-in.
  if (desktop !== null && providerId === "slack") {
    markConnectPending(providerId);
    await desktop.invoke("connectSlackSession", null);
    return;
  }
  await connectChatInBrowser(providerId);
};
