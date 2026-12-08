import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { RunWake } from "@avazal/triggers/runs/run-wake";
import { Config, Context, Duration, Effect, Layer, Option } from "effect";
import { RunSettled } from "../ports/run-settled";
import { makeAppend } from "./run-store-append";
import { makeStoreContext } from "./run-store-context";
import { makeRunCreate } from "./run-store-create";
import { makeRunEvents } from "./run-store-events";
import { makeRunLease } from "./run-store-lease";
import { makeRunReads } from "./run-store-reads";
import { makeSettle } from "./run-store-settle";
import type { RunStoreShape } from "./run-store-shape";
import { makeRunWrites } from "./run-store-writes";

export class RunStore extends Context.Tag("@avazal/agents/RunStore")<
  RunStore,
  RunStoreShape
>() {}

const TriggerOverlapMax = Config.duration("TRIGGER_OVERLAP_MAX").pipe(
  Config.withDefault(Duration.hours(6))
);

export const RunStoreLive = Layer.effect(
  RunStore,
  Effect.gen(function* () {
    const context = makeStoreContext(yield* Database, yield* SealedTables);
    const runWake = yield* RunWake;
    const overlapMax = yield* TriggerOverlapMax;
    const runSettled = yield* Effect.serviceOption(RunSettled);
    const events = makeRunEvents(context);
    const { one, ...reads } = makeRunReads(context);
    const settle = makeSettle(context, { one }, events, runSettled);
    const append = makeAppend(context, settle);
    return RunStore.of({
      ...makeRunCreate(context, overlapMax),
      ...makeRunLease(context, runWake),
      ...makeRunWrites(context),
      ...reads,
      ...events,
      append: (row, events, cursor = Option.none()) =>
        Effect.map(append(row, events, cursor), ({ envelopes }) => envelopes),
      appendLocked: (row, events, plan) =>
        Effect.map(
          append(row, events, Option.none(), plan),
          ({ value }) => value
        ),
    });
  })
);
