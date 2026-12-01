import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { canvasDocumentQuery } from "@/documents/canvas/canvas-document-query";
import { CanvasLoading } from "@/documents/canvas/canvas-loading";
import { CanvasUnavailable } from "@/documents/canvas/canvas-unavailable";
import { useCanvasComments } from "@/documents/canvas/comments/use-canvas-comments";
import { ConnectedCanvasDocument } from "@/documents/canvas/connected-canvas-document";

export function SlackCanvasDocument({
  conversation,
  fileId,
  workspaceId,
  fallback,
}: {
  readonly conversation: Conversation;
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
      conversation.id,
      fileId
    )
  );
  const comments = useCanvasComments({
    conversation,
    key: { workspaceId, conversationId: conversation.id, fileId },
  });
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
          comments={comments}
          initial={document.data}
          key={document.data.node.id}
          viewableId={`canvas_${fileId}`}
        />
      </div>
    </>
  );
}
