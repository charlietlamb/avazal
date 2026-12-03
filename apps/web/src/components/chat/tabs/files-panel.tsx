import type { Conversation } from "@avazal/schema/chat/chat";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { ProhibitIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surfaces/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { conversationFilesQuery } from "@/chat/surfaces/surfaces-queries";
import { FilesBrowser } from "@/components/chat/files/files-browser";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";

export function FilesPanel({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  const files = useQuery(
    conversationFilesQuery(backend, workspaceId, conversation.id)
  );
  if (files.isError && files.data === undefined) {
    return (
      <EmptyState variant="surface">
        <EmptyState.Art tone="missing">
          <ProhibitIcon weight="bold" />
        </EmptyState.Art>
        <EmptyState.Title>Files aren't available here</EmptyState.Title>
        {rejectionReason(files.error) === null ? null : (
          <EmptyState.Description>
            {rejectionReason(files.error)}
          </EmptyState.Description>
        )}
        <EmptyState.Actions>
          <SurfaceLinkOut to={conversation.id} />
        </EmptyState.Actions>
      </EmptyState>
    );
  }
  return <FilesBrowser key={conversation.id} page={files.data} />;
}
