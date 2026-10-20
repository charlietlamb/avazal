import type { SecretBox } from "@avazal/auth/secret-box";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import type { MailAccountId } from "../domain/account";
import type {
  AuthRevoked,
  ProviderUnavailable,
  RateLimited,
  Transient,
} from "../domain/errors";
import type { MailMessageId } from "../domain/events";
import type { DeliveryReports } from "../ports/delivery-reports";
import { MailProvider } from "../ports/mail-provider";
import type { ReadyMessages } from "../ports/ready-messages";
import { MailAccounts } from "../repositories/mail-accounts";
import { type AccountSyncState, MailStore } from "../repositories/mail-store";
import { type BackfillRequest, backfillPage } from "./backfill-mailbox";
import { hydrate, notifyReady } from "./hydrate-messages";
import { MailJobs } from "./mail-jobs";
import { pushChanges } from "./push-changes";
import { renewWatches } from "./renew-watch";
import { sweepStale } from "./sweep-stale";
import { isActive, newIdsFor } from "./sync-deps";

const RESYNC_WINDOW = Duration.days(7);
const HYDRATE_BATCH = 100;

type JobResult = Effect.Effect<void, RateLimited | Transient>;
type Dependencies =
  | MailStore
  | MailAccounts
  | MailProvider
  | MailJobs
  | ReadyMessages
  | DeliveryReports
  | SecretBox;

export interface MailSyncShape {
  readonly backfillPage: (
    accountId: MailAccountId,
    page: BackfillRequest
  ) => JobResult;
  readonly hydrateMessages: (
    accountId: MailAccountId,
    messageIds: readonly MailMessageId[]
  ) => JobResult;
  readonly pushChanges: (accountId: MailAccountId) => JobResult;
  readonly renewWatch: (accountId: MailAccountId) => JobResult;
  readonly renewWatches: () => Effect.Effect<number, Transient>;
  readonly sweepStale: () => Effect.Effect<number, Transient>;
  readonly sync: (accountId: MailAccountId, trigger: SyncTrigger) => JobResult;
}

export class MailSync extends Context.Tag("@avazal/mail/MailSync")<
  MailSync,
  MailSyncShape
>() {}

const listRecent = (accountId: MailAccountId, after: Date) =>
  Effect.gen(function* () {
    const mailbox = (yield* MailProvider).mailbox(accountId, "realtime");
    const ids: string[] = [];
    let pageToken: string | undefined;
    do {
      const page = yield* mailbox.listPage({
        after,
        pageSize: 500,
        includeSpamTrash: true,
        ...(pageToken ? { pageToken } : {}),
      });
      ids.push(...page.providerMessageIds);
      pageToken = page.nextPageToken;
    } while (pageToken !== undefined);
    return ids;
  });

export type SyncTrigger = "push" | "sweep";

const syncAccount = (account: AccountSyncState, trigger: SyncTrigger) =>
  Effect.gen(function* () {
    if (!account.cursor) {
      return;
    }
    const store = yield* MailStore;
    const mailbox = (yield* MailProvider).mailbox(
      account.accountId,
      "realtime"
    );
    const nowMillis = yield* Clock.currentTimeMillis;
    const pulled = yield* mailbox.pullChanges(account.cursor).pipe(
      Effect.map(Option.some),
      Effect.catchTag("CursorExpired", () => Effect.succeedNone)
    );
    const batch = Option.isSome(pulled)
      ? pulled.value
      : yield* Effect.gen(function* () {
          yield* Effect.logInfo("history expired, resyncing");
          const { cursor } = yield* mailbox.profile();
          const after = new Date(nowMillis - Duration.toMillis(RESYNC_WINDOW));
          const upserted = yield* listRecent(account.accountId, after);
          const listed = new Set(upserted);
          const stored = yield* store.recentProviderIds(
            account.accountId,
            after
          );
          return {
            upserted,
            deleted: stored.filter((id) => !listed.has(id)),
            cursor,
          };
        });
    if (
      trigger === "sweep" &&
      batch.upserted.length + batch.deleted.length > 0
    ) {
      yield* Effect.logWarning("sweep found changes push missed").pipe(
        Effect.annotateLogs({
          upserted: batch.upserted.length,
          deleted: batch.deleted.length,
        })
      );
    }
    const headers = yield* mailbox.fetchMessages(batch.upserted);
    yield* store.applyChanges(
      account,
      {
        headers,
        deleted: batch.deleted,
        cursor: batch.cursor,
        synced: "all",
      },
      yield* newIdsFor(headers),
      new Date(nowMillis)
    );
    yield* enqueuePendingBodies(account.accountId);
  });

