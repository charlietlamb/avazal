import { Billing } from "@avazal/billing/ports/billing";
import type { JobQueueError } from "@avazal/jobs";
import { nextSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import {
  Array as Arr,
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Either,
  Layer,
  Metric,
  Option,
  Order,
  Stream,
} from "effect";
import type { FireTrigger } from "../domain/jobs";
import {
  CATCH_UP_WINDOW,
  scheduleZone,
  sendAt,
  slotDecision,
} from "../domain/triggers/schedule";
import { AmbientQueue } from "../ports/ambient-queue";
import { SlackNative } from "../ports/slack-native";
import {
  type DueSlot,
  type SlotAdvance,
  TriggerStore,
} from "../repositories/trigger-store";
import { TriggerDispatch } from "./dispatch/trigger-dispatch";
import { AmbientNotices } from "./notices/notices";
import { TriggerBacklog } from "./trigger-backlog";
import { entitledTriggerOwners } from "./trigger-entitlements";

export const CLAIM_CHUNK = 100;

const TriggerTickBudget = Config.duration("TRIGGER_TICK_BUDGET").pipe(
  Config.withDefault(Duration.seconds(20))
);

export const skippedSlots = Metric.counter("schedule_slot_skipped");

export interface TriggerTickerShape {
  readonly tick: Effect.Effect<number>;
}

export class TriggerTicker extends Context.Tag("@avazal/ambient/TriggerTicker")<
  TriggerTicker,
  TriggerTickerShape
>() {}

export const TriggerTickerNoop = Layer.succeed(
  TriggerTicker,
  TriggerTicker.of({
    tick: Effect.succeed(0).pipe(Effect.withSpan("TriggerTicker.tick")),
  })
);

interface Planned {
  readonly advance: SlotAdvance;
  readonly due: DueSlot;
  readonly fire: boolean;
}

const fireOf = (due: DueSlot): FireTrigger => ({
  _tag: "FireTrigger",
  triggerId: due.id,
  fired: { _tag: "Due", slot: due.slot },
});

interface Batch {
  readonly at: number;
  readonly fires: readonly Planned[];
}

const sendAtOf = ({ due }: Planned) => sendAt(due.id, due.slot);

const batchesOf = (fires: readonly Planned[]): readonly Batch[] => {
  const sorted = Arr.sortWith(fires, sendAtOf, Order.number);
  return Arr.isNonEmptyReadonlyArray(sorted)
    ? Arr.groupWith(
        sorted,
        (left, right) => sendAtOf(left) === sendAtOf(right)
      ).flatMap((group) =>
        Arr.chunksOf(group, CLAIM_CHUNK).map((chunk) => ({
          at: sendAtOf(Arr.headNonEmpty(chunk)),
          fires: chunk,
        }))
      )
    : [];
};

const plan = (now: Date) => (due: DueSlot) =>
  Effect.map(
    scheduleZone(due.timeZone),
    (zone): Planned => ({
      due,
      fire: slotDecision(due.slot, now, CATCH_UP_WINDOW) === "fire",
      advance: {
        id: due.id,
        slot: due.slot,
        next: Either.getOrNull(nextSlot(due.schedule, zone, now)),
        revision: due.revision,
      },
    })
  );

const logSlot =
  (message: string) =>
  ({ due }: Planned) =>
    Effect.logInfo(message).pipe(
      Effect.annotateLogs({
        triggerId: due.id,
        organizationId: due.organizationId,
        slot: due.slot.toISOString(),
      })
    );

const skipped = logSlot("schedule_slot_skipped");
const unentitled = logSlot("schedule_slot_unentitled");

export const TriggerTickerLive = Layer.effect(
  TriggerTicker,
  Effect.gen(function* () {
    const store = yield* TriggerStore;
    const native = yield* Effect.serviceOption(SlackNative);
    const dispatch = yield* TriggerDispatch;
    const queue = yield* AmbientQueue;
    const billing = yield* Billing;
    const budget = yield* TriggerTickBudget;
    const notices = yield* AmbientNotices;
    const backlog = yield* TriggerBacklog;

    const stopped =
      (message: string) => (sending: Effect.Effect<number, JobQueueError>) =>
        Effect.catchTag(sending, "JobQueueError", (error) =>
          Effect.as(
            Effect.logWarning(message).pipe(
              Effect.annotateLogs({ reason: error.reason })
            ),
            0
          )
        );

    const resend = notices.resend.pipe(
      stopped("notice resend stopped, sending failed")
    );

    const requeue = backlog.requeue.pipe(
      stopped("trigger requeue stopped, sending failed")
    );

    const passOver = (slots: readonly Planned[], log: typeof skipped) =>
      Arr.isNonEmptyReadonlyArray(slots)
        ? Effect.forEach(slots, log, { discard: true }).pipe(
            Effect.zipRight(store.advance(slots.map(({ advance }) => advance)))
          )
        : Effect.void;

    const skip = (late: readonly Planned[]) =>
      passOver(late, skipped).pipe(
        Effect.zipRight(Metric.incrementBy(skippedSlots, late.length))
      );

    const entitledOwners = (claimed: Iterable<DueSlot>) =>
      Effect.forEach(
        Object.entries(
          Arr.groupBy(Arr.fromIterable(claimed), (due) => due.organizationId)
        ),
        ([organizationId, slots]) =>
          entitledTriggerOwners(
            billing,
            organizationId,
            slots.map(({ ownerId }) => ownerId)
          ).pipe(Effect.map((owners) => [organizationId, owners] as const)),
        { concurrency: 4 }
      ).pipe(Effect.map((entries) => new Map(entries)));

    const waitUntil = (at: number) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        at > now ? Effect.sleep(Duration.millis(at - now)) : Effect.void
      );

    const send = ({ at, fires }: Batch) =>
      waitUntil(at).pipe(
        Effect.zipRight(queue.enqueue(fires.map(({ due }) => fireOf(due)))),
        Effect.zipRight(store.advance(fires.map(({ advance }) => advance))),
        Effect.as(fires.length)
      );

    const admitNative = ({ at, fires }: Batch) =>
      Effect.gen(function* () {
        yield* waitUntil(at);
        let advanced = 0;
        for (const { due, advance } of fires) {
          const complete = yield* dispatch.fire(
            due.id,
            { _tag: "Due", slot: due.slot },
            due.revision
          );
          if (complete) {
            advanced += yield* store.advance([advance]);
          }
        }
        return advanced;
      });

    const fireDue = Effect.gen(function* () {
      const deadline =
        (yield* Clock.currentTimeMillis) + Duration.toMillis(budget);
      const claim = Effect.gen(function* () {
        if ((yield* Clock.currentTimeMillis) >= deadline) {
          return yield* Effect.fail(Option.none());
        }
        const due = yield* store.claimDue(CLAIM_CHUNK);
        return Arr.isNonEmptyReadonlyArray(due)
          ? due
          : yield* Effect.fail(Option.none());
      });
      const claimed = yield* Stream.repeatEffectOption(claim).pipe(
        Stream.flattenIterables,
        Stream.runCollect
      );
      const now = new Date(yield* Clock.currentTimeMillis);
      const entitled = yield* entitledOwners(claimed);
      const planned = yield* Effect.forEach(claimed, plan(now));
      const [off, enabled] = Arr.partition(
        planned,
        ({ due }) =>
          !due.native ||
          Option.exists(
            native,
            (slack) => slack.enabledFor?.(due.organizationId) !== false
          )
      );
      const [withheld, allowed] = Arr.partition(
        enabled,
        ({ due }) => entitled.get(due.organizationId)?.has(due.ownerId) === true
      );
      const [late, fires] = Arr.partition(allowed, ({ fire }) => fire);
      yield* passOver(off, logSlot("schedule_slot_native_off"));
      yield* passOver(withheld, unentitled);
      yield* skip(late);
      const [connected, nativeFires] = Arr.partition(
        fires,
        ({ due }) => due.native
      );
      const queued = Stream.fromIterable(batchesOf(connected)).pipe(
        Stream.mapEffect(send),
        Stream.catchAll((error) =>
          Stream.fromEffect(
            Effect.logWarning("trigger tick stopped, sending failed").pipe(
              Effect.annotateLogs({ reason: error.reason })
            )
          ).pipe(Stream.drain)
        ),
        Stream.runSum
      );
      const admitted = Stream.fromIterable(batchesOf(nativeFires)).pipe(
        Stream.mapEffect(admitNative),
        Stream.runSum
      );
      const [sent, persisted] = yield* Effect.all([queued, admitted], {
        concurrency: 2,
      });
      return sent + persisted;
    });

    const tick = Effect.all({
      sent: fireDue,
      resent: resend,
      requeued: requeue,
    }).pipe(
      Effect.tap((counts) =>
        Effect.logInfo("trigger tick").pipe(Effect.annotateLogs(counts))
      ),
      Effect.map(({ sent }) => sent),
      Effect.withSpan("TriggerTicker.tick")
    );

    return TriggerTicker.of({ tick });
  })
);
