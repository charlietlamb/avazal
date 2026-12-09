import { Effect, Layer } from "effect";
import { SenderNamesLive } from "../sources/generic/sender/sender-names";
import { SourceAdaptersLive } from "../sources/source-adapters";
import { Sweeper, SweeperLive } from "../sweeper/sweeper";
import { DoorLive } from "./door";
import { IntakeLimitsLive } from "./intake-limits";
import { IntakeRateLive } from "./intake-rate";
import { MapJob, MapJobLive } from "./map-job";
import { IntakeStoreLive } from "./store/intake-store-live";

export const IntakeLive = Layer.mergeAll(
  DoorLive,
  MapJobLive,
  SweeperLive
).pipe(
  Layer.provide(SenderNamesLive),
  Layer.provideMerge(IntakeRateLive),
  Layer.provideMerge(IntakeStoreLive),
  Layer.provideMerge(SourceAdaptersLive),
  Layer.provideMerge(IntakeLimitsLive)
);

export const IntakeWorkersLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    yield* Effect.forkScoped((yield* MapJob).run);
    yield* Effect.forkScoped((yield* Sweeper).run);
  })
);
