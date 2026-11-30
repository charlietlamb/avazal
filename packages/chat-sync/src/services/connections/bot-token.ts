import { Connections } from "@avazal/auth/connections/connections";
import { Rejected } from "@avazal/chat/domain/errors";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import type { Viewer } from "@avazal/chat/repositories/db/viewer";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Effect, Option } from "effect";

type StoredGrant = Effect.Effect.Success<
  ReturnType<ChatBotGrants["Type"]["find"]>
>;

const missingBot = () =>
  new Rejected({
    reason: "Install Slack Connect for this workspace to continue",
    recovery: "installSlackConnect",
  });

const makeCredentials = Effect.gen(function* () {
  const grants = yield* ChatBotGrants;
  const connections = yield* Connections;
  const credentialsOf = (stored: StoredGrant) =>
    Effect.gen(function* () {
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
  return { grants, credentialsOf };
});

export const makeBotCredentials = Effect.map(
  makeCredentials,
  ({ grants, credentialsOf }) =>
    Effect.fn("BotCredentials.find")(function* (viewer: Viewer) {
      return yield* credentialsOf(yield* grants.find(viewer));
    })
);

export const makeWorkspaceBotCredentials = Effect.map(
  makeCredentials,
  ({ grants, credentialsOf }) =>
    Effect.fn("BotCredentials.forWorkspace")(function* (
      workspaceId: ChatWorkspaceId
    ) {
      return yield* credentialsOf(yield* grants.forWorkspace(workspaceId));
    })
);
