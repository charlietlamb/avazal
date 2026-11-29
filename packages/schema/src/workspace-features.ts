import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { AccessPending, NoOrganization } from "./errors";
import { Authentication, CurrentMember } from "./principal";

export const WorkspaceFeature = Schema.Literal(
  "gmail",
  "calendar",
  "assistant",
  "triggers"
);
export type WorkspaceFeature = typeof WorkspaceFeature.Type;

export const WorkspaceFeatures = Schema.Record({
  key: WorkspaceFeature,
  value: Schema.Boolean,
});
export type WorkspaceFeatures = typeof WorkspaceFeatures.Type;

export const FEATURES_OFF: WorkspaceFeatures = {
  gmail: false,
  calendar: false,
  assistant: false,
  triggers: false,
};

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

const featureAccess = {
  failure: Schema.Union(
    HttpApiError.Unauthorized,
    NoOrganization,
    AccessPending,
    FeatureOff
  ),
  provides: CurrentMember,
} as const;

export class GmailAccess extends HttpApiMiddleware.Tag<GmailAccess>()(
  "GmailAccess",
  featureAccess
) {}

export class CalendarAccess extends HttpApiMiddleware.Tag<CalendarAccess>()(
  "CalendarAccess",
  featureAccess
) {}

export class AssistantAccess extends HttpApiMiddleware.Tag<AssistantAccess>()(
  "AssistantAccess",
  featureAccess
) {}

export class TriggersAccess extends HttpApiMiddleware.Tag<TriggersAccess>()(
  "TriggersAccess",
  featureAccess
) {}

const FEATURE_ACCESS = {
  gmail: GmailAccess,
  calendar: CalendarAccess,
  assistant: AssistantAccess,
  triggers: TriggersAccess,
} as const satisfies Record<WorkspaceFeature, unknown>;

export const FeatureAccess = <const F extends WorkspaceFeature>(
  feature: F
): (typeof FEATURE_ACCESS)[F] => FEATURE_ACCESS[feature];

export class WorkspaceFeaturesApi extends HttpApiGroup.make("workspaceFeatures")
  .add(
    HttpApiEndpoint.get("current", "/v1/features").addSuccess(WorkspaceFeatures)
  )
  .middleware(Authentication) {}
