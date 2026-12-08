import { unconfirmedWrite } from "@/chat/composer/sending/send-failure";
import { chatKeys, isWorkspaceScopedKey } from "@/chat/data/chat-keys";
import type { QueryErrorRule } from "@/lib/network/make-query-client";

export const chatErrorRule: QueryErrorRule = {
  notFound: (queryKey, client) => {
    if (!isWorkspaceScopedKey(queryKey)) {
      return false;
    }
    client
      .invalidateQueries({ queryKey: chatKeys.workspaces })
      .catch(() => undefined);
    return true;
  },
  unconfirmed: unconfirmedWrite,
};
