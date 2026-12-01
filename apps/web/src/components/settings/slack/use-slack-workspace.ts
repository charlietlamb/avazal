import { useQuery } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/data/chat-queries";

export const useSlackWorkspace = () =>
  useQuery(workspacesQuery).data?.find(
    (connection) => connection.workspace.provider === "slack"
  )?.workspace ?? null;
