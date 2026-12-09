import { refText } from "@avazal/triggers/schema/prompt";
import type { LedgerTriggerDraft } from "../schema/trigger";

export const ME = "me";
export const IN_AVAZAL = "in_avazal";
export const EVALUATE_DESTINATION = "semantic_evaluation";

type Refs = Pick<LedgerTriggerDraft, "refs">;

export const destinationsOf = ({
  routes,
}: Partial<Pick<LedgerTriggerDraft, "routes">>): readonly string[] =>
  routes?.[0]._tag === "InAvazal" ? [IN_AVAZAL] : [ME];

const channelRefs = ({ refs = [] }: Refs) =>
  refs.filter(({ kind }) => kind === "channel");

export const mentionedChannels = (draft: Refs) =>
  channelRefs(draft).map(refText);

export const mentionedChannel = (draft: Refs, named: string) =>
  channelRefs(draft).find(
    (ref) => refText(ref) === named || ref.label === named || ref.id === named
  )?.id;
