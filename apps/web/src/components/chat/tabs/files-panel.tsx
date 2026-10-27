import type { Conversation } from "@avazal/schema/chat";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { conversationFilesQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FilesBrowser } from "@/components/chat/files/files-browser";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { SurfaceState } from "@/components/chat/surfaces/surface-state";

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
      <SurfaceState
        action={<SurfaceLinkOut to={conversation.id} />}
        description={rejectionReason(files.error) ?? "Try again in a moment."}
        icon={<FileOutlineIcon />}
        title="Files aren't available here"
      />
    );
  }
  return <FilesBrowser key={conversation.id} page={files.data} />;
}
