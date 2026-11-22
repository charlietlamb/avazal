import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  fetchTriggers,
  reconnectTrigger,
  removeTrigger,
  toggleTrigger,
} from "@/triggers/triggers-api";

const TRIGGERS_KEY = ["triggers"] as const;

export const triggersQuery = () =>
  queryOptions({
    queryKey: TRIGGERS_KEY,
    queryFn: ({ signal }) => fetchTriggers(signal),
    meta: INLINE_ERRORS,
  });

type Triggers = readonly Trigger[];

export function useTriggerCache() {
  const queryClient = useQueryClient();
  return {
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
    put: (saved: Trigger) =>
      queryClient.setQueryData<Triggers>(TRIGGERS_KEY, (list = []) =>
        list.some((trigger) => trigger.id === saved.id)
          ? list.map((trigger) => (trigger.id === saved.id ? saved : trigger))
          : [...list, saved]
      ),
    refresh: () => queryClient.invalidateQueries({ queryKey: TRIGGERS_KEY }),
  };
}

export function useToggleTrigger() {
  const cache = useTriggerCache();
  const toggle = useMutation({
    mutationFn: ({ enabled, id }: { enabled: boolean; id: TriggerId }) =>
      toggleTrigger(id, enabled),
    meta: INLINE_ERRORS,
    onMutate: ({ enabled, id }) =>
      cache.patch(id, (trigger) => ({ ...trigger, enabled })),
    onSuccess: cache.put,
    onError: cache.refresh,
  });
  return (id: TriggerId, enabled: boolean) => toggle.mutate({ enabled, id });
}

export function useReconnectTrigger(trigger: Trigger) {
  const cache = useTriggerCache();
  return useMutation({
    mutationFn: (credentialId: AgentCredentialId) =>
      reconnectTrigger(trigger.id, {
        credentialId,
        targetId: trigger.agent?.targetId ?? null,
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
    onSuccess: (_, id) => cache.patch(id, () => null),
    onError: cache.refresh,
  });
  return (id: TriggerId) => remove.mutateAsync(id);
}
