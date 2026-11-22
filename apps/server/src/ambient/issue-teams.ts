import { IssueTeams } from "@avazal/ambient/ports/issue-teams";
import { LinearProvider } from "@avazal/linear/linear-provider";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import { Cache, Duration, Effect, Layer, Option } from "effect";

const TEAMS_TTL = Duration.minutes(10);

export const IssueTeamsLive = Layer.effect(
  IssueTeams,
  Effect.gen(function* () {
    const connections = yield* LinearConnections;
    const linear = yield* LinearProvider;
    const teams = yield* Cache.make({
      capacity: 1000,
      timeToLive: TEAMS_TTL,
      lookup: (organizationId: string) =>
        connections.access(organizationId).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: ({ token, workspace }) =>
                Effect.map(linear.teams(token), (found) =>
                  Option.some({
                    workspace: workspace.urlKey,
                    keys: new Set(found.map(({ key }) => key)),
                  })
                ),
            })
          ),
          Effect.catchAll(() => Effect.succeedNone)
        ),
    });
    return IssueTeams.of({
      of: (organizationId) =>
        teams.get(organizationId).pipe(Effect.withSpan("IssueTeams.of")),
    });
  })
);
