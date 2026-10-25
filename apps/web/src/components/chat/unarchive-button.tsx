import type { Conversation } from "@avazal/schema/chat";
import { useMutation } from "@tanstack/react-query";
import { showChatNotice } from "@/chat/chat-toasts";
import { failureReason } from "@/chat/composer/send-failure";
import { useChannelActions } from "@/chat/use-channel-actions";
import { useServiceName } from "@/components/chat/status/use-my-profile";

export function UnarchiveButton({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const { act } = useChannelActions(conversation.workspaceId);
  const service = useServiceName();
  const unarchive = useMutation({
    mutationFn: () =>
      act({ conversationId: conversation.id, action: "unarchive" }),
    onError: (error) =>
      showChatNotice(
        `chat-unarchive:${conversation.id}`,
        "Couldn't unarchive",
        failureReason(error, service)
      ),
  });
  return (
    <button
      className="flex h-7.5 shrink-0 items-center rounded-control px-3 font-medium text-ink text-label leading-4 shadow-line outline-none transition-colors hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50"
      disabled={unarchive.isPending}
      onClick={() => unarchive.mutate()}
      type="button"
    >
      Unarchive
    </button>
  );
}
