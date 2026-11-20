import { Billing } from "@avazal/billing/ports/billing";
import type { OrganizationId } from "@avazal/schema/principal";
import {
  FeatureOff,
  type WorkspaceFeature,
  type WorkspaceFeatures as WorkspaceFeatureFlags,
} from "@avazal/schema/workspace-features";
import { Context, Effect, Layer } from "effect";

export interface WorkspaceFeaturesShape {
  readonly current: (
    organizationId: OrganizationId
  ) => Effect.Effect<WorkspaceFeatureFlags>;
  readonly enabled: (
    organizationId: OrganizationId,
    feature: WorkspaceFeature
  ) => Effect.Effect<boolean>;
  readonly require: (
    organizationId: OrganizationId,
    feature: WorkspaceFeature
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
      feature: WorkspaceFeature
    ) => billing.entitled({ id: organizationId }, feature);

    const current = (organizationId: OrganizationId) =>
      Effect.all(
        {
          gmail: enabled(organizationId, "gmail"),
          calendar: enabled(organizationId, "calendar"),
        },
        { concurrency: "unbounded" }
      ).pipe(
        Effect.withSpan("WorkspaceFeatures.current"),
        Effect.annotateLogs({ organizationId })
      );

    const require = (
      organizationId: OrganizationId,
      feature: WorkspaceFeature
    ) =>
      enabled(organizationId, feature).pipe(
        Effect.flatMap((on) =>
          on ? Effect.void : Effect.fail(new FeatureOff({ feature }))
        ),
        Effect.withSpan("WorkspaceFeatures.require"),
        Effect.annotateLogs({ organizationId, feature })
      );

    return WorkspaceFeatures.of({ current, enabled, require });
  })
);
