import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ConnectedCanvasDocument } from "@/documents/connected-canvas-document";
import {
  connectSlackCanvas,
  refreshDocument,
} from "@/documents/document-sync-api";
import { documentQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function SlackCanvasDocument({
  conversationId,
  fileId,
  workspaceId,
  fallback,
}: {
  readonly conversationId: ConversationId;
  readonly fileId: ExternalId;
  readonly workspaceId: ChatWorkspaceId;
  readonly fallback: ReactNode;
}) {
  const queryClient = useQueryClient();
  const document = useQuery({
    queryKey: ["chat", workspaceId, "canvas-document", conversationId, fileId],
    queryFn: async ({ signal }) => {
      const connected = await connectSlackCanvas(
        conversationId,
        fileId,
        signal
      );
      const current = await refreshDocument(connected.node.id, signal);
      queryClient.setQueryData(
        documentQuery(current.node.id).queryKey,
        current
      );
      return current;
    },
    refetchInterval: 15_000,
    retry: false,
    meta: INLINE_ERRORS,
  });
  if (document.isError) {
    return fallback;
  }
  if (document.data === undefined) {
    return (
      <p className="p-10 text-ink-muted" role="status">
        Opening canvas…
      </p>
    );
  }
  return (
    <ConnectedCanvasDocument
      initial={document.data}
      key={document.data.node.id}
    />
  );
}
