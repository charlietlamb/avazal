import type { MailAccountId } from "@avazal/mail/account";
import { MailProvider, type ProviderError } from "@avazal/mail/mail-provider";
import { Cache, Context, Duration, Effect, Layer } from "effect";

export interface MailSignaturesShape {
  readonly signature: (
    accountId: MailAccountId
  ) => Effect.Effect<string | null, ProviderError>;
}

export class MailSignatures extends Context.Tag("@avazal/ai/MailSignatures")<
  MailSignatures,
  MailSignaturesShape
>() {}

const SIGNATURE_TTL = Duration.minutes(10);
const CACHED_ACCOUNTS = 10_000;

export const MailSignaturesLive = Layer.effect(
  MailSignatures,
  Effect.gen(function* () {
    const provider = yield* MailProvider;
    const cache = yield* Cache.make({
      capacity: CACHED_ACCOUNTS,
      timeToLive: SIGNATURE_TTL,
      lookup: (accountId: MailAccountId) =>
        provider.mailbox(accountId, "realtime").signature(),
    });

    return MailSignatures.of({
      signature: (accountId) =>
        cache.get(accountId).pipe(
          Effect.tapError(() => cache.invalidate(accountId)),
          Effect.withSpan("MailSignatures.signature"),
          Effect.annotateLogs({ accountId })
        ),
    });
  })
);
