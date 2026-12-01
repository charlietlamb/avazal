import { FeatureAccess } from "@avazal/schema/api/workspace-features";
import { WorkspaceFeature } from "@avazal/schema/workspace-features";
import { Array as Arr, Effect, Layer } from "effect";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";
import { makeAuthenticate } from "./authentication";

const featureAccess = (feature: WorkspaceFeature) =>
  Effect.gen(function* () {
    const authenticate = yield* makeAuthenticate;
    const features = yield* WorkspaceFeatures;
    return authenticate.pipe(
      Effect.tap((member) =>
        features.require(member.organizationId, feature, member.userId)
      )
    );
  });

export const FeatureAccessLive = Layer.mergeAll(
  ...Arr.map(WorkspaceFeature.literals, (feature) =>
    Layer.effect(FeatureAccess(feature), featureAccess(feature))
  )
);
