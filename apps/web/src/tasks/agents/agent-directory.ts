import { queryOptions } from "@tanstack/react-query";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { POLL, polled } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";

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
