import { Effect, Option } from "effect";
import type { ImportApi } from "../import/import-api";
import type { SlackWeb } from "../transport/web-api";
import { signedInAs } from "./slack-account";

/* The Slack team this device can act in for an Avazal workspace, or why it can't. */
export const sessionTeam = (
  web: typeof SlackWeb.Service,
  api: typeof ImportApi.Service,
  workspaceId: string
): Effect.Effect<string, string> =>
  Effect.gen(function* () {
    const connections = yield* api.connections.pipe(Effect.option);
    if (Option.isNone(connections)) {
      return yield* Effect.fail("Avazal is unreachable");
    }
    const connection = connections.value.find(
      (candidate) => candidate.workspaceId === workspaceId
    );
    if (connection === undefined) {
      return yield* Effect.fail("no Slack connection on this device");
    }
    const sameAccount = yield* signedInAs(web, connection).pipe(Effect.option);
    if (Option.isNone(sameAccount)) {
      return yield* Effect.fail("no Slack session");
    }
    if (!sameAccount.value) {
      return yield* Effect.fail("signed in to Slack as someone else");
    }
    return connection.teamId;
  });
