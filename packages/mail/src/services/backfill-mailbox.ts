import { Clock, Duration, Effect } from "effect";
import type { BackfillPhase } from "../domain/jobs";
import { MailProvider } from "../ports/mail-provider";
import { MailAccounts } from "../repositories/mail-accounts";
import { type AccountSyncState, MailStore } from "../repositories/mail-store";
import { hydrate } from "./hydrate-messages";
import { MailJobs } from "./mail-jobs";
import { newIdsFor } from "./sync-deps";

const BACKFILL_WINDOW = Duration.days(30);
const PAGE_SIZE = 100;

export interface BackfillRequest {
  readonly afterSeconds?: number | undefined;
  readonly pageToken?: string | undefined;
  readonly phase: BackfillPhase;
}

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
      ...(phase === "sentBodies" ? { folder: "sent" as const } : {}),
    });

    if (phase === "headers") {
      const headers = yield* mailbox.fetchMessages(page.providerMessageIds);
      yield* store.applyChanges(
        account,
        { headers, deleted: [], cursor: undefined, synced: "none" },
        yield* newIdsFor(headers),
        now
      );
    } else {
      const missing = yield* store.withoutBodies(
        accountId,
        page.providerMessageIds
      );
      yield* hydrate(account, missing, "backfill");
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
    if (phase === "headers") {
      yield* store.setBackfill(
        accountId,
        { pageToken: null, completed: false },
        now
      );
      return yield* jobs.enqueue({
        _tag: "BackfillPage",
        accountId,
        phase: "sentBodies",
        afterSeconds,
      });
    }
    yield* store.setBackfill(
      accountId,
      { pageToken: null, completed: true },
      now
    );
    yield* mailboxes.applySignal(accountId, { _tag: "BackfillCompleted" }, now);
  }).pipe(Effect.annotateLogs({ phase }));
