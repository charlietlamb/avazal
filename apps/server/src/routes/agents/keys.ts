import { AgentCredentials } from "@avazal/auth/agents/agent-credentials";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const AgentKeysApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentKeys",
  (handlers) =>
    Effect.gen(function* () {
      const credentials = yield* AgentCredentials;

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, credentials.list).pipe(
            Effect.withSpan("AgentKeysApi.list")
          )
        )
        .handle("create", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            credentials.create(member, payload)
          ).pipe(Effect.withSpan("AgentKeysApi.create"))
        )
        .handle("revoke", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            credentials.revoke(member, path.keyId)
          ).pipe(
            Effect.filterOrFail(
              (revoked) => revoked,
              () => new HttpApiError.NotFound()
            ),
            Effect.asVoid,
            Effect.withSpan("AgentKeysApi.revoke"),
            Effect.annotateLogs({ keyId: path.keyId })
          )
        );
    })
);
