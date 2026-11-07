import type { MailAccountId } from "@avazal/schema/mail/events";
import { Clock, Duration, Effect, Option } from "effect";
import type { BackfillPhase } from "../../domain/jobs";
import {
  MailProvider,
  type PageRequest,
  type Priority,
  type ProviderMessage,
} from "../../ports/mail-provider";
import { ReadyMessages } from "../../ports/ready-messages";
import { MailAccounts } from "../../repositories/accounts/mail-accounts";
import {
  type AccountSyncState,
  MailStore,
  type StoredMessageRef,
} from "../../repositories/mail-store";
import { MailJobs } from "../mail-jobs";
import { hydrate, notifyReady } from "./hydrate-messages";
import { newIdsFor } from "./new-ids";

const BACKFILL_WINDOW = Duration.days(30);
const PAGE_SIZE = 100;
const FIRST_PAGE_SIZE = 25;
const DAY_MS = Duration.toMillis(Duration.days(1));
const DAY_SECONDS = DAY_MS / 1000;

export interface BackfillRequest {
  readonly afterSeconds?: number | undefined;
  readonly pageToken?: string | undefined;
  readonly phase: BackfillPhase;
}

const OWNER_LABELS = ["SENT", "DRAFT"];

const isInbound = (header: ProviderMessage) =>
  !header.labelIds.some((label) => OWNER_LABELS.includes(label));

const importInbound = (
  account: AccountSyncState,
  headers: readonly ProviderMessage[],
  stored: readonly StoredMessageRef[],
  lane: Priority
) =>
  Effect.gen(function* () {
    const idOf = new Map(stored.map((ref) => [ref.providerMessageId, ref.id]));
    const inbound = headers
      .filter(isInbound)
      .sort((a, b) => b.internalDate.getTime() - a.internalDate.getTime());
    const missing = yield* (yield* MailStore).withoutBodies(
      account.accountId,
      inbound.map((header) => header.providerMessageId)
    );
    yield* hydrate(account, missing, "backfill");
    yield* notifyReady(
      account.accountId,
      inbound.flatMap((header) => idOf.get(header.providerMessageId) ?? []),
      lane
    );
  });

const PHASE_FILTERS: Record<BackfillPhase, Partial<PageRequest>> = {
  headers: {},
  spam: { folder: "spam", includeSpamTrash: true },
  sentBodies: { folder: "sent" },
};

const NEXT_PHASE: Record<BackfillPhase, BackfillPhase | undefined> = {
  headers: "spam",
  spam: "sentBodies",
  sentBodies: undefined,
};

const windowStart = (nowMillis: number) =>
  Math.floor((nowMillis - Duration.toMillis(BACKFILL_WINDOW)) / DAY_MS) *
  DAY_SECONDS;

const isStalePage = (
  accountId: MailAccountId,
  pageToken: string | undefined
) =>
  pageToken === undefined
    ? Effect.succeed(false)
    : Effect.map(
        Effect.flatMap(MailStore, (store) =>
          store.backfillPageToken(accountId)
        ),
        (current) => current !== pageToken
      );

const storePage = (
  account: AccountSyncState,
  phase: BackfillPhase,
  providerMessageIds: readonly string[],
  lane: Priority,
  now: Date
) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const mailbox = (yield* MailProvider).mailbox(
      account.accountId,
      "backfill"
    );
    if (phase === "sentBodies") {
      const missing = yield* store.withoutBodies(
        account.accountId,
        providerMessageIds
      );
      yield* hydrate(account, missing, "backfill");
      return;
    }
    const headers = yield* mailbox.fetchMessages(providerMessageIds);
    const stored = yield* store.applyChanges(
      account,
      { headers, deleted: [], cursor: undefined, synced: "imported" },
      yield* newIdsFor(headers),
      now
    );
    yield* importInbound(account, headers, stored, lane);
  });

const advance = (
  accountId: MailAccountId,
  phase: BackfillPhase,
  nextPageToken: string | undefined,
  afterSeconds: number,
  now: Date
) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const jobs = yield* MailJobs;
    if (nextPageToken !== undefined) {
      yield* store.setBackfill(
        accountId,
        { pageToken: nextPageToken, completed: false },
        now
      );
      return yield* jobs.enqueue({
        _tag: "BackfillPage",
        accountId,
        phase,
        pageToken: nextPageToken,
        afterSeconds,
      });
    }
    const next = NEXT_PHASE[phase];
    if (next !== undefined) {
      yield* store.setBackfill(
        accountId,
        { pageToken: null, completed: false },
        now
      );
      return yield* jobs.enqueue({
        _tag: "BackfillPage",
        accountId,
        phase: next,
        afterSeconds,
      });
    }
    yield* store.setBackfill(
      accountId,
      { pageToken: null, completed: true },
      now
    );
    yield* (yield* MailAccounts).applySignal(
      accountId,
      { _tag: "BackfillCompleted" },
      now
    );
    yield* (yield* ReadyMessages)
      .backfillCompleted(accountId)
      .pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("backfill completion notify failed").pipe(
            Effect.annotateLogs({ reason: error.reason })
          )
        )
      );
  });

export const backfillPage = (
  account: AccountSyncState,
  { phase, pageToken, afterSeconds: requestedAfter }: BackfillRequest
) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const { accountId } = account;
    if (yield* isStalePage(accountId, pageToken)) {
      return yield* Effect.logInfo("stale backfill page skipped").pipe(
        Effect.annotateLogs({ accountId })
      );
    }
    const mailbox = (yield* MailProvider).mailbox(accountId, "backfill");
    const nowMillis = yield* Clock.currentTimeMillis;
    const now = new Date(nowMillis);
    const firstPage = phase === "headers" && pageToken === undefined;
    const afterSeconds = requestedAfter ?? windowStart(nowMillis);
    const listing = mailbox.listPage({
      after: new Date(afterSeconds * 1000),
      pageSize: firstPage ? FIRST_PAGE_SIZE : PAGE_SIZE,
      ...(pageToken ? { pageToken } : {}),
      ...PHASE_FILTERS[phase],
    });

    if (firstPage) {
      yield* (yield* MailAccounts).applySignal(
        accountId,
        { _tag: "BackfillStarted" },
        now
      );
    }
    const [page, profile] = yield* Effect.all(
      [
        listing,
        firstPage ? Effect.asSome(mailbox.profile()) : Effect.succeedNone,
      ],
      { concurrency: "unbounded" }
    );
    if (Option.isSome(profile)) {
      yield* store.initCursor(accountId, profile.value.cursor, now);
      yield* (yield* MailJobs).enqueue({ _tag: "RenewWatch", accountId });
    }

    yield* storePage(
      account,
      phase,
      page.providerMessageIds,
      firstPage ? "realtime" : "backfill",
      now
    );
    yield* Effect.logInfo("backfill page stored").pipe(
      Effect.annotateLogs({
        accountId,
        messages: page.providerMessageIds.length,
        more: page.nextPageToken !== undefined,
      })
    );
    yield* advance(accountId, phase, page.nextPageToken, afterSeconds, now);
  }).pipe(Effect.annotateLogs({ phase }));
