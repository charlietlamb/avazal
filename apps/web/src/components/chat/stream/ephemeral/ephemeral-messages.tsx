import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { useEphemerals } from "@/chat/commands/slack-ephemerals";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { EphemeralMessage } from "@/components/chat/stream/ephemeral/ephemeral-message";

export function EphemeralMessages({
  conversation,
  threadRootId,
}: {
  readonly conversation: Conversation;
  readonly threadRootId: ExternalId | null;
}) {
  const { workspaceId } = useChatDirectory();
  const ephemerals = useEphemerals({
    workspaceId: workspaceId ?? "",
    conversationId: conversation.externalId,
    threadRootId,
  });
  return ephemerals.map((ephemeral) => (
    <EphemeralMessage
      conversationId={conversation.id}
      ephemeral={ephemeral}
      key={ephemeral.message.id}
    />
  ));
}
