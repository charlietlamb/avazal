import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { ConnectedCanvasDocument } from "@/documents/connected-canvas-document";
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
  const backend = useSurfacesBackend();
  const document = useQuery({
    queryKey: ["chat", workspaceId, "canvas-document", conversationId, fileId],
    queryFn: async ({ signal }) => {
      const current = await backend.connectCanvas(
        conversationId,
        fileId,
        signal
      );
      queryClient.setQueryData(
        documentQuery(current.node.id).queryKey,
        current
      );
      return current;
    },
    staleTime: 15_000,
    retry: false,
    meta: INLINE_ERRORS,
  });
  if (document.isError && document.data === undefined) {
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
    <>
      {document.isError ? (
        <p className="p-10 text-ink-muted" role="alert">
          This canvas isn't available. Your unsaved edits are retained while
          access is checked.
        </p>
      ) : null}
      <div className="contents" hidden={document.isError}>
        <ConnectedCanvasDocument
          initial={document.data}
          key={document.data.node.id}
        />
      </div>
    </>
  );
}
