import type { EventView } from "@/ledger/api/contract/event";
import { shortSha } from "@/ledger/features/chains/chain-facts";
import { channelOf } from "@/ledger/features/log/event-channel";
import {
  confidenceOf,
  refLabel,
  suggestedTarget,
} from "@/ledger/features/log/ref-label";
import { capitalize } from "@/ledger/lib/capitalize";

export interface EventField {
  readonly label: string;
  readonly style: "text" | "mono" | "chip" | "flow" | "suggested";
  readonly values: readonly string[];
}

const data = (event: EventView, key: string) =>
  event.data?.[key] === undefined ? undefined : String(event.data[key]);

const field = (
  label: string,
  style: EventField["style"],
  ...values: (string | undefined)[]
): EventField | undefined =>
  values.every((value) => value !== undefined)
    ? { label, style, values: values as string[] }
    : undefined;

const refField = (event: EventView) => {
  const ref = event.refs[0];
  return ref ? field(capitalize(ref.rel), "chip", refLabel(ref.to)) : undefined;
};

const suggestedField = (event: EventView) => {
  const link = event.suggestions?.[0];
  return link
    ? field(
        "Suggested",
        "suggested",
        refLabel(suggestedTarget(event, link)),
        confidenceOf(link) ?? ""
      )
    : undefined;
};

const BUILDERS: readonly ((event: EventView) => EventField | undefined)[] = [
  (event) => field("Repository", "text", data(event, "repo")),
  (event) =>
    field("Branch", "flow", data(event, "headRef"), data(event, "base")),
  refField,
  suggestedField,
  (event) =>
    field(
      "Commit",
      "mono",
      shortSha(event.data?.mergeCommitSha ?? event.data?.commit)
    ),
  (event) => field("Project", "text", data(event, "project")),
  (event) => field("Target", "text", data(event, "target")),
  (event) => field("Channel", "text", channelOf(event)),
  (event) => field("State", "text", data(event, "state")),
];

export const eventFields = (event: EventView): EventField[] =>
  BUILDERS.map((build) => build(event)).filter(
    (item): item is EventField => item !== undefined
  );
