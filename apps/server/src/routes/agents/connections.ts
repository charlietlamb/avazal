import { Connections } from "@avazal/agents/repositories/connections";
import { RunCaptains } from "@avazal/agents/services/run-captains";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const AgentConnectionsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentConnections",
  (handlers) =>
    Effect.gen(function* () {
      const connections = yield* Connections;
      const captains = yield* RunCaptains;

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
        .handle("captains", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            captains.list(member, path.connectionId, urlParams.targetId)
          ).pipe(
            Effect.withSpan("AgentConnectionsApi.captains"),
            Effect.annotateLogs({ connectionId: path.connectionId })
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
