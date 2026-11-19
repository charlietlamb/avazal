import { expect } from "bun:test";
import { MailAccountId } from "@avazal/schema/mail/events";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import { Transient } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Exit, Layer, PubSub, Ref, TestClock } from "effect";
import {
  MailProvider,
  type ProviderMailbox,
} from "../../src/ports/mail-provider";
import {
  MailboxReconnects,
  MailboxReconnectsLive,
} from "../../src/services/mailboxes/mailbox-reconnects";
import { SendAs, SendAsLive } from "../../src/services/outbox/send-as";

const ACCOUNT = MailAccountId.make("macc_sendas");

const aliasesFor = (signature: string): SendAsAliases => [
  {
    email: EmailAddress.make("olive@acme.test"),
    displayName: "Olive",
    isDefault: true,
    isPrimary: true,
    signature,
  },
];

const dieUnused = () => Effect.die("not used by SendAs");

const countingProvider = (
  calls: Ref.Ref<number>,
  failFirst: boolean
): typeof MailProvider.Service => ({
  mailbox: (): ProviderMailbox => ({
    sendAs: () =>
      Ref.updateAndGet(calls, (count) => count + 1).pipe(
        Effect.flatMap((count) =>
          failFirst && count === 1
            ? Effect.fail(new Transient({ reason: "gmail down" }))
            : Effect.succeed(aliasesFor(`v${count}`))
        )
      ),
    ensureWatch: dieUnused,
    fetchAttachment: dieUnused,
    fetchAttachments: dieUnused,
    fetchBodies: dieUnused,
    fetchMessages: dieUnused,
    findByMessageId: dieUnused,
    inboxUnreadThreads: dieUnused,
    listPage: dieUnused,
    modify: dieUnused,
    profile: dieUnused,
    pullChanges: dieUnused,
    revokeAccess: dieUnused,
    send: dieUnused,
    stopWatch: dieUnused,
  }),
});

const withSendAs = <A, E>(
  body: (
    calls: Ref.Ref<number>
  ) => Effect.Effect<A, E, SendAs | MailboxReconnects>,
  failFirst = false
) =>
  Effect.gen(function* () {
    const calls = yield* Ref.make(0);
    return yield* body(calls).pipe(
      Effect.provide(
        SendAsLive.pipe(
          Layer.provideMerge(MailboxReconnectsLive),
          Layer.provide(
            Layer.succeed(MailProvider, countingProvider(calls, failFirst))
          )
        )
      )
    );
  });

const signatureOf = (aliases: SendAsAliases) => aliases[0].signature;

it.effect("caches aliases per account until the TTL passes", () =>
  withSendAs((calls) =>
    Effect.gen(function* () {
      const sendAs = yield* SendAs;
      const first = yield* sendAs.aliases(ACCOUNT);
      const cached = yield* sendAs.aliases(ACCOUNT);
      yield* TestClock.adjust(Duration.minutes(11));
      const expired = yield* sendAs.aliases(ACCOUNT);

      expect([first, cached, expired].map(signatureOf)).toEqual([
        "v1",
        "v1",
        "v2",
      ]);
      expect(yield* Ref.get(calls)).toBe(2);
    })
  )
);

it.effect("a reconnect invalidates the account's aliases", () =>
  withSendAs((calls) =>
    Effect.gen(function* () {
      const sendAs = yield* SendAs;
      const reconnects = yield* MailboxReconnects;
      yield* sendAs.aliases(ACCOUNT);
      yield* PubSub.publish(reconnects, ACCOUNT);
      yield* Effect.yieldNow().pipe(Effect.repeatN(10));
      const after = yield* sendAs.aliases(ACCOUNT);

      expect(signatureOf(after)).toBe("v2");
      expect(yield* Ref.get(calls)).toBe(2);
    })
  )
);

it.effect("does not cache a provider failure", () =>
  withSendAs(
    () =>
      Effect.gen(function* () {
        const sendAs = yield* SendAs;
        const failed = yield* Effect.exit(sendAs.aliases(ACCOUNT));
        const retried = yield* sendAs.aliases(ACCOUNT);

        expect(Exit.isFailure(failed)).toBe(true);
        expect(signatureOf(retried)).toBe("v2");
      }),
    true
  )
);
