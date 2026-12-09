import { GmailFeed } from "@avazal/ledger/sources/gmail/gmail-feed";
import {
  ReadyPages,
  ReadyPagesLive,
} from "@avazal/mail/repositories/sync/ready-pages";
import { readGmailArmBoundary } from "@avazal/mail/services/mailboxes/gmail-arm-boundary";
import { MailAccountId } from "@avazal/schema/mail/events";
import { Clock, Effect, Layer, Option, Schema, Stream } from "effect";

export const LedgerGmailFeedLive = Layer.effect(
  GmailFeed,
  Effect.gen(function* () {
    const pages = yield* ReadyPages;
    const runtime =
      yield* Effect.runtime<
        Effect.Effect.Context<ReturnType<typeof readGmailArmBoundary>>
      >();
    return GmailFeed.of({
      arm: ({ orgId, userId, mailboxId }) => {
        const parsed = Schema.decodeUnknownOption(MailAccountId)(mailboxId);
        if (Option.isNone(parsed)) {
          return Effect.succeed(undefined);
        }
        return readGmailArmBoundary(
          { organizationId: orgId, userId },
          parsed.value
        ).pipe(
          Effect.map(
            (arm) =>
              arm && {
                mailboxId: arm.accountId,
                userId: arm.userId,
                email: arm.email,
                oauthId: arm.oauthId,
                grantGeneration: arm.grantGeneration,
                credentialVersion: arm.credentialVersion,
                historyId: arm.historyId.toString(),
                notBefore: arm.notBefore.toISOString(),
              }
          ),
          Effect.catchAll(() => Effect.succeed(undefined)),
          Effect.provide(runtime)
        );
      },
      mailboxes: pages.mailboxes,
      page: ({ mailboxId, ...request }) =>
        Clock.currentTimeMillis.pipe(
          Effect.flatMap((now) =>
            pages.page({
              ...request,
              accountId: mailboxId,
              now: new Date(now),
            })
          )
        ),
      changed: Stream.never,
    });
  })
).pipe(Layer.provide(ReadyPagesLive));
