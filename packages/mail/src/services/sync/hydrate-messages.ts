import type { MailAccountId, MailMessageId } from "@avazal/schema/mail/events";
import { Array as Arr, DateTime, Effect } from "effect";
import { MailProvider, type Priority } from "../../ports/mail-provider";
import { ReadyMessages } from "../../ports/ready-messages";
import {
  type AccountSyncState,
  MailStore,
} from "../../repositories/mail-store";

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
    const bodies = known.map(({ message, messageId }) => ({
      messageId,
      attachments: message.body.files ?? [],
      text: message.body.text,
      html: message.body.html ?? null,
    }));
    const ready = yield* store.storeBodies(
      account,
      bodies,
      yield* DateTime.nowAsDate
    );
    const fetchedIds = new Set(bodies.map((body) => body.messageId));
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
