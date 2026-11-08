import type { MailAccountId } from "@avazal/schema/mail/events";
import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import {
  Cache,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  PubSub,
  Queue,
} from "effect";
import { MailProvider, type ProviderError } from "../../ports/mail-provider";
import { MailboxReconnects } from "../mailboxes/mailbox-reconnects";

export interface SendAsShape {
  readonly aliases: (
    accountId: MailAccountId
  ) => Effect.Effect<SendAsAliases, ProviderError>;
}

export class SendAs extends Context.Tag("@avazal/mail/SendAs")<
  SendAs,
  SendAsShape
>() {}

const CACHED_ACCOUNTS = 10_000;

const ttl = Config.duration("MAIL_SEND_AS_TTL").pipe(
  Config.withDefault(Duration.minutes(10))
);

const makeSendAs = Effect.gen(function* () {
  const provider = yield* MailProvider;
  const reconnects = yield* MailboxReconnects;
  const timeToLive = yield* ttl;
  const cache = yield* Cache.make({
    capacity: CACHED_ACCOUNTS,
    timeToLive,
    lookup: (accountId: MailAccountId) =>
      provider.mailbox(accountId, "realtime").sendAs(),
  });

  const reconnected = yield* PubSub.subscribe(reconnects);
  yield* Queue.take(reconnected).pipe(
    Effect.flatMap((accountId) =>
      cache
        .invalidate(accountId)
        .pipe(
          Effect.zipRight(Effect.logDebug("send-as cache invalidated")),
          Effect.annotateLogs({ accountId })
        )
    ),
    Effect.forever,
    Effect.forkScoped
  );

  const aliases = Effect.fn("SendAs.aliases")(
    (accountId: MailAccountId) =>
      cache
        .get(accountId)
        .pipe(Effect.tapError(() => cache.invalidate(accountId))),
    (effect, accountId) => Effect.annotateLogs(effect, { accountId })
  );

  return SendAs.of({ aliases });
});

export const SendAsLive = Layer.scoped(SendAs, makeSendAs);
