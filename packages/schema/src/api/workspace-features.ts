import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
} from "@effect/platform";
import { Schema } from "effect";
import { AccessPending, NoOrganization } from "../errors";
import { CurrentMember } from "../principal";
import { FeatureOff, WorkspaceFeatures } from "../workspace-features";
import { Authentication } from "./authentication";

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
