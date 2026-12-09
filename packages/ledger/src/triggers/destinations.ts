import { refText } from "@avazal/triggers/schema/prompt";
import { Array as Arr, Option } from "effect";
import type { LedgerTriggerDraft, TriggerChannel } from "../schema/trigger";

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

const HASH = /^#/;

const bare = (name: string) => name.trim().replace(HASH, "").toLowerCase();

const mentioned = (draft: Refs, named: string) =>
  Option.map(
    Arr.findFirst(
      channelRefs(draft),
      (ref) => refText(ref) === named || ref.label === named || ref.id === named
    ),
    ({ id, label }): TriggerChannel => ({ id, name: label })
  );

export const postTargets = (
  draft: Refs,
  workspace: readonly TriggerChannel[],
  named: readonly string[]
) =>
  Arr.dedupeWith(
    Arr.filterMap(named, (name) =>
      Option.orElse(mentioned(draft, name.trim()), () =>
        Arr.findFirst(workspace, (channel) => bare(channel.name) === bare(name))
      )
    ),
    (a: TriggerChannel, b: TriggerChannel) => a.id === b.id
  );
