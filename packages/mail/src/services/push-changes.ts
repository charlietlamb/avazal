import { Array as Arr, Clock, Effect } from "effect";
import type { MailAccountId } from "../domain/account";
import { ACTION_EFFECTS } from "../domain/thread-actions";
import { MailProvider } from "../ports/mail-provider";
import { MailStore } from "../repositories/mail-store";
import { MailJobs } from "./mail-jobs";

const PUSH_LIMIT = 5000;

export const pushChanges = (accountId: MailAccountId) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const mailbox = (yield* MailProvider).mailbox(accountId, "realtime");
    const changes = yield* store.unpushedChanges(accountId, PUSH_LIMIT);
    yield* Effect.forEach(
      Object.values(Arr.groupBy(changes, (change) => change.action)),
      (group) =>
        Effect.gen(function* () {
          yield* mailbox.modify(
            group.map((change) => change.providerMessageId),
            ACTION_EFFECTS[Arr.headNonEmpty(group).action].op
          );
          yield* store.markPushed(
            group,
            new Date(yield* Clock.currentTimeMillis)
          );
        }),
      { discard: true }
    );
    if (changes.length === PUSH_LIMIT) {
      yield* (yield* MailJobs).enqueue({ _tag: "PushChanges", accountId });
    }
    yield* Effect.logInfo("mailbox changes pushed").pipe(
      Effect.annotateLogs({ changes: changes.length })
    );
  });
