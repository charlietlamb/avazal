import { ReminderChanges } from "@avazal/chat/services/reminder-changes";
import type { JobQueueError } from "@avazal/jobs";
import {
  BudgetExceeded,
  isBudgeted,
  type Notify,
} from "@avazal/schema/ambient/effects";
import { type ObjectRef, refKey } from "@avazal/schema/refs/object-ref";
import {
  Array as Arr,
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Metric,
  Option,
  PubSub,
} from "effect";
import { AmbientQueue } from "../../ports/ambient-queue";
import {
  type Origin,
  ReceiptStore,
  type StoredReceipt,
} from "../../repositories/receipt-store";

export interface NoticeDraft {
  readonly effect: Notify;
  readonly recipientId: string;
  readonly target: ObjectRef;
}

export interface NoticeSender {
  readonly organizationId: string;
  readonly userId: string;
}

export interface AmbientNoticesShape {
  readonly resend: Effect.Effect<number, JobQueueError>;
  readonly send: <E>(
    sender: NoticeSender,
    origin: Origin,
    draft: Effect.Effect<NoticeDraft, E>
  ) => Effect.Effect<StoredReceipt, E | BudgetExceeded | JobQueueError>;
}

export class AmbientNotices extends Context.Tag(
  "@avazal/ambient/AmbientNotices"
)<AmbientNotices, AmbientNoticesShape>() {}

const NoticesPerPerson = Config.integer("AMBIENT_NOTICES_PER_PERSON").pipe(
  Config.withDefault(10)
);
const NOTICE_WINDOW = Duration.hours(24);
export const RESEND_GRACE = Duration.minutes(2);
export const RESEND_CHUNK = 100;

export const budgetExceeded = Metric.counter("notice_budget_exceeded");

export const AmbientNoticesLive = Layer.effect(
  AmbientNotices,
  Effect.gen(function* () {
    const receipts = yield* ReceiptStore;
    const queue = yield* AmbientQueue;
    const changes = yield* ReminderChanges;
    const limit = yield* NoticesPerPerson;

    const withinBudget = Effect.fn("AmbientNotices.withinBudget")(function* (
      draft: NoticeDraft
    ) {
      if (!isBudgeted(draft.effect.template)) {
        return;
      }
      const since = new Date(
        (yield* Clock.currentTimeMillis) - Duration.toMillis(NOTICE_WINDOW)
      );
      if ((yield* receipts.noticesSince(draft.recipientId, since)) >= limit) {
        yield* Metric.increment(budgetExceeded);
        return yield* new BudgetExceeded({
          message: `That person already got ${limit} notices from Avazal today. Try again tomorrow.`,
        });
      }
    });

    const stored = <E>(
      sender: NoticeSender,
      origin: Origin,
      draft: Effect.Effect<NoticeDraft, E>
    ) =>
      Effect.flatMap(
        receipts.atStep(sender.organizationId, origin.stepKey),
        Option.match({
          onSome: Effect.succeed,
          onNone: () =>
            draft.pipe(
              Effect.tap(withinBudget),
              Effect.zip(Clock.currentTimeMillis),
              Effect.flatMap(([built, at]) =>
                receipts.insert(
                  {
                    ...built,
                    subject: refKey(built.effect.subject),
                    organizationId: sender.organizationId,
                    actorId: sender.userId,
                    origin,
                  },
                  new Date(at)
                )
              )
            ),
        })
      );

    const deliver = (pending: readonly StoredReceipt[]) => {
      const ids = pending.map(({ id }) => id);
      return queue
        .enqueue(
          ids.map((receiptId) => ({
            _tag: "DeliverNotice" as const,
            receiptId,
          }))
        )
        .pipe(
          Effect.zipRight(Clock.currentTimeMillis),
          Effect.flatMap((at) => receipts.markQueued(ids, new Date(at)))
        );
    };

    const send = <E>(
      sender: NoticeSender,
      origin: Origin,
      draft: Effect.Effect<NoticeDraft, E>
    ) =>
      stored(sender, origin, draft).pipe(
        Effect.tap((receipt) => deliver([receipt])),
        Effect.tap(() => PubSub.publish(changes, undefined)),
        Effect.withSpan("AmbientNotices.send"),
        Effect.annotateLogs({ stepKey: origin.stepKey })
      );

    const resend = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const pending = yield* receipts.unqueued(
        {
          from: new Date(now - Duration.toMillis(NOTICE_WINDOW)),
          to: new Date(now - Duration.toMillis(RESEND_GRACE)),
        },
        RESEND_CHUNK
      );
      if (Arr.isNonEmptyReadonlyArray(pending)) {
        yield* deliver(pending);
      }
      return pending.length;
    }).pipe(Effect.withSpan("AmbientNotices.resend"));

    return AmbientNotices.of({ resend, send });
  })
);
