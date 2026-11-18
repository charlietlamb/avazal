import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import { Effect, Option } from "effect";
import type { SlackWeb } from "../transport/web-api";
import { signedInAs } from "./slack-account";

export interface SessionConnections {
  readonly current: Effect.Effect<readonly SlackConnectionRef[], unknown>;
  readonly refresh: Effect.Effect<void>;
}

const connectionIn = (
  connections: SessionConnections["current"],
  workspaceId: string
) =>
  connections.pipe(
    Effect.orElseFail(() => "Avazal is unreachable"),
    Effect.flatMap((all) =>
      Option.match(
        Option.fromNullable(
          all.find((candidate) => candidate.workspaceId === workspaceId)
        ),
        {
          onNone: () => Effect.fail("no Slack connection on this device"),
          onSome: Effect.succeed,
        }
      )
    )
  );

/* The Slack team this device can act in for an Avazal workspace, or why it can't. */
export const sessionTeam = (
  web: typeof SlackWeb.Service,
  connections: SessionConnections,
  workspaceId: string
): Effect.Effect<string, string> =>
  Effect.gen(function* () {
    const connection = yield* connectionIn(
      connections.current,
      workspaceId
    ).pipe(
      Effect.orElse(() =>
        Effect.zipRight(
          connections.refresh,
          connectionIn(connections.current, workspaceId)
        )
      )
    );
    const sameAccount = yield* signedInAs(web, connection).pipe(Effect.option);
    if (Option.isNone(sameAccount)) {
      return yield* Effect.fail("no Slack session");
    }
    if (!sameAccount.value) {
      return yield* Effect.fail("signed in to Slack as someone else");
    }
    return connection.teamId;
  });
