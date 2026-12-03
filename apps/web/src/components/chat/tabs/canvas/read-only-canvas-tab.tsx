import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surfaces/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { canvasQuery } from "@/chat/surfaces/surfaces-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { CanvasBody } from "@/components/chat/tabs/canvas/canvas-body";
import { PLACEHOLDER_CANVAS } from "@/components/chat/tabs/canvas/canvas-placeholder";

export function ReadOnlyCanvasTab({
  conversation,
  fileId,
}: {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
}) {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const enabled = capabilities?.canvases === true;
  const canvas = useQuery({
    ...canvasQuery(backend, workspaceId, conversation.id, fileId),
    enabled,
  });
  if (!enabled || canvas.isError) {
    return (
      <EmptyState variant="surface">
        <EmptyState.Icon>
          <FileOutlineIcon />
        </EmptyState.Icon>
        <EmptyState.Title>This canvas isn't available here</EmptyState.Title>
        {rejectionReason(canvas.error) === null ? null : (
          <EmptyState.Description>
            {rejectionReason(canvas.error)}
          </EmptyState.Description>
        )}
        <EmptyState.Actions>
          <SurfaceLinkOut to={conversation.id} />
        </EmptyState.Actions>
      </EmptyState>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-10 [scrollbar-gutter:stable]">
      <SkeletonScope loading={canvas.data === undefined}>
        <CanvasBody canvas={canvas.data ?? PLACEHOLDER_CANVAS} />
      </SkeletonScope>
    </div>
  );
}
