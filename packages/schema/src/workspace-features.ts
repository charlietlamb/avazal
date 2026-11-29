import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSchema,
} from "@effect/platform";
import { Array as Arr, Record, Schema } from "effect";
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

export const FEATURES_OFF = Schema.decodeUnknownSync(WorkspaceFeatures)(
  Record.fromEntries(
    Arr.map(WorkspaceFeature.literals, (feature) => [feature, false] as const)
  )
);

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

const FeatureAccessFailure = Schema.Union(
  HttpApiError.Unauthorized,
  NoOrganization,
  AccessPending,
  FeatureOff
);

const featureAccess = {
  failure: FeatureAccessFailure,
  provides: CurrentMember,
} as const;

export interface FeatureAccessService {
  readonly [HttpApiMiddleware.TypeId]: {
    readonly provides: CurrentMember;
    readonly failure: typeof FeatureAccessFailure.Type;
    readonly failureContext: never;
  };
}

const accessTag = (feature: WorkspaceFeature) =>
  HttpApiMiddleware.Tag<FeatureAccessService>()(
    `FeatureAccess/${feature}`,
    featureAccess
  );

export type FeatureAccessTag = ReturnType<typeof accessTag>;

const FEATURE_ACCESS = Record.map(FEATURES_OFF, (_, feature) =>
  accessTag(feature)
);

export const FeatureAccess = (feature: WorkspaceFeature): FeatureAccessTag =>
  FEATURE_ACCESS[feature];

export class WorkspaceFeaturesApi extends HttpApiGroup.make("workspaceFeatures")
  .add(
    HttpApiEndpoint.get("current", "/v1/features").addSuccess(WorkspaceFeatures)
  )
  .middleware(Authentication) {}
