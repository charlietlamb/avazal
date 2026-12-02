import { isLive } from "@avazal/schema/agents/runs/describe";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { markUndone, type RunView } from "@avazal/schema/agents/runs/run";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import type {
  ComposeDescribeInput,
  ComposeDescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import type {
  PastMatch,
  PastMatchesQuery,
} from "@avazal/schema/ambient/triggers/past-match";
import {
  pickOf,
  type Trigger,
  type TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
  skipToken,
  type UseMutationResult,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { optimisticMutation } from "@/data/mutate";
import { POLL, pollWhile } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { apiErrorBody } from "@/lib/network/api";
import { upsertById } from "@/lib/replace-by-id";
import { draftFrom } from "@/triggers/trigger-draft";
import {
  createTrigger,
  describeTrigger,
  fetchMatchLevels,
  fetchPastMatches,
  fetchTriggerRuns,
  fetchTriggerSkips,
  fetchTriggers,
  markNotAMatch,
  reconnectTrigger,
  removeTrigger,
  retryTriggerRun,
  runTriggerNow,
  toggleTrigger,
  undoChange,
  updateTrigger,
} from "@/triggers/triggers-api";

const TRIGGERS_KEY = ["triggers"] as const;

export const triggersQuery = () =>
  queryOptions({
    queryKey: TRIGGERS_KEY,
    queryFn: ({ signal }) => fetchTriggers(signal),
    meta: INLINE_ERRORS,
  });

const RUNS_KEY = ["trigger-runs"] as const;
const SKIPS_KEY = ["trigger-skips"] as const;

const anyLive = (runs: Awaited<ReturnType<typeof fetchTriggerRuns>>) =>
  runs.some((run) => isLive(run.state));

export const triggerRunsQuery = () =>
  queryOptions({
    queryKey: RUNS_KEY,
    queryFn: ({ signal }) => fetchTriggerRuns(signal),
    refetchInterval: pollWhile(anyLive, POLL.steady),
    meta: INLINE_ERRORS,
  });

export const triggerSkipsQuery = () =>
  queryOptions({
    queryKey: SKIPS_KEY,
    queryFn: ({ signal }) => fetchTriggerSkips(signal),
    meta: INLINE_ERRORS,
  });

export const matchLevelsQuery = (query: PastMatchesQuery) =>
  queryOptions({
    queryKey: ["trigger-match-levels", query],
    queryFn: ({ signal }) => fetchMatchLevels(query, signal),
    placeholderData: keepPreviousData,
    meta: INLINE_ERRORS,
  });

function useStartRun<Input>(start: (input: Input) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: start,
    meta: INLINE_ERRORS,
    onSettled: () =>
      Promise.all(
        [RUNS_KEY, TRIGGERS_KEY].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey })
        )
      ),
  });
}

export const useRunNow = () => useStartRun(runTriggerNow);

export function useUndoChange() {
  const queryClient = useQueryClient();
  return useMutation(
    optimisticMutation<string>(queryClient, {
      meta: INLINE_ERRORS,
      run: undoChange,
      scope: () => [RUNS_KEY],
      patch: (receiptId) =>
        queryClient.setQueryData<readonly RunView[]>(RUNS_KEY, (runs) =>
          runs?.map((run) => markUndone(run, (id) => id === receiptId))
        ),
    })
  );
}

export const useRetryRun = () => useStartRun(retryTriggerRun);

export const pastMatchesQuery = (query: PastMatchesQuery) =>
  queryOptions({
    queryKey: ["trigger-matches", query],
    queryFn: ({ signal }) => fetchPastMatches(query, signal),
    placeholderData: keepPreviousData,
    meta: INLINE_ERRORS,
  });

const sameMessage = (a: MessageRef, b: MessageRef) =>
  a.source === b.source &&
  a.conversationId === b.conversationId &&
  a.id === b.id;

