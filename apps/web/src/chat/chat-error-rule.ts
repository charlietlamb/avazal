import { unconfirmedWrite } from "@/chat/composer/sending/send-failure";
import { isWorkspaceScopedKey } from "@/chat/data/chat-keys";
import { workspacesQuery } from "@/chat/data/chat-queries";
import type { QueryErrorRule } from "@/lib/network/make-query-client";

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
