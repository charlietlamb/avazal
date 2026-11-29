import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export const WorkspaceFeature = Schema.Literal("gmail", "calendar");
export type WorkspaceFeature = typeof WorkspaceFeature.Type;

export const WorkspaceFeatures = Schema.Struct({
  gmail: Schema.Boolean,
  calendar: Schema.Boolean,
});
export type WorkspaceFeatures = typeof WorkspaceFeatures.Type;

export class FeatureOff extends Schema.TaggedError<FeatureOff>()(
  "FeatureOff",
  {
    feature: WorkspaceFeature,
    message: Schema.optionalWith(Schema.String, {
      default: () => "This feature is not enabled for this workspace",
    }),
  },
  HttpApiSchema.annotations({ status: 403 })
) {}
