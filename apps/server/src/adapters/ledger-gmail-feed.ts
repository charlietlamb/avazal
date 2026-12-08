import { GmailFeed } from "@avazal/ledger/sources/gmail/gmail-feed";
import {
  ReadyPages,
  ReadyPagesLive,
} from "@avazal/mail/repositories/sync/ready-pages";
import { Clock, Effect, Layer, Stream } from "effect";

export const LedgerGmailFeedLive = Layer.effect(
  GmailFeed,
  Effect.map(ReadyPages, (pages) =>
    GmailFeed.of({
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
    })
  )
).pipe(Layer.provide(ReadyPagesLive));
