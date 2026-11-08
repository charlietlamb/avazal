import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ReadOnlyCanvasTab } from "@/components/chat/tabs/canvas/read-only-canvas-tab";
import { SlackCanvasDocument } from "@/documents/slack/slack-canvas-document";

export function CanvasTab(props: {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
}) {
  const { capabilities, workspaceId } = useChatDirectory();
  const fallback = <ReadOnlyCanvasTab {...props} />;
  if (capabilities?.canvases !== true || workspaceId === null) {
    return fallback;
  }
  return (
    <SlackCanvasDocument
      conversationId={props.conversation.id}
      fallback={fallback}
      fileId={props.fileId}
      workspaceId={workspaceId}
    />
  );
}
