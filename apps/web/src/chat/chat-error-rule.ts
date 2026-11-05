import { isWorkspaceScopedKey } from "@/chat/chat-keys";
import { workspacesQuery } from "@/chat/chat-queries";
import { unconfirmedWrite } from "@/chat/composer/send-failure";
import type { QueryErrorRule } from "@/lib/make-query-client";

export const chatErrorRule: QueryErrorRule = {
  notFound: (queryKey, client) => {
    if (!isWorkspaceScopedKey(queryKey)) {
      return false;
    }
    client
      .invalidateQueries({ queryKey: workspacesQuery.queryKey })
      .catch(() => undefined);
    return true;
  },
  unconfirmed: unconfirmedWrite,
};
