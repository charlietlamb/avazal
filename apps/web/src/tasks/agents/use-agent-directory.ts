import { useQuery } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { agentDirectoryQuery } from "@/tasks/agents/agent-directory";

export const useAgentDirectory = () =>
  useQuery(agentDirectoryQuery(useSurfacesBackend()));
