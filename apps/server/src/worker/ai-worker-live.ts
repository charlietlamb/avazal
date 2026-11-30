import { runAiJob } from "@avazal/ai/services/queue/ai-jobs";
import { AiQueue } from "@avazal/ai/services/queue/ai-queue";
import type { Delivery } from "@avazal/jobs";
import { Effect, Layer } from "effect";
import { finishWhenScopeDestroyed } from "./destroyed-scope";
import { workerWarmUp } from "./warm-up";

export const AiWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* AiQueue;
    const warmUp = yield* workerWarmUp;
    const run = (delivery: Delivery) =>
      finishWhenScopeDestroyed(runAiJob(delivery));

    yield* Effect.forEach(Object.values(queue), (lane) =>
      Effect.forkScoped(Effect.delay(lane.consume(run), warmUp))
    );
    yield* Effect.logInfo("ai worker polling");
  })
);
