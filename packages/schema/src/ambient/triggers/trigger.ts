import { Schema } from "effect";
import { AgentPick } from "../../agents/runs/run";
import { Filter } from "../../filters/filter";

export const TriggerId = Schema.TemplateLiteral("trg_", Schema.String)
  .pipe(Schema.brand("TriggerId"))
  .annotations({ identifier: "TriggerId" });
export type TriggerId = typeof TriggerId.Type;

export const TriggerScope = Schema.Literal("team", "personal");
export type TriggerScope = typeof TriggerScope.Type;

export const TriggerField = Schema.Literal(
  "type",
  "priority",
  "label",
  "about",
  "where",
  "from"
);
export type TriggerField = typeof TriggerField.Type;

export const TriggerCondition = Schema.Struct({
  ...Filter.fields,
  fieldId: TriggerField,
});
export type TriggerCondition = typeof TriggerCondition.Type;

export const MAX_TRIGGER_CONDITIONS = 6;

export const TriggerConditions = Schema.NonEmptyArray(TriggerCondition).pipe(
  Schema.maxItems(MAX_TRIGGER_CONDITIONS)
);
export type TriggerConditions = typeof TriggerConditions.Type;

export const PRIVATE_PLACES: readonly string[] = ["@dms", "@email"];

const readsPrivatePlace = ({ fieldId, op }: TriggerCondition) =>
  fieldId === "where" &&
  op._tag === "Is" &&
  op.values.some((value) => PRIVATE_PLACES.includes(value));

export const PauseReason = Schema.Literal("daily_limit", "key_broken");
export type PauseReason = typeof PauseReason.Type;

export const TriggerPause = Schema.Struct({
  reason: PauseReason,
  until: Schema.NullOr(Schema.Date),
});
export type TriggerPause = typeof TriggerPause.Type;

const TriggerFields = Schema.Struct({
  name: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(60)),
  scope: TriggerScope,
  when: TriggerConditions,
  agent: AgentPick,
  prompt: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(2000)),
});

export const TriggerDraft = TriggerFields.pipe(
  Schema.filter(
    (draft) =>
      draft.scope === "personal" ||
      !draft.when.some(readsPrivatePlace) ||
      "A team trigger can't watch DMs or email."
  )
);
export type TriggerDraft = typeof TriggerDraft.Type;

export const Trigger = Schema.Struct({
  ...TriggerFields.fields,
  id: TriggerId,
  ownerId: Schema.String,
  agent: Schema.NullOr(AgentPick),
  enabled: Schema.Boolean,
  paused: Schema.NullOr(TriggerPause),
  lastRunAt: Schema.NullOr(Schema.Date),
});
export type Trigger = typeof Trigger.Type;

export const TriggerSwitch = Schema.Struct({ enabled: Schema.Boolean });
export type TriggerSwitch = typeof TriggerSwitch.Type;
