import { CurrentMember } from "@avazal/schema/principal";
import type { WorkspaceFeature } from "@avazal/schema/workspace-features";
import { Effect } from "effect";
import { WorkspaceFeatures } from "./workspace-features";

export const makeFeatureGate = (feature: WorkspaceFeature) =>
  Effect.map(
    WorkspaceFeatures,
    (features) =>
      <A, E, R>(handler: Effect.Effect<A, E, R>) =>
        Effect.flatMap(CurrentMember, ({ organizationId, userId }) =>
          features.require(organizationId, feature, userId)
        ).pipe(Effect.zipRight(handler))
  );
