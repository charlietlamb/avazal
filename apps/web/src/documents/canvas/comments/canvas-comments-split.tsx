import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { CanvasCommentsPane } from "@/documents/canvas/comments/canvas-comments-pane";

export function CanvasCommentsSplit({
  conversation,
  fileId,
}: {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
}) {
  const { workspaceId } = useChatDirectory();
  return workspaceId === null ? null : (
    <CanvasCommentsPane
      target={{
        conversation,
        key: { workspaceId, conversationId: conversation.id, fileId },
      }}
    />
  );
}
