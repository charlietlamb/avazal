import { OAuthGrants } from "@avazal/auth/agents/oauth-grants";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const AgentAppsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentApps",
  (handlers) =>
    Effect.gen(function* () {
      const grants = yield* OAuthGrants;

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, grants.list).pipe(
            Effect.withSpan("AgentAppsApi.list")
          )
        )
        .handle("revoke", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            grants.revoke(member, path.appId)
          ).pipe(
            Effect.filterOrFail(
              (revoked) => revoked,
              () => new HttpApiError.NotFound()
            ),
            Effect.asVoid,
            Effect.withSpan("AgentAppsApi.revoke")
          )
        );
    })
);
