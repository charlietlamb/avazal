import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";

export const WorkspaceFeaturesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "workspaceFeatures",
  (handlers) =>
    Effect.gen(function* () {
      const features = yield* WorkspaceFeatures;

      return handlers.handle("current", () =>
        Effect.flatMap(CurrentMember, (member) =>
          features.current(member.organizationId, member.userId)
        ).pipe(Effect.withSpan("WorkspaceFeaturesApi.current"))
      );
    })
);
