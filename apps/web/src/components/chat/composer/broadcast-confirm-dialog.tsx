import type { Conversation } from "@avazal/schema/chat/chat";
import { useQueryClient } from "@tanstack/react-query";
import type { ComposerSubmission } from "@/chat/composer/editor/use-composer-engine";
import {
  broadcastConfirmTitle,
  broadcastsOf,
  widestBroadcast,
} from "@/chat/composer/sending/send-checks";
import { conversationQuery } from "@/chat/data/chat-queries";
import { conversationTitle, isDirect } from "@/chat/directory/chat-directory";
import { ChannelConfirmDialog } from "@/components/chat/channels/channel-confirm-dialog";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function BroadcastConfirmDialog({
  conversation,
  onCancel,
  onConfirm,
  submission,
  thread,
}: {
  readonly conversation: Conversation;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
  readonly submission: ComposerSubmission;
  readonly thread: boolean;
}) {
  const { members } = useChatDirectory();
  const queryClient = useQueryClient();
  const range = widestBroadcast(broadcastsOf(submission.content)) ?? "channel";
  const memberCount =
    queryClient.getQueryData(
      conversationQuery(conversation.workspaceId, conversation.id).queryKey
    )?.memberCount ?? null;
  const title = conversationTitle(conversation, members);
  const place = isDirect(conversation) ? title : `#${title}`;
  return (
    <ChannelConfirmDialog
      confirmLabel="Send"
      description={
        thread
          ? "Broadcast mentions don’t notify everyone in a thread reply."
          : "Muted conversations and notification pauses still apply."
      }
      destructive={false}
      onClose={onCancel}
      onConfirm={() => {
        onConfirm();
        return Promise.resolve();
      }}
      title={broadcastConfirmTitle(range, memberCount, place, thread)}
    />
  );
}
