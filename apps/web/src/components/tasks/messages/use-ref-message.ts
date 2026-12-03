import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { useQuery } from "@tanstack/react-query";
import { membersById, speakerOf } from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { messageSearchRefQuery } from "@/components/tasks/messages/message-search-ref-query";

export function useRefMessage(refValue: TaskRef) {
  const { workspaceId, me, members } = useChatDirectory();
  const query = useQuery(messageSearchRefQuery(workspaceId, refValue.url, me));
  const message = query.data?.message ?? null;
  const speaker =
    message === null
      ? null
      : speakerOf(
          message.author ??
            (message.authorId === null
              ? { _tag: "Unknown" }
              : { _tag: "Member", memberId: message.authorId }),
          new Map([...members, ...membersById(query.data?.members ?? [])])
        );
  return {
    error: query.isError,
    loading: query.fetchStatus !== "idle" || query.isPending,
    message,
    retry: () => query.refetch(),
    speaker,
  };
}
