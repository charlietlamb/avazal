import {
  type PromptRefTarget,
  refsOf,
} from "@avazal/schema/ambient/triggers/prompt";
import type {
  MessageWhen,
  ScheduleWhen,
  TriggerCondition,
  TriggerField,
  SourceTag as WorkspaceSourceTag,
} from "@avazal/schema/ambient/triggers/trigger";
import { ConversationId } from "@avazal/schema/chat/ids";
import { NEW_GITHUB } from "@avazal/triggers/schema/github-when";
import { ANY, type Selection, toggle } from "@avazal/triggers/schema/selection";
import { Schema } from "effect";
import type {
  SourceOf,
  SourceTag,
  TriggerSource,
  WhenSources,
} from "@/triggers/trigger-model";

export interface WhenValues extends WhenSources {
  readonly fitsPrompt: boolean;
}

export const NO_WHEN: WhenValues = { sources: [], fitsPrompt: false };

const ORDER: readonly SourceTag[] = [
  "Message",
  "Github",
  "Schedule",
  "GmailReceived",
];

export const NEW_SOURCE: { readonly [T in WorkspaceSourceTag]: SourceOf<T> } = {
  Message: { _tag: "Message", events: ANY, conditions: [] },
  Github: NEW_GITHUB,
  Schedule: {
    _tag: "Schedule",
    days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    at: "09:00",
    reads: [],
  } satisfies ScheduleWhen,
};

export const findSource = <T extends SourceTag>(
  when: WhenSources,
  tag: T
): SourceOf<T> | undefined =>
  when.sources.find((source): source is SourceOf<T> => source._tag === tag);

export const withSource = (
  when: WhenValues,
  source: TriggerSource
): WhenValues => ({
  ...when,
  sources: [
    ...when.sources.filter(({ _tag }) => _tag !== source._tag),
    source,
  ].toSorted((a, b) => ORDER.indexOf(a._tag) - ORDER.indexOf(b._tag)),
});

export const withPromptReads = (
  when: WhenValues,
  refs: readonly PromptRefTarget[]
): WhenValues => {
  const schedule = findSource(when, "Schedule");
  const channels = refsOf(refs, "channel").filter(Schema.is(ConversationId));
  return schedule === undefined || channels.length === 0
    ? when
    : withSource(when, {
        ...schedule,
        reads: [...new Set([...schedule.reads, ...channels])],
      });
};

export const withoutSource = (
  when: WhenValues,
  tag: SourceTag
): WhenValues => ({
  ...when,
  sources: when.sources.filter(({ _tag }) => _tag !== tag),
});

export const picksOf = (
  conditions: readonly TriggerCondition[],
  fieldId: TriggerField
): readonly string[] =>
  conditions.flatMap((condition) =>
    condition.fieldId === fieldId && condition.op._tag === "Is"
      ? condition.op.values
      : []
  );

export const withPicks = (
  message: MessageWhen,
  fieldId: TriggerField,
  values: readonly string[]
): MessageWhen => {
  const rest = message.conditions.filter(
    (condition) => condition.fieldId !== fieldId
  );
  return {
    ...message,
    conditions:
      values.length === 0
        ? rest
        : [...rest, { fieldId, op: { _tag: "Is", values } }],
  };
};

export const togglePick = (
  message: MessageWhen,
  fieldId: TriggerField,
  value: string
): MessageWhen => {
  const current = picksOf(message.conditions, fieldId);
  return withPicks(
    message,
    fieldId,
    current.includes(value)
      ? current.filter((existing) => existing !== value)
      : [...current, value]
  );
};

export const toggleFamily = <A>(
  selection: Selection<A> | undefined,
  value: A
): Selection<A> | undefined => {
  if (selection === undefined || selection._tag === "Any") {
    return { _tag: "Only", values: [value] };
  }
  const next = toggle(selection, value);
  return next._tag === "Any" ? undefined : next;
};

export const anyFamily = <A>(
  selection: Selection<A> | undefined
): Selection<A> | undefined => (selection?._tag === "Any" ? undefined : ANY);
