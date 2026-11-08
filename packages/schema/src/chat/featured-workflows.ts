import { Schema } from "effect";

const TriggerId = Schema.String.pipe(
  Schema.pattern(/^Ft[A-Za-z0-9]+$/),
  Schema.maxLength(128)
);
const TriggerIds = Schema.Array(TriggerId).pipe(
  Schema.maxItems(15),
  Schema.filter((ids) => new Set(ids).size === ids.length)
);
export const FeaturedWorkflow = Schema.Struct({
  id: TriggerId,
  title: Schema.String,
});
export type FeaturedWorkflow = typeof FeaturedWorkflow.Type;
export const FeaturedWorkflowList = Schema.Struct({
  workflows: Schema.Array(FeaturedWorkflow),
});
export type FeaturedWorkflowList = typeof FeaturedWorkflowList.Type;
export const FeaturedWorkflowCommand = Schema.Union(
  Schema.TaggedStruct("Add", {
    triggerIds: TriggerIds.pipe(Schema.minItems(1)),
  }),
  Schema.TaggedStruct("Remove", {
    triggerIds: TriggerIds.pipe(Schema.minItems(1)),
  }),
  Schema.TaggedStruct("Set", {
    triggerIds: TriggerIds,
    expectedTriggerIds: Schema.optional(TriggerIds),
  })
);
export type FeaturedWorkflowCommand = typeof FeaturedWorkflowCommand.Type;
