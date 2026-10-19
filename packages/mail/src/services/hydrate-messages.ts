import { SecretBox } from "@avazal/auth/secret-box";
import { Clock, Effect } from "effect";
import type { MailAccountId } from "../domain/account";
import { Transient } from "../domain/errors";
import type { MailMessageId } from "../domain/events";
import { MailProvider, type Priority } from "../ports/mail-provider";
import { ReadyMessages } from "../ports/ready-messages";
import { type AccountSyncState, MailStore } from "../repositories/mail-store";

export const hydrate = (
  account: AccountSyncState,
  messageIds: readonly MailMessageId[],
  priority: Priority
) =>
  Effect.gen(function* () {
    if (messageIds.length === 0) {
      return [];
    }
    const store = yield* MailStore;
    const box = yield* SecretBox;
    const mailbox = (yield* MailProvider).mailbox(account.accountId, priority);
    const refs = yield* store.providerIds(account.accountId, messageIds);
    const idByProvider = new Map(
      refs.map((ref) => [ref.providerMessageId, ref.id])
    );
    const fetched = yield* mailbox.fetchBodies(
      refs.map((ref) => ref.providerMessageId)
    );
    const known = fetched.flatMap((message) => {
      const messageId = idByProvider.get(message.providerMessageId);
      return messageId === undefined ? [] : [{ message, messageId }];
    });
    const sealed = yield* Effect.forEach(known, ({ message, messageId }) =>
      Effect.all({
        messageId: Effect.succeed(messageId),
        sealedText: box.seal(message.body.text),
        sealedHtml:
          message.body.html === undefined
            ? Effect.succeed(null)
            : box.seal(message.body.html),
      })
    ).pipe(Effect.mapError((error) => new Transient({ reason: error.reason })));
    const ready = yield* store.storeBodies(
      account,
      sealed,
      new Date(yield* Clock.currentTimeMillis)
    );
    const fetchedIds = new Set(sealed.map((body) => body.messageId));
    const vanished = messageIds.filter((id) => !fetchedIds.has(id));
    if (vanished.length > 0) {
      yield* store.clearPendingBodies(account.accountId, vanished);
    }
    return ready;
  });

export const notifyReady = (
  accountId: MailAccountId,
  ready: readonly MailMessageId[],
  priority: Priority
) =>
  Effect.gen(function* () {
    if (ready.length === 0) {
      return;
    }
    yield* (yield* ReadyMessages).notify(accountId, ready, priority);
  }).pipe(
    Effect.catchAll((error) =>
      Effect.logWarning("ready notify failed, sweep will retry").pipe(
        Effect.annotateLogs({ reason: error.reason })
      )
    )
  );
