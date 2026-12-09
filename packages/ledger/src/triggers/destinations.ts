import { refsOf } from "@avazal/triggers/schema/prompt";
import type { LedgerTriggerDraft } from "../schema/trigger";

export const ME = "me";
export const IN_AVAZAL = "in_avazal";
export const EVALUATE_DESTINATION = "semantic_evaluation";

export const destinationsOf = ({
  refs = [],
  routes,
  scope,
}: Pick<LedgerTriggerDraft, "refs"> &
  Partial<Pick<LedgerTriggerDraft, "routes" | "scope">>): readonly string[] => {
  if (routes?.[0]._tag === "InAvazal") {
    return [IN_AVAZAL];
  }
  const channels = refsOf(refs, "channel");
  return channels.length === 0 && scope !== "organization" ? [ME] : channels;
};
