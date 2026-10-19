import { AiQueue } from "@avazal/ai/ai-queue";
import { Classifier } from "@avazal/ai/classify";
import { decodeAiJob } from "@avazal/ai/jobs";
import { Outcome } from "@avazal/jobs";
import { Effect, Layer, Match } from "effect";

export const AiWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* AiQueue;
    const classifier = yield* Classifier;

    const run = (body: string) =>
      Effect.gen(function* () {
        const job = yield* decodeAiJob(body);
        yield* Match.valueTags(job, {
          Classify: ({ accountId, messageId }) =>
            classifier.classify(accountId, messageId),
        }).pipe(Effect.annotateLogs({ job: job._tag }));
        return Outcome.Done();
      });

    yield* Effect.forkScoped(queue.consume((delivery) => run(delivery.body)));
    yield* Effect.logInfo("ai worker polling");
  })
);
