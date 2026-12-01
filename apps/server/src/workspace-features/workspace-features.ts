import { Billing } from "@avazal/billing/ports/billing";
import type { OrganizationId, UserId } from "@avazal/schema/principal";
import {
  FEATURES_OFF,
  FeatureOff,
  type WorkspaceFeature,
  type WorkspaceFeatures as WorkspaceFeatureFlags,
} from "@avazal/schema/workspace-features";
import { Context, Effect, Layer, Record } from "effect";

export interface WorkspaceFeaturesShape {
  readonly current: (
    organizationId: OrganizationId,
    userId?: UserId
  ) => Effect.Effect<WorkspaceFeatureFlags>;
  readonly enabled: (
    organizationId: OrganizationId,
    feature: WorkspaceFeature,
    userId?: UserId
  ) => Effect.Effect<boolean>;
  readonly require: (
    organizationId: OrganizationId,
    feature: WorkspaceFeature,
    userId?: UserId
  ) => Effect.Effect<void, FeatureOff>;
}

export class WorkspaceFeatures extends Context.Tag(
  "@avazal/server/WorkspaceFeatures"
)<WorkspaceFeatures, WorkspaceFeaturesShape>() {}

export const WorkspaceFeaturesLive = Layer.effect(
  WorkspaceFeatures,
  Effect.gen(function* () {
    const billing = yield* Billing;

    const enabled = (
      organizationId: OrganizationId,
      feature: WorkspaceFeature,
      userId?: UserId
    ) =>
      billing
        .entitled(
          userId === undefined
            ? { id: organizationId }
            : { id: organizationId, entityId: userId },
          feature
        )
        .pipe(Effect.withSpan("WorkspaceFeatures.enabled"));

    const current = (organizationId: OrganizationId, userId?: UserId) =>
      Effect.all(
        Record.map(FEATURES_OFF, (_, feature) =>
          enabled(organizationId, feature, userId)
        ),
        { concurrency: "unbounded" }
      ).pipe(
        Effect.withSpan("WorkspaceFeatures.current"),
        Effect.annotateLogs({ organizationId })
      );

    const require = (
      organizationId: OrganizationId,
      feature: WorkspaceFeature,
      userId?: UserId
    ) =>
      enabled(organizationId, feature, userId).pipe(
        Effect.flatMap((on) =>
          on ? Effect.void : Effect.fail(new FeatureOff({ feature }))
        ),
        Effect.withSpan("WorkspaceFeatures.require"),
        Effect.annotateLogs({ organizationId, feature })
      );

    return WorkspaceFeatures.of({ current, enabled, require });
  })
);
