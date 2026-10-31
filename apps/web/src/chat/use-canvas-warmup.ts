import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useChatDirectory } from "@/components/chat/chat-context";
import { canvasDocumentQuery } from "@/documents/canvas-document-query";
import { preloadRichEditor } from "@/documents/editor-preload";

const DWELL_MS = 1500;

const whenIdle = (run: () => void) => {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(run, { timeout: 2000 });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(run, 0);
  return () => window.clearTimeout(timer);
};

export const useCanvasWarmup = (
  conversationId: ConversationId,
  dwellOn: ExternalId | null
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
    if (dwellOn === null) {
      return;
    }
    let cancelIdle: () => void = () => undefined;
    const timer = window.setTimeout(() => {
      cancelIdle = whenIdle(() => warm(dwellOn));
    }, DWELL_MS);
    return () => {
      window.clearTimeout(timer);
      cancelIdle();
    };
  }, [dwellOn, warm]);
  return warm;
};
