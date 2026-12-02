import { useQuery } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { agentChoicesQuery } from "@/tasks/api/tasks-queries";

export function useAgentChoices() {
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  const { conversation, source } = useTasks("conversation", "source");
  return useQuery(
    agentChoicesQuery(backend, {
      workspaceId,
      conversationId: conversation.id,
      fileId: source.ref.fileId,
    })
  );
}
