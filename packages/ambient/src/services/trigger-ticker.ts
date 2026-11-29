import { type Envelope, JobQueue } from "@avazal/jobs";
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
  Schema,
  Stream,
} from "effect";
import { AmbientJob, ambientGroupOf, type FireTrigger } from "../domain/jobs";
import {
  CATCH_UP_WINDOW,
  scheduleZone,
  slotDecision,
  spreadSeconds,
} from "../domain/triggers/schedule";
import {
  type DueSlot,
  type SlotAdvance,
  TriggerStore,
} from "../repositories/trigger-store";

export const CLAIM_CHUNK = 100;

const TriggerTickBudget = Config.duration("TRIGGER_TICK_BUDGET").pipe(
  Config.withDefault(Duration.seconds(20))
);

export const skippedSlots = Metric.counter("schedule_slot_skipped");

const encodeBody = Schema.encodeSync(Schema.parseJson(AmbientJob));

export interface TriggerTickerShape {
  readonly tick: Effect.Effect<number>;
}

export class TriggerTicker extends Context.Tag("@avazal/ambient/TriggerTicker")<
  TriggerTicker,
  TriggerTickerShape
>() {}

interface Planned {
  readonly advance: SlotAdvance;
  readonly due: DueSlot;
  readonly fire: boolean;
}

const slotDeduplicationId = (due: DueSlot) => `${due.id}:${due.slot.getTime()}`;

const envelopeOf = (due: DueSlot): Envelope => {
  const job: FireTrigger = {
    _tag: "FireTrigger",
    triggerId: due.id,
    fired: { _tag: "Due", slot: due.slot },
  };
  return {
    body: encodeBody(job),
    groupId: ambientGroupOf(job),
    deduplicationId: slotDeduplicationId(due),
    delaySeconds: spreadSeconds(due.id),
  };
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
      },
    })
  );

const skipped = ({ due }: Planned) =>
  Effect.logInfo("schedule_slot_skipped").pipe(
    Effect.annotateLogs({
      triggerId: due.id,
      slot: due.slot.toISOString(),
    })
  );

export const TriggerTickerLive = Layer.effect(
  TriggerTicker,
  Effect.gen(function* () {
    const store = yield* TriggerStore;
    const queue = yield* JobQueue;
    const budget = yield* TriggerTickBudget;

    const send = (due: readonly DueSlot[]) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const planned = yield* Effect.forEach(due, plan(now));
        const [late, fires] = Arr.partition(planned, ({ fire }) => fire);
        if (Arr.isNonEmptyReadonlyArray(fires)) {
          yield* queue.sendBatch(
            fires.map(({ due: slot }) => envelopeOf(slot))
          );
        }
        yield* Effect.forEach(late, skipped, { discard: true });
        yield* Metric.incrementBy(skippedSlots, late.length);
        yield* store.advance(planned.map(({ advance }) => advance));
        return fires.length;
      });

    const tick = Effect.gen(function* () {
      const deadline =
        (yield* Clock.currentTimeMillis) + Duration.toMillis(budget);
      const chunk = Effect.gen(function* () {
        if ((yield* Clock.currentTimeMillis) >= deadline) {
          return yield* Effect.fail(Option.none());
        }
        const due = yield* store.claimDue(CLAIM_CHUNK);
        if (!Arr.isNonEmptyReadonlyArray(due)) {
          return yield* Effect.fail(Option.none());
        }
        return yield* send(due).pipe(Effect.mapError(Option.some));
      });
      return yield* Stream.repeatEffectOption(chunk).pipe(
        Stream.catchAll((error) =>
          Stream.fromEffect(
            Effect.logWarning("trigger tick stopped, sending failed").pipe(
              Effect.annotateLogs({ reason: error.reason })
            )
          ).pipe(Stream.drain)
        ),
        Stream.runSum
      );
    }).pipe(
      Effect.tap((sent) =>
        Effect.logInfo("trigger tick").pipe(Effect.annotateLogs({ sent }))
      ),
      Effect.withSpan("TriggerTicker.tick")
    );

    return TriggerTicker.of({ tick });
  })
);
