import type { Conversation } from "@avazal/schema/chat/chat";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { useQueryClient } from "@tanstack/react-query";
import { useChannelActions } from "@/chat/channels/use-channel-actions";
import {
  absentAgents,
  absentNotice,
} from "@/chat/composer/mentions/absent-mentions";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import {
  conversationMembersQuery,
  peopleDirectoryQuery,
} from "@/chat/directory/directory-queries";
import {
  showChatFailure,
  showChatNotice,
  showChatOffer,
} from "@/components/chat/feedback/chat-toasts";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const IGNORE = () => undefined;

export function useAbsentAgents(conversation: Conversation) {
  const queryClient = useQueryClient();
  const backend = useDirectoryBackend();
  const { members, workspaceId } = useChatDirectory();
  const { invite } = useChannelActions(conversation.workspaceId);
  const id = `absent-agents-${conversation.id}`;

  const offer = (
    content: RichText,
    listed: Parameters<typeof absentAgents>[2]
  ) => {
    const people = queryClient.getQueryData(
      peopleDirectoryQuery(backend, workspaceId).queryKey
    );
    const directory = new Map([
      ...members,
      ...(people ?? []).map((member) => [member.externalId, member] as const),
    ]);
    const absent = absentAgents(content, conversation, listed, directory);
    if (absent.length === 0) {
      return;
    }
    const notice = absentNotice(absent, conversation.name ?? "channel");
    showChatOffer(id, notice.title, notice.detail, {
      label: "Add them",
      act: () =>
        invite({
          conversationId: conversation.id,
          memberIds: absent.map((member) => member.externalId),
        }).then(
          () => showChatNotice(id, notice.added, notice.again),
          (error: unknown) =>
            showChatFailure(
              id,
              `Couldn't add them to #${conversation.name ?? "channel"}`,
              error instanceof Error ? error.message : ""
            )
        ),
    });
  };

  return (content: RichText) => {
    queryClient
      .ensureQueryData(
        conversationMembersQuery(
          backend,
          conversation.workspaceId,
          conversation.id
        )
      )
      .then((page) => offer(content, page.members), IGNORE);
  };
}
