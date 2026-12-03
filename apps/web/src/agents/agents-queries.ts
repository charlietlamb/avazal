import type {
  AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import {
  type QueryClient,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import {
  fetchCaptains,
  fetchCredentials,
  fetchDevices,
  fetchRun,
  fetchRuns,
} from "@/agents/agents-api";
import { detailOf, shareRunDetail } from "@/agents/run-detail";
import { POLL } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";

const ALL = ["agent-runs"] as const;
const CAPTAINS_FRESH = 30_000;
const CREDENTIALS_FRESH = 60_000;

export const runKeys = {
  all: ALL,
  list: () => [...ALL, "list"] as const,
  detail: (id: AgentRunId) => [...ALL, id] as const,
  credentials: () => ["agent-credentials"] as const,
  devices: () => ["agent-devices"] as const,
  captains: (scope: CaptainScope | null) =>
    [
      "agent-captains",
      scope?.connectionId ?? null,
      scope?.targetId ?? null,
    ] as const,
  images: (fileIds: readonly string[]) => ["run-images", ...fileIds] as const,
};

export const seedRun = (client: QueryClient, run: RunView) =>
  client.setQueryData<readonly RunView[]>(runKeys.list(), (runs = []) => [
    run,
    ...runs.filter(({ id }) => id !== run.id),
  ]);

export const runsQuery = () =>
  queryOptions({
    queryKey: runKeys.list(),
    queryFn: ({ signal }) => fetchRuns(signal),
    refetchInterval: POLL.slow,
    staleTime: POLL.slow,
    meta: INLINE_ERRORS,
  });

export const runQuery = (id: AgentRunId) =>
  queryOptions({
    queryKey: runKeys.detail(id),
    queryFn: async ({ signal }) => detailOf(await fetchRun(id, signal)),
    structuralSharing: shareRunDetail,
    meta: INLINE_ERRORS,
  });

export const credentialsQuery = () =>
  queryOptions({
    queryKey: runKeys.credentials(),
    queryFn: ({ signal }) => fetchCredentials(signal),
    staleTime: CREDENTIALS_FRESH,
    meta: INLINE_ERRORS,
  });

export const devicesQuery = () =>
  queryOptions({
    queryKey: runKeys.devices(),
    queryFn: ({ signal }) => fetchDevices(signal),
    refetchInterval: POLL.idle,
    staleTime: POLL.idle,
    meta: INLINE_ERRORS,
  });

export interface CaptainScope {
  readonly connectionId: AgentConnectionId;
  readonly targetId: string;
}

export const captainsQuery = (scope: CaptainScope | null) =>
  queryOptions({
    queryKey: runKeys.captains(scope),
    queryFn:
      scope === null
        ? skipToken
        : ({ signal }) =>
            fetchCaptains(scope.connectionId, scope.targetId, signal),
    staleTime: CAPTAINS_FRESH,
    meta: INLINE_ERRORS,
  });
