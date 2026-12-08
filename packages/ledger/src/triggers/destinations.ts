import { refsOf } from "@avazal/triggers/schema/prompt";
import type { LedgerTriggerDraft } from "../schema/trigger";

export const ME = "me";

export const destinationsOf = ({
  refs = [],
}: Pick<LedgerTriggerDraft, "refs">): readonly string[] => {
  const channels = refsOf(refs, "channel");
  return channels.length === 0 ? [ME] : channels;
};
