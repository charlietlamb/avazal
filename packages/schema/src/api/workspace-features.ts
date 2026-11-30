import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
} from "@effect/platform";
import { Record, Schema } from "effect";
import { AccessPending, NoOrganization } from "../errors";
import { CurrentMember } from "../principal";
import {
  FEATURES_OFF,
  FeatureOff,
  type WorkspaceFeature,
  WorkspaceFeatures,
} from "../workspace-features";
import { Authentication } from "./authentication";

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
