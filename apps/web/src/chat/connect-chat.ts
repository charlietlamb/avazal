import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import { linkProvider } from "@/lib/auth-client";

export const connectChat = (providerId: ChatProviderId) =>
  linkProvider(providerId, {
    callbackPath: "/chat",
    errorPath: CONNECT_RESULT_PATH,
  });
