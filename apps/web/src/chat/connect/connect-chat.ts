import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { CHAT_CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import { markConnectPending } from "@/chat/connect/connect-pending";
import { linkAcrossOrigins } from "@/lib/auth/auth-linking";
import { desktop } from "@/lib/desktop/desktop";

export const connectChat = async (
  providerId: ChatProviderId,
  callbackPath: string = CHAT_CONNECT_RESULT_PATH
) => {
  await linkAcrossOrigins(providerId, {
    callbackPath,
    errorPath: CHAT_CONNECT_RESULT_PATH,
  });
  if (desktop !== null) {
    markConnectPending(providerId);
  }
};
