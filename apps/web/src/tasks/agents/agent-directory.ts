import { queryOptions } from "@tanstack/react-query";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { POLL, polled } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { fetchListAgentChoices } from "@/tasks/api/agent-api";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";

const DIRECTORY_FRESH_MS = 30_000;

export const agentDirectoryKey = ["agent-directory"] as const;

export const agentDirectoryQuery = (
  backend: Pick<SurfacesBackend, "fetchAgentChoices">
) =>
  queryOptions({
    queryKey: agentDirectoryKey,
    queryFn: ({ signal }) => backend.fetchAgentChoices(signal),
    ...polled(DIRECTORY_FRESH_MS),
    refetchInterval: POLL.background,
    retry: false,
    meta: INLINE_ERRORS,
  });

export const listAgentChoicesQuery = ({
  workspaceId,
  conversationId,
  fileId,
}: TaskSourceKey) =>
  queryOptions({
    queryKey: [
      ...agentDirectoryKey,
      workspaceId,
      conversationId,
      fileId,
    ] as const,
    queryFn: ({ signal }) =>
      fetchListAgentChoices(conversationId, fileId, signal),
    staleTime: DIRECTORY_FRESH_MS,
    gcTime: POLL.rare,
    refetchInterval: POLL.background,
    retry: false,
    meta: INLINE_ERRORS,
  });
