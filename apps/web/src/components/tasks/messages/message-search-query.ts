import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { infiniteQueryOptions } from "@tanstack/react-query";
import { searchChat } from "@/chat/api/directory-api";
import { chatKeys } from "@/chat/data/chat-keys";
import { ChatWorkspaceRequired } from "@/chat/workspace/chat-workspace-required";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const messageSearchQuery = (
  workspaceId: ChatWorkspaceId | null,
  q: string,
  memberId: ExternalId | null
) =>
  infiniteQueryOptions({
    queryKey: [
      ...chatKeys.search(workspaceId, "todo-message-picker", q),
      memberId,
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => {
      if (workspaceId === null) {
        throw new ChatWorkspaceRequired("SearchMessages");
      }
      const input = {
        workspaceId,
        q,
        type: "messages" as const,
        limit: 20,
        provider: "always" as const,
        page: pageParam,
      };
      return searchChat(input, signal);
    },
    getNextPageParam: (page, pages) =>
      page.more && pages.length < 5 ? pages.length + 1 : undefined,
    staleTime: 30_000,
    retry: false,
    meta: INLINE_ERRORS,
  });
