import { useQuery } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useTasksSelect } from "@/components/tasks/tasks-context";
import {
  agentDirectoryQuery,
  listAgentChoicesQuery,
} from "@/tasks/agents/agent-directory";

export function useAgentDirectory() {
  const backend = useSurfacesBackend();
  const workspaceId = useTasksSelect(
    ({ conversation }) => conversation.workspaceId
  );
  const conversationId = useTasksSelect(({ conversation }) => conversation.id);
  const fileId = useTasksSelect(({ source }) => source.ref.fileId);
  const directory = useQuery(agentDirectoryQuery(backend));
  const useList = directory.isSuccess && directory.data === null;
  const list = useQuery({
    ...listAgentChoicesQuery({ workspaceId, conversationId, fileId }),
    enabled: useList,
    subscribed: useList,
  });
  return useList ? list : directory;
}
