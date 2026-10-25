import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import { authClient, unwrap } from "@/lib/auth-client";

export const connectChat = (providerId: ChatProviderId) =>
  unwrap(
    authClient.oauth2.link({
      providerId,
      callbackURL: "/chat",
      errorCallbackURL: CONNECT_RESULT_PATH,
    })
  );
