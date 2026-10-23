import { SecretBox } from "@avazal/auth/secret-box";
import { Transient } from "@avazal/google-sync/errors";
import { Array as Arr, Clock, Effect } from "effect";
import type { MailAccountId } from "../domain/account";
import type { MailMessageId } from "../domain/events";
import {
  DeliveryReports,
  type ReceivedDeliveryReport,
} from "../ports/delivery-reports";
import { MailProvider, type Priority } from "../ports/mail-provider";
import { ReadyMessages } from "../ports/ready-messages";
import { type AccountSyncState, MailStore } from "../repositories/mail-store";

const recordReports = (
  account: AccountSyncState,
  reports: readonly ReceivedDeliveryReport[]
) =>
  Effect.gen(function* () {
    if (reports.length === 0) {
      return;
    }
    yield* (yield* DeliveryReports).record(account, reports);
  }).pipe(
    Effect.catchAll((error) =>
      Effect.logWarning("delivery report record failed").pipe(
        Effect.annotateLogs({ reason: error.reason })
      )
    )
  );

const hydrateChunk = (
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
        deliveryReport: Effect.succeed(
          message.body.deliveryReport !== undefined
        ),
        attachments: Effect.succeed(message.body.files ?? []),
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
    yield* recordReports(
      account,
      known.flatMap(({ message, messageId }) =>
        message.body.deliveryReport === undefined
          ? []
          : [
              {
                reportMessageId: messageId,
                receivedAt: message.internalDate,
                inReplyTo: message.headers["in-reply-to"],
                entries: message.body.deliveryReport,
              },
            ]
      )
    );
    const fetchedIds = new Set(sealed.map((body) => body.messageId));
    const vanished = messageIds.filter((id) => !fetchedIds.has(id));
    if (vanished.length > 0) {
      yield* store.clearPendingBodies(account.accountId, vanished);
    }
    return ready;
  });

const HYDRATE_CHUNK = 20;

export const hydrate = (
  account: AccountSyncState,
  messageIds: readonly MailMessageId[],
  priority: Priority
) =>
  Effect.forEach(Arr.chunksOf(messageIds, HYDRATE_CHUNK), (chunk) =>
    hydrateChunk(account, chunk, priority)
  ).pipe(Effect.map(Arr.flatten));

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
