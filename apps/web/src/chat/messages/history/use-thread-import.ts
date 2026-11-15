import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { skipToken, useQuery } from "@tanstack/react-query";
import type { SlackImporter } from "@/chat/connect/slack-importer";
import { chatKeys } from "@/chat/data/chat-keys";

export function useThreadImport(
  importer: SlackImporter | null,
  conversationId: ExternalId | null,
  page: ThreadPage | undefined,
  refetch: () => unknown
) {
  const rootId = page?.missingReplies ? page.root.id : null;
  const thread = useQuery({
    queryKey: chatKeys.threadImport(conversationId, rootId),
    queryFn:
      conversationId === null || rootId === null
        ? skipToken
        : async () => {
            await importer?.thread(conversationId, rootId);
            refetch();
            return true;
          },
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  return importer !== null && thread.isFetching;
}
