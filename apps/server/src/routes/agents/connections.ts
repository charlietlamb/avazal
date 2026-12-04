import { Connections } from "@avazal/agents/repositories/connections";
import { RunCaptains } from "@avazal/agents/services/run-captains";
import { AuthConfig } from "@avazal/auth/config";
import { OAUTH_CALLBACK_PATH } from "@avazal/schema/agents/connections/connections-api";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Redacted } from "effect";
import { makeAgentChoices } from "../../agents/agent-choices";
import { noStoreRedirect } from "../connection-actor";

export const AgentConnectionsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentConnections",
  (handlers) =>
    Effect.gen(function* () {
      const connections = yield* Connections;
      const captains = yield* RunCaptains;
      const choices = yield* makeAgentChoices;
      const { url } = yield* AuthConfig;
      const redirectUri = new URL(OAUTH_CALLBACK_PATH, url).href;
      const settings = new URL(WORKSPACE_PATHS.codingAgents, url);
      const settled = (params: Readonly<Record<string, string>>) => {
        const next = new URL(settings);
        next.search = new URLSearchParams(params).toString();
        return noStoreRedirect(next.href);
      };

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, connections.list).pipe(
            Effect.withSpan("AgentConnectionsApi.list")
          )
        )
        .handle("connect", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            connections.connect(member, payload)
          ).pipe(Effect.withSpan("AgentConnectionsApi.connect"))
        )
        .handle("authorize", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            connections.authorize(member, payload, redirectUri)
          ).pipe(Effect.withSpan("AgentConnectionsApi.authorize"))
        )
        .handle("callback", ({ urlParams: { state, code } }) =>
          Effect.gen(function* () {
            if (code === undefined) {
              return settled({ connectError: "Sign-in was cancelled." });
            }
            const member = yield* CurrentMember;
            return yield* connections
              .connect(member, {
                _tag: "OAuthCallback",
                state,
                code: Redacted.make(code),
              })
              .pipe(
                Effect.map(({ id }) => settled({ connected: id })),
                Effect.catchAll((error) =>
                  Effect.succeed(settled({ connectError: error.message }))
                )
              );
          }).pipe(Effect.withSpan("AgentConnectionsApi.callback"))
        )
        .handle("captains", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            captains.list(member, path.connectionId, urlParams.targetId)
          ).pipe(
            Effect.withSpan("AgentConnectionsApi.captains"),
            Effect.annotateLogs({ connectionId: path.connectionId })
          )
        )
        .handle("choices", () =>
          Effect.flatMap(CurrentMember, choices).pipe(
            Effect.withSpan("AgentConnectionsApi.choices")
          )
        )
        .handle("remove", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            connections.remove(member, path.connectionId)
          ).pipe(
            Effect.withSpan("AgentConnectionsApi.remove"),
            Effect.annotateLogs({ connectionId: path.connectionId })
          )
        );
    })
);
