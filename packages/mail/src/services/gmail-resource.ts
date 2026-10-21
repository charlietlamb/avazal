import type { SecretBox } from "@avazal/auth/secret-box";
import { GMAIL_RESOURCE } from "@avazal/db/schema";
import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import {
  type SyncFleet,
  type SyncResource,
  SyncSignal,
  SyncState,
} from "@avazal/google-sync/sync-resource";
import {
  Chunk,
  Clock,
  DateTime,
  Duration,
  Effect,
  Option,
  Stream,
} from "effect";
import type { MailAccountId } from "../domain/account";
import type { SyncCursor } from "../domain/cursor";
import type { CursorExpired, ProviderUnavailable } from "../domain/errors";
import { MailProvider } from "../ports/mail-provider";
import { MailAccounts } from "../repositories/mail-accounts";
import { type AccountSyncState, MailStore } from "../repositories/mail-store";
import { MailJobs } from "./mail-jobs";
import { isActive, newIdsFor } from "./sync-deps";

const RESYNC_WINDOW = Duration.days(7);
const HYDRATE_BATCH = 100;

export interface GmailChanges {
  readonly deleted: readonly string[];
  readonly upserted: readonly string[];
}

type GmailError = AuthRevoked | RateLimited | Transient | ProviderUnavailable;

export type GmailDependencies =
  | MailStore
  | MailAccounts
  | MailProvider
  | MailJobs
  | SecretBox;

const listRecent = (accountId: MailAccountId, after: Date) =>
  Effect.gen(function* () {
    const mailbox = (yield* MailProvider).mailbox(accountId, "realtime");
    const ids = yield* Stream.paginateChunkEffect(
      undefined,
      (pageToken: string | undefined) =>
        mailbox
          .listPage({
            after,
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

const onePage = (changes: GmailChanges, cursor: SyncCursor) => ({
  changes,
  cursor: Option.some(cursor),
  next: Option.none(),
  size: changes.upserted.length + changes.deleted.length,
});

// Gmail's first sync is the backfill job, so a mailbox without a cursor is
// still backfilling rather than never synced.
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
      incremental: (cursor) =>
        Effect.map(mailbox.pullChanges(cursor), (changes) =>
          onePage(changes, changes.cursor)
        ),
      full: () =>
        Effect.gen(function* () {
          const { cursor } = yield* mailbox.profile();
          const after = new Date(
            (yield* Clock.currentTimeMillis) - Duration.toMillis(RESYNC_WINDOW)
          );
          const upserted = yield* listRecent(account.accountId, after);
          const listed = new Set(upserted);
          const stored = yield* store.recentProviderIds(
            account.accountId,
            after
          );
          return onePage(
            { upserted, deleted: stored.filter((id) => !listed.has(id)) },
            cursor
          );
        }).pipe(Effect.provide(context)),
      apply: ({ changes, cursor }) =>
        Effect.gen(function* () {
          const headers = yield* mailbox.fetchMessages(changes.upserted);
          yield* store.applyChanges(
            account,
            {
              headers,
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
