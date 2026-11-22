import { type Delivery, Outcome } from "@avazal/jobs";
import { Effect, Match } from "effect";
import { decodeAiJob } from "../../domain/jobs";
import { AmbientClassifier } from "../ambient/ambient-classifier";
import { Classifier } from "../classification/classify";
import { DraftReply } from "../drafts/draft-reply";

export const runAiJob = (delivery: Delivery) =>
  Effect.gen(function* () {
    const job = yield* decodeAiJob(delivery.body);
    const classifier = yield* Classifier;
    const ambient = yield* AmbientClassifier;
    const drafts = yield* DraftReply;
    yield* Match.valueTags(job, {
      Classify: (classify) =>
        classifier.classifyAttempt(classify, delivery.receiveCount),
      ClassifyChat: (chat) =>
        ambient.classifyAttempt(chat, delivery.receiveCount),
      Draft: (draft) => drafts.run(draft),
    }).pipe(Effect.annotateLogs({ job: job._tag }));
    return Outcome.Done();
  });
