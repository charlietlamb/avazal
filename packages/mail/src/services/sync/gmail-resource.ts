import { GMAIL_RESOURCE } from "@avazal/db/schema";
import {
  type SyncFleet,
  type SyncResource,
  SyncSignal,
  SyncState,
} from "@avazal/google-sync/domain/sync-resource";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import {
  Array as Arr,
  Chunk,
  Clock,
  DateTime,
  Duration,
  Effect,
  Option,
  Stream,
} from "effect";
import { isActive } from "../../domain/account";
import type { SyncCursor } from "../../domain/cursor";
import type { CursorExpired, ProviderUnavailable } from "../../domain/errors";
import {
  type LabelSnapshot,
  labelDrift,
  RECONCILED_LABELS,
  type ReconciledLabel,
  unstoredInAll,
} from "../../domain/label-drift";
import {
  type LabelChange,
  MailProvider,
  type PageRequest,
} from "../../ports/mail-provider";
import { MailAccounts } from "../../repositories/accounts/mail-accounts";
import {
  type AccountSyncState,
  MailStore,
} from "../../repositories/mail-store";
import { MailJobs } from "../mail-jobs";
import { newIdsFor } from "./new-ids";

const RESYNC_WINDOW = Duration.days(7);
const HYDRATE_BATCH = 100;

export interface GmailChanges {
  readonly deleted: readonly string[];
  readonly relabeled: readonly LabelChange[];
  readonly upserted: readonly string[];
}

type GmailError = AuthRevoked | RateLimited | Transient | ProviderUnavailable;

export type GmailDependencies =
  | MailStore
  | MailAccounts
  | MailProvider
  | MailJobs;

const listIds = (
  accountId: MailAccountId,
  filter: Pick<PageRequest, "after" | "label">
) =>
  Effect.gen(function* () {
    const mailbox = (yield* MailProvider).mailbox(accountId, "realtime");
    const ids = yield* Stream.paginateChunkEffect(
      undefined,
      (pageToken: string | undefined) =>
        mailbox
          .listPage({
            ...filter,
            pageSize: 500,
            includeSpamTrash: true,
            ...(pageToken ? { pageToken } : {}),
          })
          .pipe(
            Effect.map(
              (page) =>
                [
                  Chunk.fromIterable(page.providerMessageIds),
                  Option.fromNullable(page.nextPageToken),
                ] as const
            )
          )
    ).pipe(Stream.runCollect);
    return Chunk.toReadonlyArray(ids);
  });

const labelSnapshot = (accountId: MailAccountId, label: ReconciledLabel) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const inGmail = new Set(yield* listIds(accountId, { label }));
    const stored = yield* store.labelledProviderIds(accountId, label);
    const known = yield* store.storedProviderIds(accountId, [...inGmail]);
    return {
      label,
      inGmail,
      stored,
      storedWithout: new Set([...known].filter((id) => !stored.has(id))),
    } satisfies LabelSnapshot;
  });

const unreadCounts = (accountId: MailAccountId) =>
  Effect.gen(function* () {
    const provider = yield* MailProvider;
    const store = yield* MailStore;
    return yield* Effect.all({
      gmail: provider.mailbox(accountId, "realtime").inboxUnreadThreads(),
      avazal: store.inboxUnreadThreads(accountId),
    });
  });

const importUnstored = (account: AccountSyncState, ids: readonly string[]) =>
  Effect.gen(function* () {
    if (ids.length === 0) {
      return;
    }
    const headers = yield* (yield* MailProvider)
      .mailbox(account.accountId, "realtime")
      .fetchMessages(ids);
    yield* (yield* MailStore).applyChanges(
      account,
      {
        headers,
        relabeled: [],
        deleted: [],
        cursor: undefined,
        synced: "imported",
      },
      yield* newIdsFor(headers),
      yield* DateTime.nowAsDate
    );
    yield* enqueuePendingBodies(account.accountId);
  });

export const reconcileLabels = (
  account: AccountSyncState,
  onlyIfDrifted: boolean
) =>
  Effect.gen(function* () {
    if (onlyIfDrifted) {
      const counts = yield* unreadCounts(account.accountId);
      if (counts.gmail === counts.avazal) {
        return;
      }
      yield* Effect.logInfo("unread count drifted").pipe(
        Effect.annotateLogs(counts)
      );
    }
    const listedAt = yield* DateTime.nowAsDate;
    const snapshots = yield* Effect.forEach(RECONCILED_LABELS, (label) =>
      labelSnapshot(account.accountId, label)
    );
    const relabeled = labelDrift(snapshots, new Set());
    if (relabeled.length > 0) {
      yield* (yield* MailStore).applyChanges(
        account,
        {
          headers: [],
          relabeled,
          deleted: [],
          cursor: undefined,
          synced: "all",
        },
        [],
        listedAt
      );
    }
    const unstored = unstoredInAll(snapshots);
    yield* importUnstored(account, unstored);
    yield* Effect.logInfo("labels reconciled").pipe(
      Effect.annotateLogs({
        drift: relabeled.length,
        imported: unstored.length,
      })
    );
  });

export const enqueuePendingBodies = (accountId: MailAccountId) =>
  Effect.gen(function* () {
    const pending = yield* (yield* MailStore).pendingBodies(
      accountId,
      HYDRATE_BATCH
    );
    if (pending.length > 0) {
      yield* (yield* MailJobs).enqueue({
        _tag: "HydrateMessages",
        accountId,
        messageIds: pending,
      });
    }
  });

