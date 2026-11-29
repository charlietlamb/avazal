import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "./authentication";
import { AccessPending, NoOrganization } from "./errors";
import { CurrentMember } from "./principal";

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

export class WorkspaceFeaturesApi extends HttpApiGroup.make("workspaceFeatures")
  .add(
    HttpApiEndpoint.get("current", "/v1/features").addSuccess(WorkspaceFeatures)
  )
  .middleware(Authentication) {}
