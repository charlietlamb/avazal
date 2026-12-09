import { Connections } from "@avazal/auth/connections/connections";
import {
  TOKEN_REFRESH_FAILED,
  tokenVerdict,
} from "@avazal/google-sync/domain/sync-resource";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { Context, DateTime, Effect, Layer, type Redacted } from "effect";
import type { GmailProfileGrant } from "../../ports/mail-provider";
import {
  MailAccounts,
  type TokenSubject,
} from "../../repositories/accounts/mail-accounts";

type TokenLookup = (
  accountId: MailAccountId
) => Effect.Effect<Redacted.Redacted<string>, AuthRevoked | Transient>;

export interface MailTokensShape {
  readonly accessToken: TokenLookup;
  readonly pinnedAccessToken: (
    grant: GmailProfileGrant
  ) => ReturnType<TokenLookup>;
  readonly refreshAccessToken: TokenLookup;
  readonly refreshToken: TokenLookup;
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
        const now = yield* DateTime.nowAsDate;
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

    const connectedSubject = (accountId: MailAccountId) =>
      Effect.flatMap(mailboxes.tokenSubject(accountId), (subject) =>
        !subject || subject.status._tag === "Disconnected"
          ? Effect.fail(new AuthRevoked())
          : Effect.succeed(subject)
      );

    const connectionOf = (subject: TokenSubject) => ({
      userId: subject.userId,
      providerId: subject.providerId,
      accountId: subject.providerAccountId,
    });

    const lookup =
      (name: string, cached: boolean): TokenLookup =>
      (accountId) =>
        Effect.gen(function* () {
          const subject = yield* connectedSubject(accountId);
          const request =
            cached && subject.tokenFailures === 0
              ? connections.accessToken
              : connections.refreshAccessToken;
          const token = yield* request(connectionOf(subject)).pipe(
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

    const refreshToken: TokenLookup = (accountId) =>
      connectedSubject(accountId).pipe(
        Effect.flatMap((subject) =>
          connections.refreshToken(connectionOf(subject))
        ),
        Effect.catchTags({
          ConnectionNotFound: () => Effect.fail(new AuthRevoked()),
          TokenUnavailable: ({ reason }) =>
            Effect.fail(new Transient({ reason })),
        }),
        Effect.withSpan("MailTokens.refreshToken"),
        Effect.annotateLogs({ accountId })
      );

    return MailTokens.of({
      pinnedAccessToken: ({ ref, pin }) =>
        connections.accessToken(ref, pin).pipe(
          Effect.catchTags({
            ConnectionNotFound: () => Effect.fail(new AuthRevoked()),
            TokenUnavailable: () =>
              Effect.fail(new Transient({ reason: TOKEN_REFRESH_FAILED })),
          })
        ),
      accessToken: lookup("accessToken", true),
      refreshAccessToken: lookup("refreshAccessToken", false),
      refreshToken,
    });
  })
);
