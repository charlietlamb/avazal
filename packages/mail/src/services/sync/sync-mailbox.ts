import type { SyncTrigger } from "@avazal/google-sync/domain/sync-resource";
import {
  SyncRunner,
  SyncRunnerLive,
  withSyncSignals,
} from "@avazal/google-sync/services/sync-runner";
import type { MailAccountId, MailMessageId } from "@avazal/schema/mail/events";
import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { Context, DateTime, Effect, Layer } from "effect";
import { GMAIL_SCOPE_MISSING, isActive } from "../../domain/account";
import type { ProviderUnavailable } from "../../domain/errors";
import type { ReadyMessages } from "../../ports/ready-messages";
import { MailAccounts } from "../../repositories/accounts/mail-accounts";
import {
  type AccountSyncState,
  MailStore,
} from "../../repositories/mail-store";
import { type BackfillRequest, backfillPage } from "./backfill-mailbox";
import {
  enqueuePendingBodies,
  type GmailDependencies,
  gmailSignals,
  makeGmailFleet,
  makeGmailResource,
  reconcileLabels,
} from "./gmail-resource";
import { hydrate, notifyReady } from "./hydrate-messages";
import { pushChanges } from "./push-changes";
import { sweepUnpushed } from "./sweep-stale";

const historyBehind = (account: AccountSyncState, historyId?: string) =>
  historyId === undefined || account.cursor === undefined
    ? 1n
    : BigInt(historyId) - account.cursor.historyId;

type JobResult = Effect.Effect<void, RateLimited | Transient>;
type Dependencies = GmailDependencies | ReadyMessages;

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
  readonly reconcileLabels: (accountId: MailAccountId) => JobResult;
  readonly renewWatch: (accountId: MailAccountId) => JobResult;
  readonly renewWatches: () => Effect.Effect<number, Transient>;
  readonly sweepStale: () => Effect.Effect<number, Transient>;
  readonly sync: (
    accountId: MailAccountId,
    trigger: SyncTrigger,
    historyId?: string
  ) => JobResult;
}

export class MailSync extends Context.Tag("@avazal/mail/MailSync")<
  MailSync,
  MailSyncShape
>() {}

export const MailSyncLive = Layer.effect(
  MailSync,
  Effect.gen(function* () {
    const context = yield* Effect.context<Dependencies>();
    const store = yield* MailStore;
    const mailboxes = yield* MailAccounts;
    const runner = yield* SyncRunner;
    const gmailResource = yield* makeGmailResource;
    const gmailFleet = yield* makeGmailFleet;

    const job = (
      accountId: MailAccountId,
      name: string,
      body: (
        account: AccountSyncState
      ) => Effect.Effect<
        void,
        RateLimited | Transient | ProviderUnavailable,
        Dependencies
      >
    ) =>
      Effect.gen(function* () {
        const account = yield* store.load(accountId);
        if (!(account && isActive(account.status))) {
          return;
        }
        if (account.gmailGrantMissing) {
          yield* mailboxes.applySignal(
            accountId,
            { _tag: "AuthRevoked", reason: GMAIL_SCOPE_MISSING },
            yield* DateTime.nowAsDate
          );
          return;
        }
        yield* body(account);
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
      options = { failOnTransient: true }
    ) =>
      job(accountId, name, (account) =>
        body(account).pipe(
          withSyncSignals(
            (signal) =>
              gmailSignals(account)(signal).pipe(Effect.provide(context)),
            options
          )
        )
      );

    return MailSync.of({
      sync: (accountId, trigger, historyId) =>
        job(accountId, "sync", (account) => {
          const behind = historyBehind(account, historyId);
          return behind <= 0n
            ? Effect.logDebug("push already synced").pipe(
                Effect.annotateLogs({ historyId })
              )
            : runner
                .syncNow(gmailResource(account), trigger)
                .pipe(
                  Effect.annotateLogs({ trigger, historyBehind: `${behind}` })
                );
        }),
      renewWatches: () =>
        runner
          .renewDue(gmailFleet)
          .pipe(Effect.withSpan("MailSync.renewWatches")),
      sweepStale: () =>
        Effect.zipWith(
          runner.sweepStale(gmailFleet),
          sweepUnpushed,
          (stale, unpushed) => stale + unpushed
        ).pipe(Effect.provide(context), Effect.withSpan("MailSync.sweepStale")),
      hydrateMessages: (accountId, messageIds) =>
        run(accountId, "hydrateMessages", (account) =>
          hydrate(account, messageIds, "realtime").pipe(
            Effect.tap((ready) => notifyReady(accountId, ready, "realtime")),
            Effect.zipRight(enqueuePendingBodies(accountId))
          )
        ),
      reconcileLabels: (accountId) =>
        run(accountId, "reconcileLabels", (account) =>
          account.cursor === undefined ? Effect.void : reconcileLabels(account)
        ),
      backfillPage: (accountId, page) =>
        run(accountId, "backfillPage", (account) =>
          backfillPage(account, page)
        ),
      pushChanges: (accountId) =>
        run(accountId, "pushChanges", pushChanges, {
          failOnTransient: false,
        }),
      renewWatch: (accountId) =>
        run(accountId, "renewWatch", (account) => gmailResource(account).watch),
    });
  })
).pipe(Layer.provide(SyncRunnerLive));
