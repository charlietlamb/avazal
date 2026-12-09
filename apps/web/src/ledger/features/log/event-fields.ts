import type { EventView } from "@/ledger/api/contract/event";
import {
  type WorkState,
  workStateOf,
} from "@/ledger/components/state-icon/work-state";
import { shortSha } from "@/ledger/features/chains/chain-facts";
import { channelOf } from "@/ledger/features/log/event-channel";
import { confidenceOf, linkLabel } from "@/ledger/features/log/ref-label";
import { checkApp } from "@/ledger/features/timeline/check-list";
import {
  checkOutcome,
  checkState,
  isCheck,
} from "@/ledger/features/timeline/check-outcome";
import { capitalize } from "@/ledger/lib/capitalize";

export interface EventField {
  readonly label: string;
  readonly state?: WorkState;
  readonly style: "text" | "mono" | "chip" | "flow" | "suggested";
  readonly values: readonly string[];
}

const stateField = (event: EventView) => {
  const value = data(event, "state");
  const state = field("State", "text", value && capitalize(value));
  return state && { ...state, state: workStateOf(event) };
};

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

const outcomeField = (event: EventView) => {
  const state = checkState(event);
  return (
    state && {
      label: "Outcome",
      style: "text" as const,
      values: [capitalize(checkOutcome(event))],
      state,
    }
  );
};

const refField = (event: EventView) => {
  const ref = event.refs[0];
  return ref
    ? field(capitalize(ref.rel), "chip", linkLabel(event, ref))
    : undefined;
};

const suggestedField = (event: EventView) => {
  const link = event.suggestions?.[0];
  return link
    ? field(
        "Suggested",
        "suggested",
        linkLabel(event, link),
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
      shortSha(
        event.data?.mergeCommitSha ?? event.data?.commit ?? event.data?.sha
      )
    ),
  outcomeField,
  (event) =>
    field("Check", "text", isCheck(event) ? data(event, "name") : undefined),
  (event) => field("App", "text", isCheck(event) ? checkApp(event) : undefined),
  (event) => field("Project", "text", data(event, "project")),
  (event) => field("Target", "text", data(event, "target")),
  (event) => field("Channel", "text", channelOf(event)),
  stateField,
];

export const eventFields = (event: EventView): EventField[] =>
  BUILDERS.map((build) => build(event)).filter(
    (item): item is EventField => item !== undefined
  );
