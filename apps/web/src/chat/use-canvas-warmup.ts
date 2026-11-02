import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useChatDirectory } from "@/components/chat/chat-context";
import { canvasDocumentQuery } from "@/documents/canvas-document-query";
import { preloadRichEditor } from "@/documents/editor-preload";

export const useCanvasWarmup = (conversationId: ConversationId) => {
  const queryClient = useQueryClient();
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  return (fileId: ExternalId) => {
    if (capabilities?.canvases !== true || workspaceId === null) {
      return;
    }
    preloadRichEditor();
    queryClient
      .prefetchQuery(
        canvasDocumentQuery(
          queryClient,
          backend,
          workspaceId,
          conversationId,
          fileId
        )
      )
      .catch(() => undefined);
  };
};
