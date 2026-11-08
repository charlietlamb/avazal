import { type Delivery, Outcome } from "@avazal/jobs";
import { Effect, Match } from "effect";
import { decodeAiJob } from "../../domain/jobs";
import { Classifier } from "../classification/classify";
import { DraftReply } from "../drafts/draft-reply";

export const runAiJob = (delivery: Delivery) =>
  Effect.gen(function* () {
    const job = yield* decodeAiJob(delivery.body);
    const classifier = yield* Classifier;
    const drafts = yield* DraftReply;
    yield* Match.valueTags(job, {
      Classify: (classify) =>
        classifier.classifyAttempt(classify, delivery.receiveCount),
      Draft: (draft) => drafts.run(draft),
    }).pipe(Effect.annotateLogs({ job: job._tag }));
    return Outcome.Done();
  });
