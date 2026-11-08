import { runAiJob } from "@avazal/ai/services/queue/ai-jobs";
import { AiQueue } from "@avazal/ai/services/queue/ai-queue";
import type { Delivery } from "@avazal/jobs";
import { Effect, Layer } from "effect";
import { finishWhenScopeDestroyed } from "./destroyed-scope";

export const AiWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* AiQueue;
    const run = (delivery: Delivery) =>
      finishWhenScopeDestroyed(runAiJob(delivery));

    yield* Effect.forEach(Object.values(queue), (lane) =>
      Effect.forkScoped(lane.consume(run))
    );
    yield* Effect.logInfo("ai worker polling");
  })
);
