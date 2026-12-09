import { isLive } from "@avazal/schema/agents/runs/describe";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { markUndone, type RunView } from "@avazal/schema/agents/runs/run";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import type {
  DescribeInput,
  DescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import type {
  PastMatch,
  PastMatchesQuery,
} from "@avazal/schema/ambient/triggers/past-match";
import { pickOf } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { toast } from "@avazal/ui/components/toast/show-toast";
import {
  keepPreviousData,
  type QueryClient,
  type QueryKey,
  queryOptions,
  skipToken,
  type UseMutationResult,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Data, Schema } from "effect";
import { optimisticMutation } from "@/data/mutate";
import { POLL, pollWhile } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { apiErrorBody } from "@/lib/network/api";
import { upsertById } from "@/lib/replace-by-id";
import { draftFrom } from "@/triggers/trigger-draft";
import type { Trigger, TriggerDraft } from "@/triggers/trigger-model";
import {
  type TriggersBackend,
  useTriggersBackend,
} from "@/triggers/triggers-backend";

const keysOf = ({ key }: TriggersBackend) => ({
  triggers: ["triggers", key] as const,
  runs: ["trigger-runs", key] as const,
  skips: ["trigger-skips", key] as const,
});

export const triggersQuery = (backend: TriggersBackend) =>
  queryOptions({
    queryKey: keysOf(backend).triggers,
    queryFn: ({ signal }) => backend.api.list(signal),
    meta: INLINE_ERRORS,
  });

const anyLive = (runs: readonly RunView[]) =>
  runs.some((run) => isLive(run.state));

export const triggerRunsQuery = (backend: TriggersBackend) =>
  queryOptions({
    queryKey: keysOf(backend).runs,
    queryFn: ({ signal }) => backend.api.runs(signal),
    refetchInterval: pollWhile(anyLive, POLL.steady),
    meta: INLINE_ERRORS,
  });

const triggerSkipsQuery = (backend: TriggersBackend) =>
  queryOptions({
    queryKey: keysOf(backend).skips,
    queryFn: ({ signal }) => backend.api.skips(signal),
    meta: INLINE_ERRORS,
  });

export const prefetchTriggers = (
  queryClient: QueryClient,
  backend: TriggersBackend
) =>
  Promise.all([
    queryClient.ensureQueryData(triggersQuery(backend)),
    queryClient.ensureQueryData(triggerRunsQuery(backend)),
    queryClient.ensureQueryData(triggerSkipsQuery(backend)),
  ]);

const matchLevelsQuery = (backend: TriggersBackend, query: PastMatchesQuery) =>
  queryOptions({
    queryKey: ["trigger-match-levels", backend.key, query],
    queryFn: ({ signal }) => backend.api.matchLevels(query, signal),
    placeholderData: keepPreviousData,
    meta: INLINE_ERRORS,
  });

const pastMatchesQuery = (backend: TriggersBackend, query: PastMatchesQuery) =>
  queryOptions({
    queryKey: ["trigger-matches", backend.key, query],
    queryFn: ({ signal }) => backend.api.pastMatches(query, signal),
    placeholderData: keepPreviousData,
    meta: INLINE_ERRORS,
  });

const describeQuery = (backend: TriggersBackend, input: DescribeInput | null) =>
  queryOptions({
    queryKey: ["trigger-describe", backend.key, input],
    queryFn: input === null ? skipToken : () => backend.api.describe(input),
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    meta: INLINE_ERRORS,
  });

const invalidate = (queryClient: QueryClient, keys: readonly QueryKey[]) =>
  Promise.all(
    keys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
  );

function useStartRun<Input>(
  start: (api: TriggersBackend["api"]) => (input: Input) => Promise<unknown>
) {
  const backend = useTriggersBackend();
  const queryClient = useQueryClient();
  const keys = keysOf(backend);
  return useMutation({
    mutationFn: start(backend.api),
    meta: INLINE_ERRORS,
    onSettled: () => invalidate(queryClient, [keys.runs, keys.triggers]),
  });
}

export const useRunNow = () => useStartRun((api) => api.runNow);

export const useRetryRun = () => useStartRun((api) => api.retry);

export function useUndoChange() {
  const backend = useTriggersBackend();
  const queryClient = useQueryClient();
  const { runs } = keysOf(backend);
  return useMutation(
    optimisticMutation<string>(queryClient, {
      meta: INLINE_ERRORS,
      run: backend.api.undo,
      scope: () => [runs],
      patch: (receiptId) =>
        queryClient.setQueryData<readonly RunView[]>(runs, (list) =>
          list?.map((run) => markUndone(run, (id) => id === receiptId))
        ),
    })
  );
}

const sameMessage = (a: MessageRef, b: MessageRef) =>
  a.source === b.source &&
  a.conversationId === b.conversationId &&
  a.id === b.id;

export function useNotAMatch(triggerId: TriggerId, query: PastMatchesQuery) {
  const backend = useTriggersBackend();
  const queryClient = useQueryClient();
  const { queryKey } = pastMatchesQuery(backend, query);
  const miss = useMutation(
    optimisticMutation<MessageRef>(queryClient, {
      run: (message) => backend.api.notAMatch(triggerId, message),
      scope: () => [queryKey],
      patch: (message) =>
        queryClient.setQueryData<readonly PastMatch[]>(queryKey, (list) =>
          list?.filter((match) => !sameMessage(match.message, message))
        ),
    })
  );
  return miss.mutate;
}

type Triggers = readonly Trigger[];

export const putSavedTrigger = (
  queryClient: QueryClient,
  backend: TriggersBackend,
  saved: Trigger
) =>
  queryClient.setQueryData<Triggers>(keysOf(backend).triggers, (list) =>
    list === undefined ? undefined : upsertById(list, saved)
  );

function useTriggerCache() {
  const backend = useTriggersBackend();
  const queryClient = useQueryClient();
  const keys = keysOf(backend);
  return {
    api: backend.api,
    keys,
    queryClient,
    backend,
    patch: (id: TriggerId, change: (trigger: Trigger) => Trigger | null) =>
      queryClient.setQueryData<Triggers>(keys.triggers, (list) =>
        list?.flatMap((trigger) => {
          if (trigger.id !== id) {
            return [trigger];
          }
          const next = change(trigger);
          return next === null ? [] : [next];
        })
      ),
    put: (saved: Trigger) => putSavedTrigger(queryClient, backend, saved),
    refresh: () => queryClient.invalidateQueries({ queryKey: keys.triggers }),
  };
}

const refusal = apiErrorBody(Schema.Struct({ message: Schema.String }));

export const saveFailure = ({
  error,
  isError,
}: Pick<UseMutationResult, "error" | "isError">) =>
  isError ? (refusal(error)?.message ?? "Couldn't save. Try again.") : null;

const saveDraft = (
  api: TriggersBackend["api"],
  id: TriggerId | null,
  draft: TriggerDraft
) => (id === null ? api.create(draft) : api.update(id, draft));

export function useSaveTrigger(id: TriggerId | null) {
  const cache = useTriggerCache();
  return useMutation({
    mutationFn: (draft: TriggerDraft) => saveDraft(cache.api, id, draft),
    meta: INLINE_ERRORS,
    onSuccess: cache.put,
  });
}

export interface PromptSave {
  readonly draftFor: (reply: DescribeReply | null) => TriggerDraft | null;
  readonly input: DescribeInput | null;
}

export function useSavePrompt(id: TriggerId | null) {
  const cache = useTriggerCache();
  return useMutation({
    mutationFn: async ({ draftFor, input }: PromptSave) => {
      const reply =
        input === null
          ? null
          : await cache.queryClient.fetchQuery(
              describeQuery(cache.backend, input)
            );
      const draft = draftFor(reply);
      return draft === null ? null : saveDraft(cache.api, id, draft);
    },
    meta: INLINE_ERRORS,
    onSuccess: (saved) => {
      if (saved !== null) {
        cache.put(saved);
      }
    },
  });
}

export function useToggleTrigger() {
  const cache = useTriggerCache();
  const toggle = useMutation(
    optimisticMutation<{ enabled: boolean; id: TriggerId }>(cache.queryClient, {
      meta: INLINE_ERRORS,
      run: ({ enabled, id }) => cache.api.toggle(id, enabled),
      scope: () => [cache.keys.triggers],
      patch: ({ enabled, id }) =>
        cache.patch(id, (trigger) => ({ ...trigger, enabled })),
    })
  );
  return (id: TriggerId, enabled: boolean) =>
    toggle.mutate(
      { enabled, id },
      cache.backend.key === "ledger"
        ? {
            onError: (error) =>
              toast.error({
                id: "trigger-toggle",
                title:
                  refusal(error)?.message ??
                  "Couldn’t change the trigger. Try again.",
              }),
          }
        : undefined
    );
}

class TriggerAgentNotConnected extends Data.TaggedError(
  "TriggerAgentNotConnected"
)<{
  readonly message: string;
}> {}

export function useSetSensitivity(trigger: Trigger) {
  const cache = useTriggerCache();
  return useMutation(
    optimisticMutation<TriggerSensitivity, Trigger>(cache.queryClient, {
      meta: INLINE_ERRORS,
      run: (sensitivity) => {
        const draft = draftFrom(trigger);
        return draft === null
          ? Promise.reject(
              new TriggerAgentNotConnected({
                message: "Reconnect the agent first.",
              })
            )
          : cache.api.update(trigger.id, { ...draft, sensitivity });
      },
      scope: () => [cache.keys.triggers],
      patch: (sensitivity) =>
        cache.patch(trigger.id, (current) => ({ ...current, sensitivity })),
      succeeded: cache.put,
    })
  );
}

export function useReconnectTrigger(trigger: Trigger) {
  const cache = useTriggerCache();
  return useMutation({
    mutationFn: (connectionId: AgentConnectionId) =>
      cache.api.reconnect(trigger.id, {
        connectionId,
        targetId: pickOf(trigger.agent)?.targetId ?? null,
      }),
    meta: INLINE_ERRORS,
    onSuccess: cache.put,
  });
}

export function useRemoveTrigger() {
  const cache = useTriggerCache();
  const remove = useMutation({
    mutationFn: cache.api.remove,
    meta: INLINE_ERRORS,
    onSuccess: (_, id) => {
      cache.patch(id, () => null);
      return invalidate(cache.queryClient, [cache.keys.runs, cache.keys.skips]);
    },
    onError: cache.refresh,
  });
  return (id: TriggerId) => remove.mutateAsync(id);
}

export function useTriggerQueries() {
  const backend = useTriggersBackend();
  return {
    describe: (input: DescribeInput | null) => describeQuery(backend, input),
    matchLevels: (query: PastMatchesQuery) => matchLevelsQuery(backend, query),
    pastMatches: (query: PastMatchesQuery) => pastMatchesQuery(backend, query),
    runs: () => triggerRunsQuery(backend),
    skips: () => triggerSkipsQuery(backend),
    triggers: () => triggersQuery(backend),
  };
}
