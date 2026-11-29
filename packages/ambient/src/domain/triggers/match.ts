import type {
  Classification,
  Priority,
} from "@avazal/schema/ambient/classification";
import {
  conditionsOf,
  isPrivatePlace,
  type Trigger,
  type TriggerCondition,
  type TriggerField,
} from "@avazal/schema/ambient/triggers/trigger";
import { isBlankText } from "@avazal/schema/filters/filter";
import {
  type FilterKey,
  matchesFilter,
} from "@avazal/schema/filters/matches-filter";
import { Array as Arr } from "effect";

export type TriggerSubject = {
  readonly [Field in TriggerField]: readonly FilterKey[];
};

export type TriggerFacts = Pick<TriggerSubject, "where" | "from">;

const holds =
  (subject: Partial<TriggerSubject>) =>
  ({ fieldId, op }: TriggerCondition) => {
    const keys = subject[fieldId];
    return keys === undefined || matchesFilter(op, keys);
  };

const isLive = (trigger: Trigger) =>
  trigger.when._tag === "Message" &&
  trigger.enabled &&
  trigger.paused === null &&
  trigger.agent !== null;

const isPrivate = ({ where }: Pick<TriggerFacts, "where">) =>
  where.some(({ id }) => isPrivatePlace(id));

const reaches = (trigger: Trigger, facts: Pick<TriggerFacts, "where">) =>
  isLive(trigger) && (trigger.scope === "personal" || !isPrivate(facts));

const keyOf = (id: string): FilterKey => ({ id, label: id });

export const prefilter = (
  triggers: readonly Trigger[],
  facts: TriggerFacts
): readonly Trigger[] =>
  triggers.filter(
    (trigger) =>
      reaches(trigger, facts) && conditionsOf(trigger.when).every(holds(facts))
  );

export const matchTrigger = (trigger: Trigger, subject: TriggerSubject) =>
  reaches(trigger, subject) && conditionsOf(trigger.when).every(holds(subject));

export const aboutOf = (trigger: Trigger): readonly string[] =>
  conditionsOf(trigger.when).flatMap(({ fieldId, op }) =>
    fieldId === "about" && op._tag === "Contains" && !isBlankText(op)
      ? [op.text.trim()]
      : []
  );

export const aboutTopics = (
  triggers: readonly Trigger[],
  max: number
): readonly string[] => Arr.dedupe(triggers.flatMap(aboutOf)).slice(0, max);

type LabelFacts = Pick<Classification, "type" | "source">;

type PriorityOf = (ownerId: string) => Priority | undefined;

const unknownPriority: PriorityOf = () => undefined;

export const readsPriority = (trigger: Trigger) =>
  conditionsOf(trigger.when).some(({ fieldId }) => fieldId === "priority");

export const subjectOf = (
  label: LabelFacts,
  about: readonly string[],
  facts: TriggerFacts,
  priority?: Priority
): TriggerSubject => ({
  ...facts,
  type: [keyOf(label.type)],
  priority: priority === undefined ? [] : [keyOf(priority)],
  label: [],
  about: about.map(keyOf),
});

export const matchesWhen = (
  when: readonly TriggerCondition[],
  label: LabelFacts,
  about: readonly string[],
  facts: TriggerFacts,
  priority?: Priority
) =>
  label.source !== "fallback" &&
  when.every(holds(subjectOf(label, about, facts, priority)));

export const matchLabel = (
  triggers: readonly Trigger[],
  label: Classification,
  about: readonly string[],
  facts: TriggerFacts,
  priorityOf: PriorityOf = unknownPriority
): readonly Trigger[] =>
  triggers.filter(
    (trigger) =>
      reaches(trigger, facts) &&
      matchesWhen(
        conditionsOf(trigger.when),
        label,
        about,
        facts,
        priorityOf(trigger.ownerId)
      )
  );
