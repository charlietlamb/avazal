import { Probability } from "@avazal/schema/ai/probability";
import {
  type Classification,
  type LabelAnswers,
  MessageType,
  type Priority,
} from "@avazal/schema/ambient/classification";
import {
  NEAR_MISS_FLOOR,
  type SensitivityLevel,
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import type { FiredAt } from "@avazal/schema/ambient/triggers/fired";
import type { MatchedItem } from "@avazal/schema/ambient/triggers/item-list";
import { selectsSome } from "@avazal/schema/ambient/triggers/selection";
import {
  conditionsOf,
  isPrivatePlace,
  type SlackEvent,
  sourceOf,
  type Trigger,
  type TriggerCondition,
  type TriggerField,
} from "@avazal/schema/ambient/triggers/trigger";
import { type FilterOp, isBlankText } from "@avazal/schema/filters/filter";
import {
  type FilterKey,
  matchesFilter,
} from "@avazal/schema/filters/matches-filter";
import { Array as Arr, Number as Num, Option } from "effect";
import { itemP, settled } from "./item-match";

type RuleField = TriggerField | "prompt";

type Rule = Omit<TriggerCondition, "fieldId"> & {
  readonly fieldId: RuleField;
};

const FITS_PROMPT: Rule = { fieldId: "prompt", op: { _tag: "NotEmpty" } };

export const rulesOf = (
  conditions: readonly TriggerCondition[],
  fitsPrompt: boolean
): readonly Rule[] => (fitsPrompt ? [...conditions, FITS_PROMPT] : conditions);

const rulesOfTrigger = ({ when }: Trigger) =>
  rulesOf(conditionsOf(when), when.fitsPrompt);

export type TriggerSubject = {
  readonly [Field in Exclude<TriggerField, "item">]: readonly FilterKey[];
} & {
  readonly item?: readonly FilterKey[];
};

export interface TriggerFacts extends Pick<TriggerSubject, "where" | "from"> {
  readonly events: readonly SlackEvent[];
  readonly mentioned: readonly string[];
}

export interface TriggerScores {
  readonly about?: Probability;
  readonly items: readonly MatchedItem[];
  readonly messageType: LabelAnswers["messageType"];
}

export type ItemOf = (trigger: Trigger) => readonly MatchedItem[];

const noItem: ItemOf = () => [];

const holds =
  (subject: Partial<TriggerSubject>) =>
  ({ fieldId, op }: Rule) => {
    const keys = fieldId === "prompt" ? undefined : subject[fieldId];
    return keys === undefined || matchesFilter(op, keys);
  };

const isLive = (trigger: Trigger) =>
  trigger.enabled && trigger.paused === null && trigger.agent !== null;

const isPrivate = ({ where }: Pick<TriggerFacts, "where">) =>
  where.some(({ id }) => isPrivatePlace(id));

const eventsFor = (
  trigger: Trigger,
  { events, mentioned }: Pick<TriggerFacts, "events" | "mentioned">
): readonly SlackEvent[] =>
  mentioned.includes(trigger.ownerId) ? [...events, "mention"] : events;

const listens = (trigger: Trigger, facts: TriggerFacts) =>
  Option.exists(sourceOf(trigger.when, "Message"), ({ events }) =>
    events._tag === "Any"
      ? !facts.events.includes("reaction")
      : selectsSome(events, eventsFor(trigger, facts))
  );

const reaches = (trigger: Trigger, facts: TriggerFacts) =>
  isLive(trigger) &&
  listens(trigger, facts) &&
  (trigger.scope === "personal" || !isPrivate(facts));

const keyOf = (id: string): FilterKey => ({ id, label: id });

export const prefilter = (
  triggers: readonly Trigger[],
  facts: TriggerFacts
): readonly Trigger[] =>
  triggers.filter(
    (trigger) =>
      reaches(trigger, facts) && conditionsOf(trigger.when).every(holds(facts))
  );

export const matchTrigger = (
  trigger: Trigger,
  subject: TriggerSubject & Omit<TriggerFacts, keyof TriggerSubject>
) =>
  reaches(trigger, subject) && conditionsOf(trigger.when).every(holds(subject));

export const topicsOf = (when: readonly TriggerCondition[]) =>
  when.flatMap(({ fieldId, op }) =>
    fieldId === "about" && op._tag === "Contains" && !isBlankText(op)
      ? [op.text.trim()]
      : []
  );

export const aboutOf = (trigger: Trigger): readonly string[] =>
  topicsOf(conditionsOf(trigger.when));

export const aboutTopics = (triggers: readonly Trigger[]): readonly string[] =>
  Arr.dedupe(triggers.flatMap(aboutOf));

export const promptOf = (trigger: Trigger): readonly string[] =>
  trigger.when.fitsPrompt ? [trigger.prompt] : [];

export const promptTexts = (triggers: readonly Trigger[]): readonly string[] =>
  Arr.dedupe(triggers.flatMap(promptOf));

export const judgesAbout = (
  conditions: readonly TriggerCondition[],
  fitsPrompt: boolean
) => fitsPrompt || topicsOf(conditions).length > 0;

type LabelFacts = Pick<Classification, "type" | "typeP" | "source">;

type PriorityOf = (ownerId: string) => Priority | undefined;

const unknownPriority: PriorityOf = () => undefined;

export const readsPriority = (trigger: Trigger) =>
  conditionsOf(trigger.when).some(({ fieldId }) => fieldId === "priority");

export const watchesItems = (trigger: Trigger) =>
  conditionsOf(trigger.when).some(({ fieldId }) => fieldId === "item");

export const scoresOf = (
  label: LabelFacts,
  answers: LabelAnswers | undefined,
  aboutId?: string,
  items: readonly MatchedItem[] = []
): TriggerScores => ({
  messageType: answers?.messageType ?? { [label.type]: label.typeP },
  about: aboutId === undefined ? undefined : answers?.about[aboutId],
  items,
});

interface Judged {
  readonly bar: number;
  readonly field: "type" | "about" | "item";
  readonly p: number;
}

const typesFor = (op: FilterOp) =>
  MessageType.literals.filter((type) => matchesFilter(op, [keyOf(type)]));

const typeJudged = (
  op: FilterOp,
  scores: TriggerScores,
  level: SensitivityLevel
): Judged => {
  const types = typesFor(op);
  const mass = (some: readonly MessageType[]) =>
    Num.sumAll(some.map((type) => scores.messageType[type] ?? 0));
  return {
    field: "type",
    p: Num.clamp(
      Math.min(
        mass(types),
        1 - mass(MessageType.literals.filter((type) => !types.includes(type)))
      ),
      { minimum: 0, maximum: 1 }
    ),
    bar: level.type,
  };
};

const judge =
  (scores: TriggerScores, level: SensitivityLevel) =>
  ({ fieldId, op }: Rule): Judged | undefined => {
    if (fieldId === "type") {
      return typeJudged(op, scores, level);
    }
    if (fieldId === "item") {
      return {
        field: "item",
        p: itemP(scores.items, level.about),
        bar: level.about,
      };
    }
    return fieldId === "prompt" ||
      (fieldId === "about" && op._tag === "Contains")
      ? { field: "about", p: scores.about ?? 0, bar: level.about }
      : undefined;
  };

const clears = (ai: Judged) => ai.p >= ai.bar;

const isJudged = ({ fieldId, op }: Rule) =>
  fieldId === "type" ||
  fieldId === "item" ||
  fieldId === "prompt" ||
  (fieldId === "about" && op._tag === "Contains");

const passes = (
  when: readonly Rule[],
  scores: TriggerScores,
  facts: TriggerFacts,
  sensitivity: TriggerSensitivity,
  priority: Priority | undefined,
  enough: (ai: Judged) => boolean
) => {
  const judged = judge(scores, TRIGGER_SENSITIVITY[sensitivity]);
  const known = holds({
    ...facts,
    priority: priority === undefined ? [] : [keyOf(priority)],
    about: [],
  });
  return when.every((condition) => {
    const ai = judged(condition);
    return ai === undefined ? known(condition) : enough(ai);
  });
};

export const matchesWhen = (
  when: readonly Rule[],
  label: Pick<LabelFacts, "source">,
  scores: TriggerScores,
  facts: TriggerFacts,
  sensitivity: TriggerSensitivity,
  priority?: Priority
) =>
  (label.source !== "fallback" || !when.some(isJudged)) &&
  passes(when, scores, facts, sensitivity, priority, clears);

export const matchLabel = (
  triggers: readonly Trigger[],
  label: LabelFacts,
  answers: LabelAnswers | undefined,
  facts: TriggerFacts,
  priorityOf: PriorityOf = unknownPriority,
  itemOf: ItemOf = noItem
): readonly Trigger[] =>
  triggers.filter(
    (trigger) =>
      reaches(trigger, facts) &&
      matchesWhen(
        rulesOfTrigger(trigger),
        label,
        scoresOf(label, answers, trigger.id, itemOf(trigger)),
        facts,
        trigger.sensitivity,
        priorityOf(trigger.ownerId)
      )
  );

export const firedAt = (
  trigger: Trigger,
  label: LabelFacts,
  answers: LabelAnswers | undefined,
  itemOf: ItemOf = noItem
): FiredAt => {
  const level = TRIGGER_SENSITIVITY[trigger.sensitivity];
  const found = watchesItems(trigger) ? itemOf(trigger) : [];
  const kept = settled(found, level.about);
  const items = kept.length > 0 ? kept : found.slice(0, 1);
  const judged = judge(scoresOf(label, answers, trigger.id, found), level);
  const scored = rulesOfTrigger(trigger).flatMap(
    (condition) => judged(condition) ?? []
  );
  const lowest = (field: Judged["field"]) =>
    Arr.match(
      scored.filter((found) => found.field === field),
      {
        onEmpty: () => null,
        onNonEmpty: (some) =>
          Probability.make(Math.min(...some.map(({ p }) => p))),
      }
    );
  return {
    sensitivity: trigger.sensitivity,
    typeP: lowest("type"),
    aboutP: lowest("about"),
    ...(items.length === 0 ? {} : { items }),
  };
};

export interface NearMiss {
  readonly score: FiredAt;
  readonly trigger: Trigger;
  readonly wouldFireAt: TriggerSensitivity | null;
}

export const nearMisses = (
  triggers: readonly Trigger[],
  label: LabelFacts,
  answers: LabelAnswers | undefined,
  facts: TriggerFacts,
  priorityOf: PriorityOf = unknownPriority,
  itemOf: ItemOf = noItem
): readonly NearMiss[] =>
  label.source === "fallback"
    ? []
    : triggers.flatMap((trigger) => {
        const when = rulesOfTrigger(trigger);
        const scores = scoresOf(label, answers, trigger.id, itemOf(trigger));
        const holdsAt = (
          level: TriggerSensitivity,
          enough: (ai: Judged) => boolean
        ) =>
          passes(
            when,
            scores,
            facts,
            level,
            priorityOf(trigger.ownerId),
            enough
          );
        const firesAt = (level: TriggerSensitivity) => holdsAt(level, clears);
        const close =
          reaches(trigger, facts) &&
          when.some(isJudged) &&
          !firesAt(trigger.sensitivity) &&
          holdsAt(trigger.sensitivity, ({ p }) => p >= NEAR_MISS_FLOOR);
        return close
          ? [
              {
                trigger,
                score: firedAt(trigger, label, answers, itemOf),
                wouldFireAt: TriggerSensitivity.literals.find(firesAt) ?? null,
              },
            ]
          : [];
      });