const syncPage = (
  changes: GmailChanges,
  cursor: SyncCursor,
  next?: string
) => ({
  changes,
  cursor: Option.some(cursor),
  next: Option.fromNullable(next),
  size:
    changes.upserted.length + changes.deleted.length + changes.relabeled.length,
});

/* Gmail's first sync is the backfill job, so no cursor means still backfilling. */
const stateOf = (account: AccountSyncState) => {
  if (!isActive(account.status)) {
    return Option.none();
  }
  if (account.cursor && account.backfillCompleted) {
    return Option.some(SyncState.Live({ cursor: account.cursor }));
  }
  return Option.some(
    SyncState.Backfilling({ cursor: Option.fromNullable(account.cursor) })
  );
};

export const gmailSignals =
  (account: AccountSyncState) => (signal: SyncSignal) =>
    Effect.gen(function* () {
      const mailboxes = yield* MailAccounts;
      const at = yield* DateTime.nowAsDate;
      yield* SyncSignal.$match(signal, {
        Revoked: () =>
          mailboxes.applySignal(account.accountId, { _tag: "AuthRevoked" }, at),
        Failed: ({ reason }) =>
          mailboxes.applySignal(
            account.accountId,
            { _tag: "SyncFailed", reason },
            at
          ),
        Succeeded: () =>
          account.status._tag === "Degraded" && account.backfillCompleted
            ? mailboxes.applySignal(
                account.accountId,
                { _tag: "SyncRecovered" },
                at
              )
            : Effect.void,
      });
    });

export const makeGmailResource = Effect.gen(function* () {
  const context = yield* Effect.context<GmailDependencies>();
  const store = yield* MailStore;
  const provider = yield* MailProvider;

  return (
    account: AccountSyncState
  ): SyncResource<SyncCursor, GmailChanges, GmailError, CursorExpired> => {
    const mailbox = provider.mailbox(account.accountId, "realtime");
    return {
      resource: GMAIL_RESOURCE,
      state: Effect.succeed(stateOf(account)),
      incremental: (cursor, pageToken) =>
        Effect.map(
          mailbox.pullChanges(cursor, Option.getOrUndefined(pageToken)),
          (changes) => syncPage(changes, changes.cursor, changes.next)
        ),
      full: () =>
        Effect.gen(function* () {
          const { cursor } = yield* mailbox.profile();
          const after = new Date(
            (yield* Clock.currentTimeMillis) - Duration.toMillis(RESYNC_WINDOW)
          );
          const upserted = yield* listIds(account.accountId, { after });
          const listed = new Set(upserted);
          const stored = yield* store.recentProviderIds(
            account.accountId,
            after
          );
          const snapshots = yield* Effect.forEach(RECONCILED_LABELS, (label) =>
            labelSnapshot(account.accountId, label)
          );
          const deleted = stored.filter((id) => !listed.has(id));
          return syncPage(
            {
              upserted,
              deleted,
              relabeled: labelDrift(
                snapshots,
                new Set([...listed, ...deleted])
              ),
            },
            cursor
          );
        }).pipe(Effect.provide(context)),
      apply: ({ changes, cursor }) =>
        Effect.gen(function* () {
          const stored = yield* store.storedProviderIds(
            account.accountId,
            changes.relabeled.map((change) => change.providerMessageId)
          );
          const [unknown, relabeled] = Arr.partition(
            changes.relabeled,
            (change) => stored.has(change.providerMessageId)
          );
          const headers = yield* mailbox.fetchMessages([
            ...changes.upserted,
            ...unknown.map((change) => change.providerMessageId),
          ]);
          yield* store.applyChanges(
            account,
            {
              headers,
              relabeled,
              deleted: changes.deleted,
              cursor: Option.getOrUndefined(cursor),
              synced: "all",
            },
            yield* newIdsFor(headers),
            yield* DateTime.nowAsDate
          );
          yield* enqueuePendingBodies(account.accountId);
        }).pipe(Effect.provide(context)),
      isCursorExpired: (error): error is CursorExpired =>
        error._tag === "CursorExpired",
      watch: Effect.gen(function* () {
        const watch = yield* mailbox.ensureWatch();
        yield* store.setWatchExpiry(
          account.accountId,
          watch.expiresAt,
          yield* DateTime.nowAsDate
        );
      }),
      stopWatch: mailbox.stopWatch(),
      signal: (signal) =>
        gmailSignals(account)(signal).pipe(Effect.provide(context)),
    };
  };
});

export const makeGmailFleet = Effect.gen(function* () {
  const store = yield* MailStore;
  const jobs = yield* MailJobs;
  const fleet: SyncFleet<MailAccountId, Transient> = {
    resource: GMAIL_RESOURCE,
    watchesDueBefore: store.watchesDueBefore,
    renew: (accountId) => jobs.enqueue({ _tag: "RenewWatch", accountId }),
    syncable: store.syncableAccounts,
    stalledBackfills: store.stalledBackfills,
    sync: (accountId) => jobs.enqueue({ _tag: "Sync", accountId }),
    backfill: (accountId) =>
      jobs.enqueue({ _tag: "BackfillPage", accountId, phase: "headers" }),
  };
  return fleet;
});
