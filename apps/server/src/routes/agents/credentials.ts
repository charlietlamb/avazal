import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import { RunCaptains } from "@avazal/agents/services/run-captains";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const AgentCredentialsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentCredentials",
  (handlers) =>
    Effect.gen(function* () {
      const keys = yield* HarnessKeys;
      const captains = yield* RunCaptains;

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, keys.list).pipe(
            Effect.withSpan("AgentCredentialsApi.list")
          )
        )
        .handle("connect", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            keys.connect(member, payload)
          ).pipe(Effect.withSpan("AgentCredentialsApi.connect"))
        )
        .handle("captains", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            captains.list(member, path.credentialId, urlParams.targetId)
          ).pipe(
            Effect.withSpan("AgentCredentialsApi.captains"),
            Effect.annotateLogs({ credentialId: path.credentialId })
          )
        )
        .handle("remove", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            keys.remove(member, path.credentialId)
          ).pipe(
            Effect.withSpan("AgentCredentialsApi.remove"),
            Effect.annotateLogs({ credentialId: path.credentialId })
          )
        );
    })
);
