import type { TriggerWhen } from "@/ledger/api/contract/trigger";

export const eventsLabel = (events: readonly TriggerWhen[]): string => {
  const [first] = events;
  if (first === undefined) {
    return "Choose events";
  }
  return events.length === 1 ? first.label : `${events.length} triggers`;
};
