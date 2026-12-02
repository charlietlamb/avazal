import { Connections } from "@avazal/agents/repositories/connections";
import { RunCaptains } from "@avazal/agents/services/run-captains";
import { AgentIdentities } from "@avazal/auth/repositories/agent-identities";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import {
  type AgentIdentity,
  picturePath,
} from "@avazal/schema/agents/identity";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { Member } from "@avazal/schema/principal";
import type { AgentChoice } from "@avazal/schema/tasks/agent-claim";
import { Effect } from "effect";

const CAPTAIN_CONCURRENCY = 4;

const connectionChoice = (
  connection: Connection,
  target: Target | null
): AgentChoice => ({
  modes: ["assign"],
  agent: { _tag: "Harness", connectionId: connection.id },
  profile: {
    name: HARNESS_INFO[connection.harness].name,
    harness: connection.harness,
    picture: null,
    captain: null,
  },
  target,
});

const identityChoice = (
  identity: AgentIdentity,
  harnessOf: (identity: AgentIdentity) => HarnessId | null
): AgentChoice => ({
  modes: ["assign"],
  agent: { _tag: "Identity", identityId: identity.id },
  profile: {
    name: identity.name,
    harness: harnessOf(identity),
    picture: picturePath(identity.picture),
    captain: null,
  },
  target: null,
});

export const makeAgentChoices = Effect.gen(function* () {
  const connections = yield* Connections;
  const captains = yield* RunCaptains;
  const identities = yield* AgentIdentities;

  const captainChoices = (member: Member, connection: Connection) =>
    Effect.map(
      Effect.forEach(
        connection.targets,
        (target) =>
          captains.list(member, connection.id, target.id).pipe(
            Effect.orElseSucceed(() => []),
            Effect.map((found) =>
              found.map(
                ({ id, name, avatar, crew }): AgentChoice => ({
                  modes:
                    connection.harness === "capy" && connection.status === "ok"
                      ? ["assign", "inform", "start"]
                      : ["assign"],
                  agent: {
                    _tag: "Captain",
                    connectionId: connection.id,
                    captainId: id,
                  },
                  profile: {
                    name,
                    harness: connection.harness,
                    picture: null,
                    captain: { id, name, avatar, crew },
                  },
                  target,
                })
              )
            )
          ),
        { concurrency: CAPTAIN_CONCURRENCY }
      ),
      (found) => found.flat()
    );

  const choicesFor = (member: Member, connection: Connection) => {
    const info = HARNESS_INFO[connection.harness];
    if (info.captains) {
      return captainChoices(member, connection);
    }
    return Effect.succeed(
      info.targetLabel === "Project"
        ? connection.targets.map((target) =>
            connectionChoice(connection, target)
          )
        : [connectionChoice(connection, null)]
    );
  };

  return Effect.fn("AgentChoices.list")(function* (member: Member) {
    const [owned, people] = yield* Effect.all(
      [connections.list(member), identities.list(member)],
      { concurrency: 2 }
    );
    const usable = people.filter((identity) => identity.enabled);
    const byId = new Map(
      owned.map((connection) => [connection.id, connection])
    );
    const harnessOf = ({ fronts }: AgentIdentity) => {
      if (fronts._tag === "Harness") {
        return fronts.harness;
      }
      return fronts._tag === "Connection"
        ? (byId.get(fronts.connectionId)?.harness ?? null)
        : null;
    };
    const fronted = new Set(
      usable.flatMap(({ fronts }) => {
        if (fronts._tag === "Connection") {
          return [fronts.connectionId as string];
        }
        return fronts._tag === "Harness"
          ? owned
              .filter((connection) => connection.harness === fronts.harness)
              .map((connection) => connection.id as string)
          : [];
      })
    );
    const fromConnections = yield* Effect.forEach(
      owned.filter((connection) => !fronted.has(connection.id)),
      (connection) => choicesFor(member, connection),
      { concurrency: CAPTAIN_CONCURRENCY }
    );
    return [
      ...usable.map((identity) => identityChoice(identity, harnessOf)),
      ...fromConnections.flat(),
    ];
  });
});
