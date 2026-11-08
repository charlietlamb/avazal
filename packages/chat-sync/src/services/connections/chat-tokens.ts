import { Connections } from "@avazal/auth/connections/connections";
import type { ChatProviderShape } from "@avazal/chat/ports/chat-provider";
import { Database } from "@avazal/db/client";
import { account, chatAccount } from "@avazal/db/schema";
import type { ChatAccountId } from "@avazal/schema/chat/ids";
import { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Redacted } from "effect";

export interface ChatTokensShape {
  readonly accessToken: (
    accountId: ChatAccountId
  ) => Effect.Effect<Redacted.Redacted<string>, AuthRevoked | Transient>;
}

export class ChatTokens extends Context.Tag("@avazal/chat-sync/ChatTokens")<
  ChatTokens,
  ChatTokensShape
>() {}

const makeChatTokens = Effect.gen(function* () {
  const db = yield* Database;
  const connections = yield* Connections;
  const accessToken = (accountId: ChatAccountId) =>
    Effect.gen(function* () {
      const [subject] = yield* Effect.promise(() =>
        db
          .select({
            status: chatAccount.status,
            userId: account.userId,
            providerId: account.providerId,
            providerAccountId: account.accountId,
          })
          .from(chatAccount)
          .innerJoin(account, eq(account.id, chatAccount.authAccountId))
          .where(eq(chatAccount.id, accountId))
      );
      if (subject === undefined || subject.status === "revoked") {
        return yield* new AuthRevoked();
      }
      return yield* connections
        .accessToken({
          userId: subject.userId,
          providerId: subject.providerId,
          accountId: subject.providerAccountId,
        })
        .pipe(
          Effect.catchTags({
            ConnectionNotFound: () => Effect.fail(new AuthRevoked()),
            TokenUnavailable: (error) =>
              Effect.fail(new Transient({ reason: error.reason })),
          })
        );
    }).pipe(
      Effect.withSpan("ChatTokens.accessToken"),
      Effect.annotateLogs({ accountId })
    );
  return ChatTokens.of({ accessToken });
});

export const ChatTokensLive = Layer.effect(ChatTokens, makeChatTokens);

export const providerToken = (
  tokens: ChatTokensShape,
  provider: ChatProviderShape,
  accountId: ChatAccountId
) =>
  provider.tokenless
    ? Effect.succeed(Redacted.make(""))
    : tokens.accessToken(accountId);
