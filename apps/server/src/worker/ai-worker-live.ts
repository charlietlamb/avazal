import { AiQueue } from "@avazal/ai/ai-queue";
import { Classifier } from "@avazal/ai/classify";
import { DraftReply } from "@avazal/ai/draft-reply";
import { decodeAiJob } from "@avazal/ai/jobs";
import { type Delivery, Outcome } from "@avazal/jobs";
import { Effect, Layer, Match } from "effect";
import { finishWhenScopeDestroyed } from "./destroyed-scope";

export const AiWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* AiQueue;
    const classifier = yield* Classifier;
    const drafts = yield* DraftReply;

    const run = (delivery: Delivery) =>
      Effect.gen(function* () {
        const job = yield* decodeAiJob(delivery.body);
        yield* Match.valueTags(job, {
          Classify: (classify) =>
            classifier.classifyAttempt(classify, delivery.receiveCount),
          Draft: (draft) => drafts.run(draft),
        }).pipe(Effect.annotateLogs({ job: job._tag }));
        return Outcome.Done();
      }).pipe(finishWhenScopeDestroyed);

    yield* Effect.forEach(Object.values(queue), (lane) =>
      Effect.forkScoped(lane.consume(run))
    );
    yield* Effect.logInfo("ai worker polling");
  })
);
