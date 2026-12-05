import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { PendingInput } from "@/ledger/api/contract/pending-operations";
import { sample } from "@/ledger/api/ledger";

export const triggerKeys = {
  all: ["ledger", "triggers"] as const,
  list: () => [...triggerKeys.all, "list"] as const,
  events: () => [...triggerKeys.all, "events"] as const,
  detail: (id: string) => [...triggerKeys.all, "detail", id] as const,
  runs: (triggerId?: string) =>
    [...triggerKeys.all, "runs", triggerId ?? "all"] as const,
};

export const triggersOptions = () =>
  queryOptions({
    queryKey: triggerKeys.list(),
    queryFn: () => sample("triggers.list", {}),
  });

export const triggerEventsOptions = () =>
  queryOptions({
    queryKey: triggerKeys.events(),
    queryFn: () => sample("triggers.events", {}),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const triggerOptions = (id: string) =>
  queryOptions({
    queryKey: triggerKeys.detail(id),
    queryFn: () => sample("triggers.get", { id }),
  });

export const runsOptions = (triggerId?: string) =>
  queryOptions({
    queryKey: triggerKeys.runs(triggerId),
    queryFn: () => sample("runs.list", { triggerId }),
  });

export const createTriggerMutation = () =>
  mutationOptions({
    mutationKey: [...triggerKeys.all, "create"],
    mutationFn: (input: PendingInput<"triggers.create">) =>
      sample("triggers.create", input),
  });

export const updateTriggerMutation = () =>
  mutationOptions({
    mutationKey: [...triggerKeys.all, "update"],
    mutationFn: (input: PendingInput<"triggers.update">) =>
      sample("triggers.update", input),
  });

export const runTriggerMutation = () =>
  mutationOptions({
    mutationKey: [...triggerKeys.all, "run"],
    mutationFn: (id: string) => sample("triggers.run", { id }),
  });

export const retryRunMutation = () =>
  mutationOptions({
    mutationKey: [...triggerKeys.all, "retry"],
    mutationFn: (id: string) => sample("runs.retry", { id }),
  });
