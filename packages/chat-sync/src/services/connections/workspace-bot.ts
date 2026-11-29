import { Connections } from "@avazal/auth/connections/connections";
import { ChatProviders } from "@avazal/chat/ports/chat-provider";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { Effect, Option } from "effect";

export const makeWorkspaceBot = Effect.gen(function* () {
  const grants = yield* ChatBotGrants;
  const connections = yield* Connections;
  const providers = yield* ChatProviders;

  const access = (authAccountId: string) =>
    Effect.gen(function* () {
      const credential = yield* grants.credentialOf(authAccountId);
      if (Option.isNone(credential)) {
        return Option.none();
      }
      const slack = yield* providers.forProvider("slack");
      const token = yield* connections.accessToken({
        userId: credential.value.userId,
        providerId: credential.value.providerId,
        accountId: credential.value.providerAccountId,
      });
      return Option.some({ slack, token });
    });

  const inspect = Effect.fn("WorkspaceBot.inspect")(
    function* (authAccountId: string) {
      const found = yield* access(authAccountId);
      if (Option.isNone(found) || found.value.slack.inspectBot === undefined) {
        return;
      }
      const inspection = yield* found.value.slack.inspectBot(found.value.token);
      yield* grants.refresh(authAccountId, inspection);
      yield* Effect.logInfo("bot grant inspected").pipe(
        Effect.annotateLogs({ scopes: inspection.scopes.length })
      );
    },
    (effect, authAccountId) =>
      effect.pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("the bot grant was not inspected", error)
        ),
        Effect.annotateLogs({ authAccountId })
      )
  );

  const session = Effect.fn("WorkspaceBot.session")(function* (
    workspaceId: string
  ) {
    const bot = yield* grants.botOf(workspaceId);
    if (Option.isNone(bot)) {
      return Option.none();
    }
    const found = yield* access(bot.value.authAccountId);
    return Option.map(found, ({ slack, token }) => slack.session(token));
  });

  return { inspect, session };
});
