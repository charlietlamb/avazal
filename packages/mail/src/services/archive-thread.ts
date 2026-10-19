import { Clock, Context, Effect, Layer } from "effect";
import { MailProvider, type ProviderError } from "../ports/mail-provider";
import { MailStore } from "../repositories/mail-store";

export interface ArchiveThreadShape {
  readonly archive: (
    organizationId: string,
    threadId: string
  ) => Effect.Effect<boolean, ProviderError>;
}

export class ArchiveThread extends Context.Tag("@avazal/mail/ArchiveThread")<
  ArchiveThread,
  ArchiveThreadShape
>() {}

export const ArchiveThreadLive = Layer.effect(
  ArchiveThread,
  Effect.gen(function* () {
    const store = yield* MailStore;
    const provider = yield* MailProvider;

    return ArchiveThread.of({
      archive: (organizationId, threadId) =>
        Effect.gen(function* () {
          const thread = yield* store.inboxThread(organizationId, threadId);
          if (thread === undefined) {
            return false;
          }
          const mailbox = provider.mailbox(thread.accountId, "realtime");
          yield* Effect.forEach(thread.inboxMessageIds, (providerMessageId) =>
            mailbox.modify(providerMessageId, "archive")
          );
          yield* store.markArchived(
            thread,
            new Date(yield* Clock.currentTimeMillis)
          );
          return true;
        }).pipe(
          Effect.withSpan("ArchiveThread.archive"),
          Effect.annotateLogs({ organizationId, threadId })
        ),
    });
  })
);
