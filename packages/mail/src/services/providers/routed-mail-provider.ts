import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { eq } from "drizzle-orm";
import { Cache, Duration, Effect, Layer } from "effect";
import { ProviderUnavailable } from "../../domain/errors";
import {
  MailProvider,
  type MailProviderShape,
  type Priority,
  type ProviderMailbox,
} from "../../ports/mail-provider";

const CACHED_ACCOUNTS = 10_000;
const PROVIDER_TTL = Duration.hours(1);

type Providers = Readonly<Record<string, MailProviderShape>>;

const unavailable = (provider: string) =>
  Effect.fail(new ProviderUnavailable({ provider }));

const mailboxVia = (
  resolve: Effect.Effect<ProviderMailbox, ProviderUnavailable>
): ProviderMailbox => {
  const via = <K extends keyof ProviderMailbox>(key: K) =>
    ((...args: readonly unknown[]) =>
      Effect.flatMap(resolve, (mailbox) =>
        (
          mailbox[key] as (
            ...input: readonly unknown[]
          ) => Effect.Effect<unknown, unknown>
        )(...args)
      )) as unknown as ProviderMailbox[K];
  return {
    ensureWatch: via("ensureWatch"),
    fetchAttachment: via("fetchAttachment"),
    fetchAttachments: via("fetchAttachments"),
    fetchBodies: via("fetchBodies"),
    fetchMessages: via("fetchMessages"),
    findByMessageId: via("findByMessageId"),
    inboxUnreadThreads: via("inboxUnreadThreads"),
    listPage: via("listPage"),
    modify: via("modify"),
    profile: via("profile"),
    pullChanges: via("pullChanges"),
    revokeAccess: via("revokeAccess"),
    send: via("send"),
    sendAs: via("sendAs"),
    stopWatch: via("stopWatch"),
  };
};

export const RoutedMailProvider = <E, R>(
  providers: Effect.Effect<Providers, E, R>
) =>
  Layer.effect(
    MailProvider,
    Effect.gen(function* () {
      const db = yield* Database;
      const registered = yield* providers;
      const providerOf = yield* Cache.make({
        capacity: CACHED_ACCOUNTS,
        timeToLive: PROVIDER_TTL,
        lookup: (accountId: MailAccountId) =>
          Effect.promise(() =>
            db
              .select({ provider: mailAccount.provider })
              .from(mailAccount)
              .where(eq(mailAccount.id, accountId))
          ).pipe(Effect.map(([row]) => row?.provider)),
      });

      const resolve = (accountId: MailAccountId, priority: Priority) =>
        Effect.gen(function* () {
          const provider = yield* providerOf.get(accountId);
          const registeredProvider =
            provider === undefined ? undefined : registered[provider];
          if (provider === undefined || registeredProvider === undefined) {
            yield* providerOf.invalidate(accountId);
            return yield* unavailable(provider ?? "unknown");
          }
          return registeredProvider.mailbox(accountId, priority);
        }).pipe(Effect.annotateLogs({ accountId }));

      return MailProvider.of({
        mailbox: (accountId, priority) =>
          mailboxVia(resolve(accountId, priority)),
      });
    })
  );
