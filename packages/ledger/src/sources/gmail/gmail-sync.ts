import {
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Queue,
  Schedule,
  Stream,
} from "effect";
import { Directory } from "../../api/directory";
import { LedgerDatabase } from "../../db/ledger-database";
import type { RateLimited } from "../../intake/intake-errors";
import { DOOR_CHARGE, IntakeRate } from "../../intake/intake-rate";
import { IntakeStore } from "../../intake/store/intake-store";
import type { StoreUnavailable } from "../../schema/errors";
import { SourceId } from "../../schema/ids";
import { type FeedCursor, GmailFeed } from "./gmail-feed";
import {
  activeMailboxes,
  advanceMailbox,
  type BoundMailbox,
  cursorOf,
} from "./gmail-mailboxes";
import { encodeGmailDelivery, type GmailDelivery } from "./gmail-message";
import { joinMembers } from "./gmail-people";
import { deliveryOf } from "./gmail-relevance";

const PAGE = 50;
const SWEEP_EVERY = Duration.seconds(15);

export class GmailSync extends Context.Tag("@avazal/ledger/GmailSync")<
  GmailSync,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}

export const GmailSyncLive = Layer.effect(
  GmailSync,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const feed = yield* GmailFeed;
    const intake = yield* IntakeStore;
    const rate = yield* IntakeRate;
    const directory = yield* Directory;

    const record = (row: BoundMailbox) => (message: GmailDelivery) =>
      rate.take(row.org_id, DOOR_CHARGE).pipe(
        Effect.zipRight(
          intake.store(row.org_id, {
            sourceId: SourceId.make(row.source_id),
            deliveryKey: `gmail:${message.id}`,
            payload: { body: encodeGmailDelivery(message), headers: {} },
          })
        )
      );

    const syncFrom = (
      row: BoundMailbox,
      after: FeedCursor | null,
      recorded: number
    ): Effect.Effect<number, StoreUnavailable | RateLimited> =>
      Effect.gen(function* () {
        const page = yield* feed.page({
          mailboxId: row.mailbox_id,
          organizationId: row.org_id,
          userId: row.user_id,
          email: row.email,
          after,
          since: row.since,
          limit: PAGE,
        });
        const kept = page.messages.flatMap((message) =>
          Option.toArray(deliveryOf(row.email, row.labels, message))
        );
        yield* joinMembers(db, directory, row.org_id, kept);
        yield* Effect.forEach(kept, record(row), { discard: true });
        if (page.next === null || page.next === after) {
          return recorded + kept.length;
        }
        const advanced = yield* advanceMailbox(db, row, after, page.next);
        return !advanced || page.messages.length < PAGE
          ? recorded + kept.length
          : yield* syncFrom(row, page.next, recorded + kept.length);
      });

    const syncMailbox = (row: BoundMailbox) =>
      syncFrom(row, cursorOf(row), 0).pipe(
        Effect.catchTag("RateLimited", () => Effect.succeed(0)),
        Effect.catchTag("StoreUnavailable", (error) =>
          Effect.as(Effect.logWarning("gmail mailbox sync failed", error), 0)
        ),
        Effect.annotateLogs({ sourceId: row.source_id }),
        Effect.withSpan("GmailSync.mailbox", {
          attributes: { orgId: row.org_id },
        })
      );

    const runOnce = activeMailboxes(db).pipe(
      Effect.flatMap((rows) => Effect.forEach(rows, syncMailbox)),
      Effect.map((counts) => counts.reduce((sum, count) => sum + count, 0)),
      Effect.withSpan("GmailSync.runOnce")
    );

    const run = Effect.scoped(
      Effect.gen(function* () {
        const wakes = yield* Queue.sliding<void>(1);
        yield* Effect.forkScoped(
          Stream.runForEach(feed.changed, () => Queue.offer(wakes, undefined))
        );
        yield* Effect.forkScoped(
          Effect.repeat(
            Queue.offer(wakes, undefined),
            Schedule.spaced(SWEEP_EVERY)
          )
        );
        return yield* Effect.forever(
          Effect.zipRight(
            Queue.take(wakes),
            runOnce.pipe(
              Effect.catchAllCause((cause) =>
                Effect.logWarning("gmail sync pass failed", cause)
              )
            )
          )
        );
      })
    ).pipe(Effect.withSpan("GmailSync.run"));

    return GmailSync.of({ runOnce, run });
  })
);

export const GmailSyncWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(GmailSync, ({ run }) => Effect.forkScoped(run))
);
