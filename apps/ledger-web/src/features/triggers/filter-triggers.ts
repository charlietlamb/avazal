import type { Trigger } from "@/api/contract/trigger";
import type { TriggersSearch } from "@/features/triggers/triggers-search";

export const filterTriggers = (
  triggers: readonly Trigger[],
  { q, status, source }: TriggersSearch
): Trigger[] => {
  const needle = q?.trim().toLowerCase() ?? "";
  return triggers.filter(
    (trigger) =>
      (status === undefined || trigger.status === status) &&
      (source === undefined ||
        trigger.when.some((event) => event.source === source)) &&
      (needle === "" ||
        trigger.name.toLowerCase().includes(needle) ||
        trigger.summary.toLowerCase().includes(needle))
  );
};
