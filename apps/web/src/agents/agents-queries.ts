import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { queryOptions } from "@tanstack/react-query";
import { fetchCredentials, fetchRun, fetchRuns } from "@/agents/agents-api";
import { detailOf } from "@/agents/run-detail";
import { INLINE_ERRORS } from "@/errors/error-policy";

const ALL = ["agent-runs"] as const;
const RUNS_REFRESH = 15_000;

export const runKeys = {
  all: ALL,
  list: () => [...ALL, "list"] as const,
  detail: (id: AgentRunId) => [...ALL, id] as const,
  credentials: () => ["agent-credentials"] as const,
  images: (fileIds: readonly string[]) => ["run-images", ...fileIds] as const,
};

export const runsQuery = () =>
  queryOptions({
    queryKey: runKeys.list(),
    queryFn: ({ signal }) => fetchRuns(signal),
    refetchInterval: RUNS_REFRESH,
    meta: INLINE_ERRORS,
  });

export const runQuery = (id: AgentRunId) =>
  queryOptions({
    queryKey: runKeys.detail(id),
    queryFn: async ({ signal }) => detailOf(await fetchRun(id, signal)),
    meta: INLINE_ERRORS,
  });

export const credentialsQuery = () =>
  queryOptions({
    queryKey: runKeys.credentials(),
    queryFn: ({ signal }) => fetchCredentials(signal),
    meta: INLINE_ERRORS,
  });
