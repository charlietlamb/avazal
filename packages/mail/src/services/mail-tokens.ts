import { Connections } from "@avazal/auth/connections";
import { AuthRevoked, Transient } from "@avazal/google-sync/errors";
import {
  TOKEN_REFRESH_FAILED,
  tokenVerdict,
} from "@avazal/google-sync/sync-resource";
import { Clock, Context, Effect, Layer, type Redacted } from "effect";
import type { MailAccountId } from "../domain/account";
import { MailAccounts, type TokenSubject } from "../repositories/mail-accounts";

type TokenLookup = (
  accountId: MailAccountId
) => Effect.Effect<Redacted.Redacted<string>, AuthRevoked | Transient>;

export interface MailTokensShape {
  readonly accessToken: TokenLookup;
  readonly refreshAccessToken: TokenLookup;
}

export class MailTokens extends Context.Tag("@avazal/mail/MailTokens")<
  MailTokens,
  MailTokensShape
>() {}

export const MailTokensLive = Layer.effect(
  MailTokens,
  Effect.gen(function* () {
    const connections = yield* Connections;
    const mailboxes = yield* MailAccounts;

    const failed = (subject: TokenSubject) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const streak = yield* mailboxes.recordTokenFailure(
          subject.accountId,
          now
        );
        if (tokenVerdict(streak, now) === "Revoked") {
          yield* mailboxes.applySignal(
            subject.accountId,
            { _tag: "AuthRevoked" },
            now
          );
          return yield* new AuthRevoked();
        }
        yield* mailboxes.applySignal(
          subject.accountId,
          { _tag: "SyncFailed", reason: TOKEN_REFRESH_FAILED },
          now
        );
        return yield* new Transient({ reason: TOKEN_REFRESH_FAILED });
      });

    const lookup =
      (name: string, cached: boolean): TokenLookup =>
      (accountId) =>
        Effect.gen(function* () {
          const subject = yield* mailboxes.tokenSubject(accountId);
          if (!subject || subject.status._tag === "Disconnected") {
            return yield* new AuthRevoked();
          }
          const request =
            cached && subject.tokenFailures === 0
              ? connections.accessToken
              : connections.refreshAccessToken;
          const token = yield* request({
            userId: subject.userId,
            providerId: subject.providerId,
            accountId: subject.providerAccountId,
          }).pipe(
            Effect.catchTags({
              ConnectionNotFound: () => Effect.fail(new AuthRevoked()),
              TokenUnavailable: () => failed(subject),
            })
          );
          if (subject.tokenFailures > 0) {
            yield* mailboxes.clearTokenFailures(accountId);
          }
          return token;
        }).pipe(
          Effect.withSpan(`MailTokens.${name}`),
          Effect.annotateLogs({ accountId })
        );

    return MailTokens.of({
      accessToken: lookup("accessToken", true),
      refreshAccessToken: lookup("refreshAccessToken", false),
    });
  })
);
