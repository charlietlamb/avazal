import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useChatDirectory } from "@/components/chat/chat-context";
import { canvasDocumentQuery } from "@/documents/canvas-document-query";
import { preloadRichEditor } from "@/documents/editor-preload";
import { whenIdle } from "@/lib/when-idle";

export const useCanvasWarmup = (
  conversationId: ConversationId,
  warmNow: ExternalId | null
) => {
  const queryClient = useQueryClient();
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const enabled = capabilities?.canvases === true && workspaceId !== null;
  const warm = useCallback(
    (fileId: ExternalId) => {
      if (!enabled || workspaceId === null) {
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
    },
    [backend, conversationId, enabled, queryClient, workspaceId]
  );
  useEffect(() => {
    if (warmNow === null) {
      return;
    }
    return whenIdle(() => warm(warmNow));
  }, [warmNow, warm]);
  return warm;
};