export function useNotAMatch(triggerId: TriggerId, query: PastMatchesQuery) {
  const queryClient = useQueryClient();
  const { queryKey } = pastMatchesQuery(query);
  const miss = useMutation(
    optimisticMutation<MessageRef>(queryClient, {
      run: (message) => markNotAMatch(triggerId, message),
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

export const putSavedTrigger = (queryClient: QueryClient, saved: Trigger) =>
  queryClient.setQueryData<Triggers>(TRIGGERS_KEY, (list) =>
    list === undefined ? undefined : upsertById(list, saved)
  );

function useTriggerCache() {
  const queryClient = useQueryClient();
  return {
    queryClient,
    patch: (id: TriggerId, change: (trigger: Trigger) => Trigger | null) =>
      queryClient.setQueryData<Triggers>(TRIGGERS_KEY, (list) =>
        list?.flatMap((trigger) => {
          if (trigger.id !== id) {
            return [trigger];
          }
          const next = change(trigger);
          return next === null ? [] : [next];
        })
      ),
    put: (saved: Trigger) => putSavedTrigger(queryClient, saved),
    refresh: () => queryClient.invalidateQueries({ queryKey: TRIGGERS_KEY }),
  };
}

const refusal = apiErrorBody(Schema.Struct({ message: Schema.String }));

export const saveFailure = ({
  error,
  isError,
}: Pick<UseMutationResult, "error" | "isError">) =>
  isError ? (refusal(error)?.message ?? "Couldn't save. Try again.") : null;

export function useSaveTrigger(id: TriggerId | null) {
  const cache = useTriggerCache();
  return useMutation({
    mutationFn: (draft: TriggerDraft) =>
      id === null ? createTrigger(draft) : updateTrigger(id, draft),
    meta: INLINE_ERRORS,
    onSuccess: cache.put,
  });
}

export const describeQuery = (input: ComposeDescribeInput | null) =>
  queryOptions({
    queryKey: ["trigger-describe", input],
    queryFn: input === null ? skipToken : () => describeTrigger(input),
    placeholderData: keepPreviousData,
    staleTime:
      input?.currentGithub === undefined ? Number.POSITIVE_INFINITY : 0,
    retry: false,
    meta: INLINE_ERRORS,
  });

export interface PromptSave {
  readonly draftFor: (
    reply: ComposeDescribeReply | null
  ) => TriggerDraft | null;
  readonly input: ComposeDescribeInput | null;
}

export function useSavePrompt(id: TriggerId | null) {
  const cache = useTriggerCache();
  return useMutation({
    mutationFn: async ({ draftFor, input }: PromptSave) => {
      const reply =
        input === null
          ? null
          : await cache.queryClient.fetchQuery(describeQuery(input));
      const draft = draftFor(reply);
      if (draft === null) {
        return null;
      }
      return id === null ? createTrigger(draft) : updateTrigger(id, draft);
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
      run: ({ enabled, id }) => toggleTrigger(id, enabled),
      scope: () => [TRIGGERS_KEY],
      patch: ({ enabled, id }) =>
        cache.patch(id, (trigger) => ({ ...trigger, enabled })),
    })
  );
  return (id: TriggerId, enabled: boolean) => toggle.mutate({ enabled, id });
}

export function useSetSensitivity(trigger: Trigger) {
  const cache = useTriggerCache();
  return useMutation(
    optimisticMutation<TriggerSensitivity, Trigger>(cache.queryClient, {
      meta: INLINE_ERRORS,
      run: (sensitivity) => {
        const draft = draftFrom(trigger);
        return draft === null
          ? Promise.reject(new Error("Reconnect the agent first."))
          : updateTrigger(trigger.id, { ...draft, sensitivity });
      },
      scope: () => [TRIGGERS_KEY],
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
      reconnectTrigger(trigger.id, {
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
    mutationFn: removeTrigger,
    meta: INLINE_ERRORS,
    onSuccess: (_, id) => {
      cache.patch(id, () => null);
      return Promise.all(
        [RUNS_KEY, SKIPS_KEY].map((queryKey) =>
          cache.queryClient.invalidateQueries({ queryKey })
        )
      );
    },
    onError: cache.refresh,
  });
  return (id: TriggerId) => remove.mutateAsync(id);
}
