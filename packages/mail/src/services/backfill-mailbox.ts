import { Clock, Duration, Effect } from "effect";
import type { BackfillPhase } from "../domain/jobs";
import {
  MailProvider,
  type PageRequest,
  type ProviderMessage,
} from "../ports/mail-provider";
import { ReadyMessages } from "../ports/ready-messages";
import { MailAccounts } from "../repositories/mail-accounts";
import {
  type AccountSyncState,
  MailStore,
  type StoredMessageRef,
} from "../repositories/mail-store";
import { hydrate, notifyReady } from "./hydrate-messages";
import { MailJobs } from "./mail-jobs";
import { newIdsFor } from "./sync-deps";

const BACKFILL_WINDOW = Duration.days(30);
const PAGE_SIZE = 100;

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
  stored: readonly StoredMessageRef[]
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
      "backfill"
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

export const backfillPage = (
  account: AccountSyncState,
  { phase, pageToken, afterSeconds: requestedAfter }: BackfillRequest
) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const mailboxes = yield* MailAccounts;
    const jobs = yield* MailJobs;
    const { accountId } = account;
    const mailbox = (yield* MailProvider).mailbox(accountId, "backfill");
    const nowMillis = yield* Clock.currentTimeMillis;
    const now = new Date(nowMillis);

    if (phase === "headers" && pageToken === undefined) {
      yield* mailboxes.applySignal(accountId, { _tag: "BackfillStarted" }, now);
      yield* store.initCursor(
        accountId,
        (yield* mailbox.profile()).cursor,
        now
      );
      yield* jobs.enqueue({ _tag: "RenewWatch", accountId });
    }

    const afterSeconds =
      requestedAfter ??
      Math.floor((nowMillis - Duration.toMillis(BACKFILL_WINDOW)) / 1000);
    const page = yield* mailbox.listPage({
      after: new Date(afterSeconds * 1000),
      pageSize: PAGE_SIZE,
      ...(pageToken ? { pageToken } : {}),
      ...PHASE_FILTERS[phase],
    });

    if (phase === "sentBodies") {
      const missing = yield* store.withoutBodies(
        accountId,
        page.providerMessageIds
      );
      yield* hydrate(account, missing, "backfill");
    } else {
      const headers = yield* mailbox.fetchMessages(page.providerMessageIds);
      const stored = yield* store.applyChanges(
        account,
        { headers, deleted: [], cursor: undefined, synced: "none" },
        yield* newIdsFor(headers),
        now
      );
      yield* importInbound(account, headers, stored);
    }

    if (page.nextPageToken !== undefined) {
      yield* store.setBackfill(
        accountId,
        { pageToken: page.nextPageToken, completed: false },
        now
      );
      return yield* jobs.enqueue({
        _tag: "BackfillPage",
        accountId,
        phase,
        pageToken: page.nextPageToken,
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
    yield* mailboxes.applySignal(accountId, { _tag: "BackfillCompleted" }, now);
    yield* (yield* ReadyMessages)
      .backfillCompleted(accountId)
      .pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("backfill completion notify failed").pipe(
            Effect.annotateLogs({ reason: error.reason })
          )
        )
      );
  }).pipe(Effect.annotateLogs({ phase }));
