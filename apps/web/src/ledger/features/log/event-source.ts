import type { EventView } from "@/ledger/api/contract/event";
import { SOURCE_KINDS, type SourceSummary } from "@/ledger/api/contract/source";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";

export const sourceOfEvent = (
  event: Pick<EventView, "sourceId" | "type">
): SourceSummary => {
  const prefix = event.type.split(".")[0];
  const kind = SOURCE_KINDS.find((candidate) => candidate === prefix);
  return {
    id: event.sourceId,
    kind: kind ?? "webhook",
    name: SOURCE_KIND_LABEL[kind ?? "webhook"],
  };
};
