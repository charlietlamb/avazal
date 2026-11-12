import { Connections } from "@avazal/auth/connections/connections";
import { Rejected } from "@avazal/chat/domain/errors";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import type { Viewer } from "@avazal/chat/repositories/db/viewer";
import { Effect, Option } from "effect";

const missingBot = () =>
  new Rejected({
    reason: "Install Slack Connect for this workspace to continue",
    recovery: "installSlackConnect",
  });

export const makeBotCredentials = Effect.gen(function* () {
  const grants = yield* ChatBotGrants;
  const connections = yield* Connections;
  return Effect.fn("BotCredentials.find")(function* (viewer: Viewer) {
    const stored = yield* grants.find(viewer);
    if (Option.isNone(stored)) {
      return yield* missingBot();
    }
    const grant = stored.value;
    const token = yield* connections
      .accessToken({
        userId: grant.userId,
        providerId: grant.providerId,
        accountId: grant.providerAccountId,
      })
      .pipe(
        Effect.mapError((error) =>
          error._tag === "ConnectionNotFound"
            ? new Rejected({
                reason: "Reconnect Slack Connect for this workspace",
                recovery: "reconnectSlackConnect",
              })
            : new Rejected({
                reason:
                  "Could not retrieve Slack Connect access. Refresh to try again.",
              })
        )
      );
    return { grant, token };
  });
});
