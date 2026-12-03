import {
  NEW_GITHUB,
  type GithubRepositoryId,
  type GithubWhen,
} from "@avazal/schema/ambient/triggers/github-when";
import {
  ANY,
  picked,
  type Selection,
  toggle,
} from "@avazal/schema/ambient/triggers/selection";
import type {
  MessageWhen,
  ScheduleWhen,
  SourceOf,
  SourceTag,
  TriggerCondition,
  TriggerField,
  TriggerSource,
  WhenSources,
} from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr } from "effect";

export interface WhenValues extends WhenSources {
  readonly fitsPrompt: boolean;
}

export const NO_WHEN: WhenValues = { sources: [], fitsPrompt: false };

const ORDER: readonly SourceTag[] = ["Message", "Github", "Schedule"];

export const NEW_SOURCE: { readonly [T in SourceTag]: SourceOf<T> } = {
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
  sources:
    source._tag === "Schedule"
      ? [source]
      : [
          ...when.sources.filter(
            ({ _tag }) => _tag !== source._tag && _tag !== "Schedule"
          ),
          source,
        ].toSorted((a, b) => ORDER.indexOf(a._tag) - ORDER.indexOf(b._tag)),
});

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
): Selection<A> | undefined =>
  selection?._tag === "Any" ? undefined : ANY;

export const toggleRepository = (
  github: GithubWhen,
  id: GithubRepositoryId
): GithubWhen => ({ ...github, repositories: toggle(github.repositories, id) });

export const pickedNames = <A>(
  selection: Selection<A>,
  name: (value: A) => string
) => picked(selection).map(name);

export const isPicked = <A>(selection: Selection<A>, value: A) =>
  Arr.contains(picked(selection), value);