const enqueuePendingBodies = (accountId: MailAccountId) =>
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

export const MailSyncLive = Layer.effect(
  MailSync,
  Effect.gen(function* () {
    const context = yield* Effect.context<Dependencies>();
    const store = yield* MailStore;
    const mailboxes = yield* MailAccounts;

    const run = (
      accountId: MailAccountId,
      name: string,
      body: (
        account: AccountSyncState
      ) => Effect.Effect<
        void,
        AuthRevoked | RateLimited | Transient | ProviderUnavailable,
        Dependencies
      >,
      { degradeOnTransient } = { degradeOnTransient: true }
    ) =>
      Effect.gen(function* () {
        const account = yield* store.load(accountId);
        if (!(account && isActive(account.status))) {
          return;
        }
        const now = () =>
          Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));
        yield* body(account).pipe(
          Effect.catchTag("AuthRevoked", (signal) =>
            Effect.flatMap(now(), (at) =>
              mailboxes.applySignal(accountId, signal, at)
            )
          ),
          Effect.tapErrorTag("Transient", (error) =>
            degradeOnTransient
              ? Effect.flatMap(now(), (at) =>
                  mailboxes.applySignal(
                    accountId,
                    { _tag: "SyncFailed", reason: error.reason },
                    at
                  )
                )
              : Effect.void
          )
        );
        if (account.status._tag === "Degraded" && account.backfillCompleted) {
          yield* mailboxes.applySignal(
            accountId,
            { _tag: "SyncRecovered" },
            yield* now()
          );
        }
      }).pipe(
        Effect.catchTag("ProviderUnavailable", ({ provider }) =>
          Effect.logWarning("mail provider unavailable, job skipped").pipe(
            Effect.annotateLogs({ provider })
          )
        ),
        Effect.provide(context),
        Effect.withSpan(`MailSync.${name}`),
        Effect.annotateLogs({ accountId })
      );

    return MailSync.of({
      sync: (accountId, trigger) =>
        run(accountId, "sync", (account) => syncAccount(account, trigger)),
      renewWatches: () =>
        renewWatches.pipe(
          Effect.provide(context),
          Effect.withSpan("MailSync.renewWatches")
        ),
      sweepStale: () =>
        sweepStale.pipe(
          Effect.provide(context),
          Effect.withSpan("MailSync.sweepStale")
        ),
      hydrateMessages: (accountId, messageIds) =>
        run(accountId, "hydrateMessages", (account) =>
          hydrate(account, messageIds, "realtime").pipe(
            Effect.tap((ready) => notifyReady(accountId, ready, "realtime")),
            Effect.zipRight(enqueuePendingBodies(accountId))
          )
        ),
      backfillPage: (accountId, page) =>
        run(accountId, "backfillPage", (account) =>
          backfillPage(account, page)
        ),
      pushChanges: (accountId) =>
        run(accountId, "pushChanges", pushChanges, {
          degradeOnTransient: false,
        }),
      renewWatch: (accountId) =>
        run(accountId, "renewWatch", () =>
          Effect.gen(function* () {
            const mailbox = (yield* MailProvider).mailbox(
              accountId,
              "realtime"
            );
            const watch = yield* mailbox.ensureWatch();
            yield* store.setWatchExpiry(
              accountId,
              watch.expiresAt,
              new Date(yield* Clock.currentTimeMillis)
            );
          })
        ),
    });
  })
);
