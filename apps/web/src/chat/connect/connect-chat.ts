import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { CHAT_CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import { markConnectPending } from "@/chat/connect/connect-pending";
import { linkAcrossOrigins } from "@/lib/auth/auth-linking";
import { desktop } from "@/lib/desktop/desktop";

const connecting = new Map<ChatProviderId, Promise<void>>();

const startConnect = async (
  providerId: ChatProviderId,
  callbackPath: string
) => {
  await linkAcrossOrigins(providerId, {
    callbackPath,
    errorPath: CHAT_CONNECT_RESULT_PATH,
  });
  if (desktop !== null) {
    markConnectPending(providerId);
  }
};

export const connectChat = (
  providerId: ChatProviderId,
  callbackPath: string = CHAT_CONNECT_RESULT_PATH
) => {
  const pending = connecting.get(providerId);
  if (pending !== undefined) {
    return pending;
  }
  const started = startConnect(providerId, callbackPath).finally(() => {
    connecting.delete(providerId);
  });
  connecting.set(providerId, started);
  return started;
};
