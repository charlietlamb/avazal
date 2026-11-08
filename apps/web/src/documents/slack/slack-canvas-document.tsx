import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { canvasDocumentQuery } from "@/documents/canvas/canvas-document-query";
import { CanvasLoading } from "@/documents/canvas/canvas-loading";
import { CanvasUnavailable } from "@/documents/canvas/canvas-unavailable";
import { ConnectedCanvasDocument } from "@/documents/canvas/connected-canvas-document";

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
  const document = useQuery(
    canvasDocumentQuery(
      queryClient,
      backend,
      workspaceId,
      conversationId,
      fileId
    )
  );
  if (document.isError && document.data === undefined) {
    return fallback;
  }
  if (document.data === undefined) {
    return <CanvasLoading />;
  }
  return (
    <>
      {document.isError ? (
        <CanvasUnavailable
          error={document.error}
          name={document.data.node.name}
          onRetry={() => document.refetch()}
          retrying={document.isFetching}
          url={document.data.source?.url ?? null}
        />
      ) : null}
      <div className="contents" hidden={document.isError}>
        <ConnectedCanvasDocument
          available={!document.isError}
          initial={document.data}
          key={document.data.node.id}
        />
      </div>
    </>
  );
}
