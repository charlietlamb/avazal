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
  const via = <A, E>(run: (mailbox: ProviderMailbox) => Effect.Effect<A, E>) =>
    Effect.flatMap(resolve, run);
  return {
    ensureWatch: () => via((mailbox) => mailbox.ensureWatch()),
    fetchAttachment: (id, index) =>
      via((mailbox) => mailbox.fetchAttachment(id, index)),
    fetchAttachments: (id) => via((mailbox) => mailbox.fetchAttachments(id)),
    fetchBodies: (ids) => via((mailbox) => mailbox.fetchBodies(ids)),
    fetchMessages: (ids) => via((mailbox) => mailbox.fetchMessages(ids)),
    findByMessageId: (id) => via((mailbox) => mailbox.findByMessageId(id)),
    listPage: (request) => via((mailbox) => mailbox.listPage(request)),
    modify: (ids, op) => via((mailbox) => mailbox.modify(ids, op)),
    profile: (grant) => via((mailbox) => mailbox.profile(grant)),
    pullChanges: (cursor, token) =>
      via((mailbox) => mailbox.pullChanges(cursor, token)),
    revokeAccess: () => via((mailbox) => mailbox.revokeAccess()),
    send: (email) => via((mailbox) => mailbox.send(email)),
    sendAs: () => via((mailbox) => mailbox.sendAs()),
    stopWatch: () => via((mailbox) => mailbox.stopWatch()),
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
