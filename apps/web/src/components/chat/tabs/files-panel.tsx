import type { Conversation } from "@avazal/schema/chat";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { conversationFilesQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FilesBrowser } from "@/components/chat/files/files-browser";
import { SurfaceOff } from "@/components/chat/surfaces/surface-off";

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
      <SurfaceOff
        link={null}
        reason={rejectionReason(files.error) ?? "Try again in a moment."}
        title="Files aren't available here"
        to={conversation.id}
      />
    );
  }
  return (
    <FilesBrowser
      filter="all"
      layout="list"
      page={files.data}
      toolbar={<div className="h-3 shrink-0" />}
    />
  );
}
