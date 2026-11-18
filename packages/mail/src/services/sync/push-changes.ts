import { Array as Arr, DateTime, Effect, Option } from "effect";
import { ACTION_EFFECTS } from "../../domain/thread-actions";
import { MailProvider } from "../../ports/mail-provider";
import {
  type AccountSyncState,
  MailStore,
} from "../../repositories/mail-store";
import type { PendingChange } from "../../repositories/sync/pending-changes";
import { MailJobs } from "../mail-jobs";
import { newIdsFor } from "./new-ids";

const PUSH_LIMIT = 5000;

const restoreFromProvider = (
  account: AccountSyncState,
  group: Arr.NonEmptyReadonlyArray<PendingChange>,
  reason: string
) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const mailbox = (yield* MailProvider).mailbox(
      account.accountId,
      "realtime"
    );
    const headers = yield* mailbox.fetchMessages(
      group.map((change) => change.providerMessageId)
    );
    const now = yield* DateTime.nowAsDate;
    yield* store.dropChanges(account, group, now);
    yield* store.applyChanges(
      account,
      {
        headers,
        relabeled: [],
        deleted: [],
        cursor: undefined,
        synced: "all",
      },
      yield* newIdsFor(headers),
      now
    );
    yield* Effect.logWarning("provider rejected change, restored").pipe(
      Effect.annotateLogs({
        action: Arr.headNonEmpty(group).action,
        changes: group.length,
        reason,
      })
    );
  });

const pushGroup = (
  account: AccountSyncState,
  group: Arr.NonEmptyReadonlyArray<PendingChange>
) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const mailbox = (yield* MailProvider).mailbox(
      account.accountId,
      "realtime"
    );
    yield* mailbox.modify(
      group.map((change) => change.providerMessageId),
      ACTION_EFFECTS[Arr.headNonEmpty(group).action].op
    );
    yield* store.markPushed(group, yield* DateTime.nowAsDate);
  }).pipe(
    Effect.catchTag("Rejected", ({ reason }) =>
      restoreFromProvider(account, group, reason)
    )
  );

export const pushChanges = (account: AccountSyncState) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const changes = yield* store.unpushedChanges(account.accountId, PUSH_LIMIT);
    const [failures] = yield* Effect.partition(
      Object.values(Arr.groupBy(changes, (change) => change.action)),
      (group) => pushGroup(account, group)
    );
    if (changes.length === PUSH_LIMIT) {
      yield* (yield* MailJobs).enqueue({
        _tag: "PushChanges",
        accountId: account.accountId,
      });
    }
    yield* Effect.logInfo("mailbox changes pushed").pipe(
      Effect.annotateLogs({
        changes: changes.length,
        failedGroups: failures.length,
      })
    );
    const failure = Arr.head(failures);
    if (Option.isSome(failure)) {
      return yield* Effect.fail(failure.value);
    }
  });
