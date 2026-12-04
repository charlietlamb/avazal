import type { TriggerWhen } from "@/api/contract/trigger";
import { SOURCE_KIND_LABEL } from "@/features/sources/source-kind-label";

export interface EventGroup {
  readonly items: readonly TriggerWhen[];
  readonly value: string;
}

export const groupEvents = (events: readonly TriggerWhen[]): EventGroup[] => {
  const bySource = new Map<string, TriggerWhen[]>();
  for (const event of events) {
    const source = SOURCE_KIND_LABEL[event.source];
    bySource.set(source, [...(bySource.get(source) ?? []), event]);
  }
  return [...bySource].map(([value, items]) => ({ value, items }));
};
