import { Connections } from "@avazal/agents/repositories/connections";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { RunCaptains } from "@avazal/agents/services/run-captains";
import { RunImports } from "@avazal/agents/services/run-imports";
import { linkedRunId } from "@avazal/agents/services/run-links";
import { AgentIdentities } from "@avazal/auth/repositories/agent-identities";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import {
  type AgentIdentity,
  picturePath,
} from "@avazal/schema/agents/identity";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Member } from "@avazal/schema/principal";
import {
  type AgentChoice,
  RUN_AGENT_STATES,
} from "@avazal/schema/tasks/agent-claim";
import { Effect, Fiber } from "effect";

const CAPTAIN_CONCURRENCY = 4;

const DISCOVERY_WAIT = "2 seconds";

const startable = (connection: Connection) =>
  connection.harness === "capy" && connection.status === "ok";

const connectionChoice = (
  connection: Connection,
  target: Target | null
): AgentChoice => ({
  modes: startable(connection) ? ["assign", "start"] : ["assign"],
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

const threadChoice = (connection: Connection, run: RunView): AgentChoice => ({
  modes: ["assign"],
  thread: {
    id: run.id,
    title: run.title,
    state: RUN_AGENT_STATES[run.state],
  },
  agent:
    run.captain === undefined
      ? { _tag: "Harness", connectionId: connection.id }
      : {
          _tag: "Captain",
          connectionId: connection.id,
          captainId: run.captain.id,
        },
  profile: {
    name: run.captain?.name ?? HARNESS_INFO[connection.harness].name,
    harness: connection.harness,
    picture: null,
    captain: run.captain ?? null,
  },
  target: run.target,
});

export const makeAgentChoices = Effect.gen(function* () {
  const connections = yield* Connections;
  const captains = yield* RunCaptains;
  const identities = yield* AgentIdentities;
  const store = yield* RunStore;
  const imports = yield* RunImports;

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
                  modes: startable(connection)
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
            ),
            Effect.map((found) => [
              connectionChoice(connection, target),
              ...found,
            ])
          ),
        { concurrency: CAPTAIN_CONCURRENCY }
      ),
      (found) => found.flat()
    );

  const threadChoices = (
    runs: readonly RunView[],
    byId: ReadonlyMap<string, Connection>,
    captainRuns: ReadonlySet<string>
  ) =>
    runs
      .toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .flatMap((run) => {
        const connection =
          run.connectionId === null ? undefined : byId.get(run.connectionId);
        return connection === undefined || captainRuns.has(run.id)
          ? []
          : [threadChoice(connection, run)];
      });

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
    const discovery = yield* Effect.forkDaemon(imports.discover(member));
    const [fromConnections, runs] = yield* Effect.all(
      [
        Effect.map(
          Effect.forEach(
            owned.filter((connection) => !fronted.has(connection.id)),
            (connection) => choicesFor(member, connection),
            { concurrency: CAPTAIN_CONCURRENCY }
          ),
          (found) => found.flat()
        ),
        Fiber.await(discovery).pipe(
          Effect.timeout(DISCOVERY_WAIT),
          Effect.ignore,
          Effect.zipRight(store.list(member))
        ),
      ],
      { concurrency: 2 }
    );
    const captainRuns = new Set(
      fromConnections.flatMap(({ agent }) => {
        if (agent._tag !== "Captain") {
          return [];
        }
        const connection = byId.get(agent.connectionId);
        return connection === undefined
          ? []
          : [
              linkedRunId(
                member.organizationId,
                connection.harness,
                agent.captainId
              ),
            ];
      })
    );
    return [
      ...usable.map((identity) => identityChoice(identity, harnessOf)),
      ...fromConnections,
      ...threadChoices(runs, byId, captainRuns),
    ];
  });
});
